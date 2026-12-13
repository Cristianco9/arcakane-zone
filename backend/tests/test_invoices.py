from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from threading import Barrier

import pytest
from django.db import connection
from pypdf import PdfReader
from rest_framework.test import APIClient

from pedidos.invoices import get_or_issue_invoice, render_invoice_pdf
from pedidos.models import CheckoutDetails, DetallePedido, Invoice, Pedido
from pedidos.services import agregar_o_incrementar, cambiar_estado_pedido, confirmar_pedido

pytestmark = [pytest.mark.django_db, pytest.mark.usefixtures("ubicaciones_checkout")]


def client_for(customer):
    client = APIClient()
    client.force_authenticate(customer)
    return client


def download(client, order):
    return client.get(f"/api/v1/pedidos/{order.pk}/invoice/", HTTP_ACCEPT="application/pdf")


def checkout(client):
    review = client.get("/api/v1/checkout/").json()["data"]
    return {
        "cart_id": review["cart"]["id"],
        "revision": review["revision"],
        "recipient_name": "Julián Ríos & Ana",
        "email": "invoice-test@example.com",
        "phone": "+57 300 555 0123",
        "country": "Colombia",
        "region": "Bogotá D.C.",
        "city": "Bogotá",
        "street_address": "Calle 10 # 12-34",
        "address_details": "Apartamento 2",
        "delivery_instructions": "Entregar a portería",
        "postal_code": "110111",
        "payment_method": "bank_transfer",
    }


def test_checkout_issues_a_numbered_invoice_with_frozen_totals_and_no_payment(
    usuario_cliente, pedido_con_item, oferta, settings,
):
    settings.INVOICE_SELLER = {
        "name": "Arcakane Zone",
        "tax_id": "TEST-ID-42",
        "address": "Calle Comercial 9",
        "email": "store@example.com",
        "phone": "",
    }
    client = client_for(usuario_cliente)
    payload = checkout(client)
    created = client.post("/api/v1/checkout/", payload, format="json")
    assert created.status_code == 201
    assert client.post("/api/v1/checkout/", payload, format="json").status_code == 200
    invoice = Invoice.objects.get(order=pedido_con_item)
    assert invoice.number == f"AZ-{invoice.pk:08d}"
    assert invoice.snapshot["payment_status"] == "pending"
    assert invoice.snapshot["total"] == created.json()["data"]["total"]
    assert invoice.snapshot["items"][0]["sku"] == oferta.sku

    response = download(client, pedido_con_item)
    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"
    assert response["Content-Disposition"] == f'attachment; filename="factura-{invoice.number}.pdf"'
    assert "no-store" in response["Cache-Control"]
    pdf = b"".join(response.streaming_content)
    reader = PdfReader(BytesIO(pdf))
    assert len(reader.pages) == 1
    parsed = reader.pages[0].extract_text()
    for value in (
        invoice.number, invoice.issued_on.strftime("%d/%m/%Y"), f"#{pedido_con_item.pk}",
        "Arcakane Zone", "TEST-ID-42", "Calle Comercial 9", "store@example.com",
        "Julián Ríos & Ana", "invoice-test@example.com", "Calle 10 # 12-34",
        "Apartamento 2", "110111", "Entregar a portería", "Bogotá", "Colombia",
        oferta.sku, oferta.videojuego.titulo, "80.000,00", "160.000,00",
        "Transferencia bancaria", "PAGO PENDIENTE", "no acredita un pago",
    ):
        assert value in parsed

    oferta.precio_vigente = "1.00"
    oferta.sku = "NEW-SKU"
    oferta.save(update_fields=["precio_vigente", "sku"])
    CheckoutDetails.objects.filter(order=pedido_con_item).update(street_address="Updated address")
    settings.INVOICE_SELLER = {"name": "New store name"}
    assert b"".join(download(client, pedido_con_item).streaming_content) == pdf
    assert Invoice.objects.filter(order=pedido_con_item).count() == 1


