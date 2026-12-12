import pytest
from django.conf import settings
from django.test import Client, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from api.models import Token


def assert_no_cookies(response):
    assert not response.cookies
    assert "Set-Cookie" not in response.headers


@pytest.mark.django_db
def test_web_session_does_not_authorize_safe_or_unsafe_business_api_requests(
    usuario_cliente, pedido_con_item,
):
    client = APIClient(enforce_csrf_checks=True)
    client.force_login(usuario_cliente)
    for response in (
        client.get("/api/v1/auth/me/"),
        client.get("/api/v1/carrito/"),
        client.post("/api/v1/checkout/", {}, format="json"),
        client.delete(f"/api/v1/carrito/items/{pedido_con_item.detalles.get().pk}/"),
    ):
        assert response.status_code == 401
        assert response.headers["WWW-Authenticate"] == "Bearer"
        assert_no_cookies(response)
    assert pedido_con_item.detalles.count() == 1


@pytest.mark.django_db
def test_registration_and_token_lifecycle_do_not_issue_cookies():
    client = APIClient(enforce_csrf_checks=True)
    registered = client.post("/api/v1/auth/registro/", {
        "username": "cookie-policy-customer",
        "email": "cookie-policy@example.com",
        "password": "A-secure-passphrase!42",
        "password_confirm": "A-secure-passphrase!42",
    }, format="json")
    assert registered.status_code == 201, registered.json()
    assert_no_cookies(registered)

    original = registered.json()["data"]["token"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {original}")
    refreshed = client.post("/api/v1/auth/token/refresh/")
    assert refreshed.status_code == 200
    assert_no_cookies(refreshed)
    assert client.get("/api/v1/auth/me/").status_code == 401

    token = refreshed.json()["data"]["token"]
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    logged_out = client.post("/api/v1/auth/logout/")
    assert logged_out.status_code == 200
    assert_no_cookies(logged_out)
    assert client.get("/api/v1/auth/me/").status_code == 401


@pytest.mark.django_db
@pytest.mark.usefixtures("ubicaciones_checkout")
def test_checkout_and_invoice_require_bearer_without_issuing_cookies(
    usuario_cliente, pedido_con_item,
):
    client = APIClient(enforce_csrf_checks=True)
    _, token = Token.emitir(usuario_cliente)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    cart = client.get("/api/v1/carrito/")
    assert cart.status_code == 200
    assert_no_cookies(cart)

    review = client.get("/api/v1/checkout/")
    assert review.status_code == 200
    assert_no_cookies(review)
    confirmed = client.post("/api/v1/checkout/", {
        "cart_id": pedido_con_item.pk,
        "revision": review.json()["data"]["revision"],
        "recipient_name": "Avery Rivera",
        "email": "avery@example.com",
        "phone": "3005550123",
        "country": "Colombia",
        "region": "Bogotá",
        "city": "Bogotá",
        "street_address": "Calle 10 # 12-34",
        "payment_method": "cash_on_delivery",
    }, format="json")
    assert confirmed.status_code == 201, confirmed.json()
    assert_no_cookies(confirmed)

    invoice = client.get(f"/api/v1/pedidos/{pedido_con_item.pk}/invoice/", HTTP_ACCEPT="application/pdf")
    assert invoice.status_code == 200
    assert_no_cookies(invoice)
    assert b"".join(invoice.streaming_content).startswith(b"%PDF-")


@pytest.mark.django_db
def test_password_change_and_logout_all_leave_web_cookie_handling_to_django(usuario_cliente):
    client = APIClient(enforce_csrf_checks=True)
    _, token = Token.emitir(usuario_cliente)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    changed = client.post("/api/v1/auth/me/password/", {
        "old_password": "pass1234!",
        "new_password": "Changed-passphrase!42",
        "new_password_confirm": "Changed-passphrase!42",
    }, format="json")
    assert changed.status_code == 200, changed.json()
    assert_no_cookies(changed)
    assert client.get("/api/v1/auth/me/").status_code == 401

    _, token = Token.emitir(usuario_cliente)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
    logged_out = client.post("/api/v1/auth/logout-all/")
    assert logged_out.status_code == 200
    assert_no_cookies(logged_out)
    assert client.get("/api/v1/auth/me/").status_code == 401


@pytest.mark.django_db
def test_django_login_still_requires_csrf_and_creates_a_web_session(usuario_cliente):
    client = Client(enforce_csrf_checks=True)
    login = reverse("login")
    payload = {"username": usuario_cliente.username, "password": "pass1234!"}
    page = client.get(login)
    assert page.status_code == 200
    assert settings.CSRF_COOKIE_NAME in page.cookies
    assert client.post(login, payload).status_code == 403

    csrf = client.cookies[settings.CSRF_COOKIE_NAME].value
    response = client.post(login, payload, HTTP_X_CSRFTOKEN=csrf)
    assert response.status_code == 302
    assert settings.SESSION_COOKIE_NAME in response.cookies
    assert response.cookies[settings.SESSION_COOKIE_NAME]["httponly"]
    assert client.get(reverse("cuentas:perfil")).status_code == 200


@pytest.mark.django_db
@override_settings(DEBUG=False, API_DOCS_HABILITADA=True)
def test_django_admin_session_still_opens_read_only_swagger_and_schema(usuario_admin):
    client = Client()
    client.force_login(usuario_admin)
    for path in ("/api/v1/docs/", "/api/v1/schema/"):
        response = client.get(path)
        assert response.status_code == 200
        assert_no_cookies(response)
    assert client.get("/api/v1/auth/me/").status_code == 401
