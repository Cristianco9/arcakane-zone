import threading
from concurrent.futures import ThreadPoolExecutor

import pytest
from django.db import connection
from django.urls import reverse
from rest_framework.test import APIClient

from inventario.models import MovimientoInventarioOfertaVideojuego
from pagos.models import IntentoPago, Venta
from pedidos.checkout import submit_checkout
from pedidos.models import CheckoutDetails, Invoice
from pedidos.services import agregar_o_incrementar, cambiar_estado_pedido

URL = "/api/v1/checkout/"
pytestmark = pytest.mark.usefixtures("ubicaciones_checkout")


def authenticated_client(customer):
    client = APIClient()
    client.force_authenticate(customer)
    return client


def checkout_payload(client):
    review = client.get(URL).json()["data"]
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
    order_url = f"/api/v1/pedidos/{pedido_con_item.pk}/"
    line = client.get(order_url).json()["data"]["detalles"][0]
    assert line["sku_snapshot"] == oferta.sku
    assert line["titulo_snapshot"] == oferta.videojuego.titulo
    assert line["cantidad"] == quantity
    assert line["precio_unitario"] == f"{oferta.precio_vigente:.2f}"
    assert line["subtotal"] == confirmation["total"]

    oferta.sku = "UPDATED-SKU"
    oferta.precio_vigente += 100
    oferta.save(update_fields=["sku", "precio_vigente"])
    oferta.videojuego.titulo = "Updated product name"
    oferta.videojuego.save(update_fields=["titulo"])
    updated = client.get(order_url).json()["data"]["detalles"][0]
    for key in ("sku_snapshot", "titulo_snapshot", "cantidad", "precio_unitario", "subtotal"):
        assert updated[key] == line[key]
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
def test_colombia_locations_are_loaded_and_validated(usuario_cliente, pedido_con_item):
    client = authenticated_client(usuario_cliente)
    response = client.get(f"{URL}ubicaciones/")
    departamentos = response.json()["data"]["departamentos"]
    assert len(departamentos) == 33
    assert sum(len(item["municipios"]) for item in departamentos) == 1103
    antioquia = next(item for item in departamentos if item["codigo"] == "05")
    assert {"codigo": "05001", "nombre": "Medellín"} in antioquia["municipios"]
    payload = checkout_payload(client)
    for campos, error in (
        ({"country": "Ecuador"}, "country"),
        ({"region": "México"}, "region"),
        ({"region": "Antioquia", "city": "Bogotá"}, "city"),
    ):
        response = client.post(URL, {**payload, **campos}, format="json")
        assert response.status_code == 400
        assert error in response.json()["error"]["details"]
    payload.update(region="Antioquia", city="Medellín")
    assert client.post(URL, payload, format="json").status_code == 201


@pytest.mark.django_db
def test_checkout_retries_declined_test_card_then_records_payment_once(
    usuario_cliente, pedido_con_item, oferta, settings,
):
    settings.PAGOS_SIMULADO_DIFERIDO = False
    settings.PAGOS_SIMULADO_MODO = "rechazar"
    client = authenticated_client(usuario_cliente)
    methods = client.get(URL).json()["data"]["payment_methods"]
    assert {method["code"] for method in methods} == {"bank_transfer", "cash_on_delivery", "card_simulated"}
    payload = {**checkout_payload(client), "payment_method": "card_simulated"}
    assert client.post(URL, payload, format="json").status_code == 400
    payload["card_brand"] = "mastercard"
    for field in ("card_number", "card_cvc", "card_expiry", "cardholder"):
        assert client.post(URL, {**payload, field: "123"}, format="json").status_code == 400

    stock = oferta.stock
    assert client.post(URL, payload, format="json").status_code == 402
    oferta.refresh_from_db()
    assert oferta.stock == stock
    assert not CheckoutDetails.objects.exists()
    assert IntentoPago.objects.get(pedido=pedido_con_item).estado_id == "rechazado"

    settings.PAGOS_SIMULADO_MODO = "aprobar"
    response = client.post(URL, payload, format="json")
    assert response.status_code == 201, response.json()
    assert response.json()["data"]["payment_status"] == "paid"
    assert CheckoutDetails.objects.get(order=pedido_con_item).payment_brand == "mastercard"
    invoice = Invoice.objects.get(order=pedido_con_item)
    assert invoice.snapshot["payment_status"] == "paid"
    assert "Mastercard" in invoice.snapshot["payment_method"]
    replay = client.post(URL, payload, format="json")
    assert replay.status_code == 200
    assert replay.json() == response.json()
    oferta.refresh_from_db()
    assert oferta.stock == stock - pedido_con_item.detalles.get().cantidad
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1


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