def test_only_owner_and_administrator_can_download(
    usuario_cliente, usuario_admin, usuario_soporte, usuario_gestor_inventario, pedido_con_item,
):
    assert download(client_for(usuario_cliente), pedido_con_item).status_code == 404
    assert not Invoice.objects.exists()
    confirmar_pedido(usuario_cliente, pedido_con_item.pk)

    anonymous = download(APIClient(), pedido_con_item)
    assert anonymous.status_code == 401
    assert anonymous.json()["error"]["code"] == "no_autenticado"
    for customer in (usuario_soporte, usuario_gestor_inventario):
        denied = download(client_for(customer), pedido_con_item)
        assert denied.status_code == 404
        assert denied.json()["error"]["code"] == "no_encontrado"

    for customer in (usuario_cliente, usuario_admin):
        assert download(client_for(customer), pedido_con_item).status_code == 200


def test_legacy_confirmation_and_cancellation_keep_original_pending_invoice(
    usuario_cliente, usuario_admin, pedido_con_item,
):
    confirmar_pedido(usuario_cliente, pedido_con_item.pk)
    invoice = Invoice.objects.get(order=pedido_con_item)
    assert invoice.snapshot["payment_status"] == "pending"
    assert invoice.snapshot["payment_method"] == ""
    assert invoice.snapshot["customer"]["email"] == usuario_cliente.email

    cambiar_estado_pedido(pedido_con_item.pk, "cancelado", actor=usuario_admin)
    assert download(client_for(usuario_cliente), pedido_con_item).status_code == 200
    assert Invoice.objects.get(order=pedido_con_item).pk == invoice.pk


def test_historical_confirmation_issues_once_and_numbers_increase(
    usuario_cliente, usuario_admin, pedido_con_item, oferta,
):
    Pedido.objects.filter(pk=pedido_con_item.pk).update(estado_id="confirmado")
    first_download = download(client_for(usuario_cliente), pedido_con_item)
    assert first_download.status_code == 200
    first = Invoice.objects.get(order=pedido_con_item)
    assert get_or_issue_invoice(pedido_con_item.pk) == first

    assert agregar_o_incrementar(usuario_admin, oferta.pk, 1)[0]
    second_order = confirmar_pedido(usuario_admin)
    second = Invoice.objects.get(order=second_order)
    assert second.pk == first.pk + 1
    assert second.number != first.number


def test_two_card_purchases_of_same_game_have_distinct_invoice_numbers(
    usuario_cliente, pedido_con_item, oferta, settings,
):
    settings.PAGOS_SIMULADO_MODO = "aprobar"
    settings.PAGOS_SIMULADO_DIFERIDO = False
    api = client_for(usuario_cliente)
    url = "/api/v1/checkout/"

    def buy_and_read_invoice():
        payload = {**checkout(api), "payment_method": "card_simulated", "card_brand": "visa"}
        response = api.post(url, payload, format="json")
        assert response.status_code == 201, response.json()
        order_id = response.json()["data"]["order_id"]
        metadata_url = f"/api/v1/pedidos/{order_id}/invoice/metadata/"
        metadata = api.get(metadata_url).json()["data"]
        pdf = download(api, Pedido.objects.get(pk=order_id))
        assert pdf["Content-Disposition"] == f'attachment; filename="factura-{metadata["number"]}.pdf"'
        first_page = PdfReader(BytesIO(b"".join(pdf.streaming_content))).pages[0].extract_text()
        assert metadata["number"] in first_page
        assert "PAGO REGISTRADO" in first_page
        assert "Tarjeta de crédito o débito (Visa)" in first_page
        assert "de prueba" not in first_page.lower()
        assert api.post(url, payload, format="json").status_code == 200
        assert api.get(metadata_url).json()["data"] == metadata
        return order_id, metadata["number"]

    first_order, first_number = buy_and_read_invoice()
    assert agregar_o_incrementar(usuario_cliente, oferta.pk)[0]
    second_order, second_number = buy_and_read_invoice()

    assert first_order == pedido_con_item.pk
    assert second_order != first_order
    assert int(second_number.removeprefix("AZ-")) > int(first_number.removeprefix("AZ-"))

    historical_invoice = Invoice.objects.get(order_id=first_order)
    historical_invoice.snapshot["payment_method"] = "Tarjeta de prueba (Visa)"
    historical_pdf = PdfReader(render_invoice_pdf(historical_invoice)).pages[0].extract_text()
    assert "Tarjeta de crédito o débito (Visa)" in historical_pdf


