import threading

import pytest
from django.db import connection
from rest_framework.test import APIClient

from inventario.models import MovimientoInventarioOfertaVideojuego
from pagos.models import IntentoPago, Venta
from pedidos.models import CheckoutDetails
from pedidos.services import cambiar_estado_pedido

URL = "/api/v1/checkout/"


def authenticated_client(customer):
    client = APIClient()
    client.force_authenticate(customer)
    return client


def checkout_payload(client):
    review = client.get(URL).json()["data"]
    assert {method["code"] for method in review["payment_methods"]} == {
        "bank_transfer", "cash_on_delivery",
    }
    return {
        "cart_id": review["cart"]["id"], "revision": review["revision"],
        "recipient_name": "Avery Rivera", "email": "avery@example.com",
        "phone": "+57 300 555 0123", "country": "Colombia", "region": "Bogotá",
        "city": "Bogotá", "street_address": "Calle 10 # 12-34", "address_details": "Apt 2",
        "delivery_instructions": "Ring the bell", "postal_code": "110111",
        "payment_method": "bank_transfer",
    }


@pytest.mark.django_db
def test_checkout_persists_details_and_replays_without_charging(
    usuario_cliente, usuario_admin, pedido_con_item, oferta,
):
    client = authenticated_client(usuario_cliente)
    payload = checkout_payload(client)
    stock = oferta.stock
    quantity = pedido_con_item.detalles.get().cantidad
    response = client.post(URL, payload, format="json")
    assert response.status_code == 201, response.json()
    confirmation = response.json()["data"]
    assert confirmation["order_id"] == pedido_con_item.pk
    assert confirmation["payment_status"] == "pending"
    assert confirmation["order_status"] == "confirmado"
    assert confirmation["total"] == str(pedido_con_item.total)
    details = CheckoutDetails.objects.get(order=pedido_con_item)
    for name, value in payload.items():
        if name not in {"cart_id", "revision"}:
            assert getattr(details, name) == value
    assert client.get(URL).json()["data"]["cart"]["id"] is None
    replay = client.post(URL, {**payload, "payment_method": "cash_on_delivery"}, format="json")
    assert replay.status_code == 200
    assert replay.json()["data"] == confirmation
    assert authenticated_client(usuario_admin).post(URL, payload, format="json").status_code == 404
    oferta.refresh_from_db()
    assert oferta.stock == stock - quantity
    assert not IntentoPago.objects.filter(pedido=pedido_con_item).exists()
    assert not Venta.objects.filter(pedido=pedido_con_item).exists()

    cambiar_estado_pedido(pedido_con_item.pk, "cancelado", actor=usuario_admin)
    oferta.refresh_from_db()
    assert oferta.stock == stock
    assert not IntentoPago.objects.filter(pedido=pedido_con_item).exists()
    assert client.post(URL, payload, format="json").json()["data"]["payment_status"] == "cancelled"


@pytest.mark.django_db
def test_checkout_rejects_invalid_fields_and_unexpected_payment_data(usuario_cliente, pedido_con_item):
    client = authenticated_client(usuario_cliente)
    payload = checkout_payload(client)
    invalid = client.post(URL, {
        **payload, "email": "invalid", "phone": "12", "street_address": "   ",
        "payment_method": "card", "postal_code": "@#",
    }, format="json")
    assert invalid.status_code == 400
    assert set(invalid.json()["error"]["details"]) == {
        "email", "phone", "street_address", "payment_method", "postal_code",
    }
    for extra in ("card_number", "total"):
        assert client.post(URL, {**payload, extra: "10"}, format="json").status_code == 400
    assert not CheckoutDetails.objects.exists()


@pytest.mark.django_db
def test_checkout_requires_review_after_price_or_quantity_changes(
    usuario_cliente, pedido_con_item, oferta,
):
    client = authenticated_client(usuario_cliente)
    payload = checkout_payload(client)
    oferta.precio_vigente += 100
    oferta.save(update_fields=["precio_vigente"])
    changed = client.post(URL, payload, format="json")
    assert changed.status_code == 409
    assert changed.json()["error"]["details"]["ajustes"][0]["codigo"] == "precio_cambiado"
    payload = checkout_payload(client)
    line = pedido_con_item.detalles.get()
    line.cantidad += 1
    line.save(update_fields=["cantidad"])
    assert client.post(URL, payload, format="json").status_code == 409
    assert not CheckoutDetails.objects.exists()
    assert client.post(URL, checkout_payload(client), format="json").status_code == 201


@pytest.mark.django_db
def test_checkout_surfaces_stock_conflict_without_persisting_order(
    usuario_cliente, pedido_con_item, oferta,
):
    client = authenticated_client(usuario_cliente)
    payload = checkout_payload(client)
    oferta.stock = 0
    oferta.save(update_fields=["stock"])
    response = client.post(URL, payload, format="json")
    assert response.status_code == 409
    assert response.json()["error"]["details"]["ajustes"][0]["codigo"] == "sin_stock"
    updated = client.get(URL).json()["data"]["cart"]
    assert updated["detalles"][0]["disponible"] is False
    assert not CheckoutDetails.objects.exists()


@pytest.mark.skipif(connection.vendor != "postgresql", reason="Requires PostgreSQL row locks.")
@pytest.mark.django_db(transaction=True)
def test_concurrent_checkout_replays_the_same_order(usuario_cliente, pedido_con_item, oferta):
    payload = checkout_payload(authenticated_client(usuario_cliente))
    barrier = threading.Barrier(2, timeout=5)
    results = []

    def submit():
        try:
            client = authenticated_client(usuario_cliente)
            barrier.wait()
            results.append(client.post(URL, payload, format="json"))
        finally:
            connection.close()

    threads = [threading.Thread(target=submit) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=15)
    assert sorted(response.status_code for response in results) == [200, 201]
    assert {response.json()["data"]["order_id"] for response in results} == {pedido_con_item.pk}
    assert CheckoutDetails.objects.count() == 1
    assert MovimientoInventarioOfertaVideojuego.objects.filter(
        detalle_pedido__pedido=pedido_con_item,
    ).count() == 1