@pytest.mark.django_db
def test_admin_can_view_confirmed_checkout_without_editing_its_snapshot(
    client, usuario_admin, usuario_cliente, pedido_con_item,
):
    customer = authenticated_client(usuario_cliente)
    assert customer.post(URL, checkout_payload(customer), format="json").status_code == 201
    usuario_admin.is_superuser = True
    usuario_admin.save(update_fields=["is_superuser"])
    client.force_login(usuario_admin)

    response = client.get(reverse("admin:pedidos_pedido_change", args=[pedido_con_item.pk]))
    assert response.status_code == 200
    assert {"cliente", "estado"} <= set(response.context["adminform"].readonly_fields)
    lines, shipping = response.context["inline_admin_formsets"]
    assert lines.has_view_permission
    assert not lines.has_add_permission
    assert not lines.has_change_permission
    assert not lines.has_delete_permission
    assert "sku_snapshot" in lines.readonly_fields
    assert "street_address" in shipping.readonly_fields


@pytest.mark.django_db
def test_checkout_rolls_back_snapshot_inventory_and_metadata_on_confirmation_failure(
    usuario_cliente, pedido_con_item, oferta, monkeypatch,
):
    payload = checkout_payload(authenticated_client(usuario_cliente))
    cart_id = payload.pop("cart_id")
    revision = payload.pop("revision")
    initial_stock = oferta.stock

    def fail_after_transition(*args, **kwargs):
        cambiar_estado_pedido(*args, **kwargs)
        raise RuntimeError("Checkout interrupted after state change")

    monkeypatch.setattr("pedidos.checkout.cambiar_estado_pedido", fail_after_transition)
    with pytest.raises(RuntimeError, match="Checkout interrupted"):
        submit_checkout(usuario_cliente, cart_id, revision, payload)

    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    assert pedido_con_item.estado_id == "pendiente"
    assert pedido_con_item.detalles.get().sku_snapshot is None
    assert oferta.stock == initial_stock
    assert not CheckoutDetails.objects.filter(order=pedido_con_item).exists()
    assert not MovimientoInventarioOfertaVideojuego.objects.filter(
        detalle_pedido__pedido=pedido_con_item,
    ).exists()
    assert not pedido_con_item.historial_estados.filter(estado_id="confirmado").exists()
    assert not Invoice.objects.filter(order=pedido_con_item).exists()


def submit_concurrently(*submissions):
    barrier = threading.Barrier(len(submissions), timeout=5)

    def submit(customer, payload):
        try:
            client = authenticated_client(customer)
            barrier.wait()
            return client.post(URL, payload, format="json")
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=len(submissions)) as executor:
        futures = [executor.submit(submit, customer, payload) for customer, payload in submissions]
        return [future.result(timeout=15) for future in futures]


@pytest.mark.skipif(connection.vendor != "postgresql", reason="Requires PostgreSQL row locks.")
@pytest.mark.django_db(transaction=True)
def test_concurrent_checkout_replays_the_same_order(usuario_cliente, pedido_con_item, oferta):
    payload = checkout_payload(authenticated_client(usuario_cliente))
    results = submit_concurrently((usuario_cliente, payload), (usuario_cliente, payload))
    assert sorted(response.status_code for response in results) == [200, 201]
    assert {response.json()["data"]["order_id"] for response in results} == {pedido_con_item.pk}
    assert CheckoutDetails.objects.count() == 1
    assert Invoice.objects.filter(order=pedido_con_item).count() == 1
    assert MovimientoInventarioOfertaVideojuego.objects.filter(
        detalle_pedido__pedido=pedido_con_item,
    ).count() == 1


@pytest.mark.skipif(connection.vendor != "postgresql", reason="Requires PostgreSQL row locks.")
@pytest.mark.django_db(transaction=True)
def test_concurrent_checkouts_cannot_oversell_the_same_offer(usuario_cliente, usuario_admin, oferta):
    for customer in (usuario_cliente, usuario_admin):
        assert agregar_o_incrementar(customer, oferta.pk, oferta.stock)[0]
    first = checkout_payload(authenticated_client(usuario_cliente))
    second = checkout_payload(authenticated_client(usuario_admin))
    results = submit_concurrently((usuario_cliente, first), (usuario_admin, second))
    winner, loser = sorted(results, key=lambda response: response.status_code)

    assert winner.status_code == 201
    assert loser.status_code == 409
    assert loser.json()["error"]["details"]["ajustes"][0]["stock"] == 0
    oferta.refresh_from_db()
    assert oferta.stock == 0
    assert CheckoutDetails.objects.count() == 1
    assert CheckoutDetails.objects.get().order.detalles.get().sku_snapshot == oferta.sku
    assert MovimientoInventarioOfertaVideojuego.objects.filter(
        oferta=oferta, tipo_movimiento__codigo="SALIDA",
    ).count() == 1