def test_invoice_repeats_table_headings_across_pages(usuario_cliente, pedido_con_item, oferta):
    Pedido.objects.filter(pk=pedido_con_item.pk).update(estado_id="confirmado")
    for index in range(1, 35):
        platform = type(oferta.plataforma).objects.create(nombre=f"Platform {index}")
        extra_offer = type(oferta).objects.create(
            videojuego=oferta.videojuego, plataforma=platform, sku=f"EXTRA-{index}",
            precio_vigente="1234.56",
        )
        DetallePedido.objects.create(
            pedido=pedido_con_item, oferta=extra_offer, cantidad=2,
            precio_unitario="1234.56", titulo_snapshot=f"Producto de muestra {index}",
            sku_snapshot=extra_offer.sku,
        )
    invoice = get_or_issue_invoice(pedido_con_item.pk)
    reader = PdfReader(render_invoice_pdf(invoice))
    assert len(reader.pages) > 1
    assert "PRODUCTO" in reader.pages[0].extract_text()
    final_page = reader.pages[-1].extract_text()
    assert "PRODUCTO" in final_page
    assert "Producto de muestra 34" in final_page
    assert "Total (COP)" in final_page


@pytest.mark.skipif(connection.vendor != "postgresql", reason="Requires PostgreSQL row locks.")
@pytest.mark.django_db(transaction=True)
def test_concurrent_confirmations_issue_distinct_numbers(
    usuario_cliente, usuario_admin, oferta, oferta_agotada,
):
    oferta_agotada.stock = 3
    oferta_agotada.save(update_fields=["stock"])
    for customer, product in ((usuario_cliente, oferta), (usuario_admin, oferta_agotada)):
        assert agregar_o_incrementar(customer, product.pk, 1)[0]

    barrier = Barrier(2, timeout=5)

    def submit(customer):
        try:
            client = client_for(customer)
            payload = checkout(client)
            barrier.wait()
            response = client.post("/api/v1/checkout/", payload, format="json")
            assert response.status_code == 201, response.json()
            return Invoice.objects.get(order_id=payload["cart_id"]).number
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        results = [executor.submit(submit, customer) for customer in (usuario_cliente, usuario_admin)]
        assert len({result.result(timeout=15) for result in results}) == 2
    assert Invoice.objects.count() == 2


def test_invoice_metadata_checks_ownership_and_shares_first_issuance(
    usuario_cliente, usuario_admin, usuario_soporte, pedido_con_item,
):
    path = f"/api/v1/pedidos/{pedido_con_item.pk}/invoice/metadata/"
    assert APIClient().get(path).status_code == 401
    assert client_for(usuario_cliente).get(path).status_code == 404
    assert not Invoice.objects.exists()

    Pedido.objects.filter(pk=pedido_con_item.pk).update(estado_id="confirmado")
    assert client_for(usuario_soporte).get(path).status_code == 404
    assert not Invoice.objects.exists()

    owner = client_for(usuario_cliente)
    response = owner.get(path)
    assert response.status_code == 200
    assert response["Cache-Control"] == "private, no-store"
    issued = Invoice.objects.get(order=pedido_con_item)
    assert response.json()["data"] == {
        "number": issued.number,
        "issued_on": issued.issued_on.isoformat(),
        "order_id": pedido_con_item.pk,
        "payment_status": "pending",
    }
    assert client_for(usuario_admin).get(path).json() == response.json()
    assert download(owner, pedido_con_item).status_code == 200
    assert Invoice.objects.count() == 1
