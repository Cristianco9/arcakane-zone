"""Webhook firmado y modo diferido de la pasarela (AZ-S2-BE-12)."""
import hashlib
import hmac
import json
import time

import pytest
from django.test import override_settings
from rest_framework.test import APIClient
from rest_framework.views import APIView

from api.views.pagos import PagoWebhookView
from inventario.models import MovimientoInventarioOfertaVideojuego
from pagos.models import IntentoPago, Venta
from pedidos.models import Pedido

SECRETO = "secreto-webhook-de-prueba"
URL_WEBHOOK = "/api/v1/pagos/webhook/"


def _evento(referencia, tipo="pago.aprobado", id_evento="evt-1"):
    return {"id_evento": id_evento, "tipo": tipo, "referencia": referencia}


def _cuerpo(evento):
    return json.dumps(evento, separators=(",", ":")).encode("utf-8")


def _firmar(cuerpo, marca=None, secreto=SECRETO):
    marca = str(int(time.time()) if marca is None else marca)
    firma = hmac.new(
        secreto.encode("utf-8"),
        marca.encode("utf-8") + b"." + cuerpo,
        hashlib.sha256,
    ).hexdigest()
    return {"HTTP_X_FIRMA_PAGO": firma, "HTTP_X_FIRMA_TIMESTAMP": marca}


def _enviar(evento=None, *, cuerpo=None, cabeceras=None, cliente=None):
    cliente = cliente or APIClient()
    cuerpo = _cuerpo(evento) if cuerpo is None else cuerpo
    cabeceras = _firmar(cuerpo) if cabeceras is None else cabeceras
    return cliente.post(
        URL_WEBHOOK,
        data=cuerpo,
        content_type="application/json",
        **cabeceras,
    )


@pytest.fixture
def intento_pendiente(pedido_con_item):
    return IntentoPago.objects.create(
        pedido=pedido_con_item,
        importe=pedido_con_item.total,
        estado_id="pendiente",
        referencia="WEBHOOK-REF-1",
    )


pytestmark = pytest.mark.django_db


@override_settings(PAGOS_WEBHOOK_SECRETO=SECRETO)
def test_firma_valida_finaliza_el_intento(intento_pendiente, pedido_con_item, oferta):
    cantidad = pedido_con_item.detalles.first().cantidad
    stock_inicial = oferta.stock

    respuesta = _enviar(_evento(intento_pendiente.referencia))

    assert respuesta.status_code == 200
    assert respuesta.json()["data"]["ya_procesado"] is False
    intento_pendiente.refresh_from_db()
    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    assert intento_pendiente.estado_id == "aprobado"
    assert pedido_con_item.estado_id == "pagado"
    assert oferta.stock == stock_inicial - cantidad
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1
    assert MovimientoInventarioOfertaVideojuego.objects.count() == 1


@override_settings(PAGOS_WEBHOOK_SECRETO=SECRETO)
def test_rechazo_del_webhook_no_toca_stock_ni_venta(
    intento_pendiente, pedido_con_item, oferta
):
    stock_inicial = oferta.stock

    respuesta = _enviar(
        _evento(intento_pendiente.referencia, tipo="pago.rechazado")
    )

    assert respuesta.status_code == 200
    intento_pendiente.refresh_from_db()
    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    assert intento_pendiente.estado_id == "rechazado"
    assert pedido_con_item.estado_id == "pendiente"
    assert oferta.stock == stock_inicial
    assert not Venta.objects.exists()
    assert not MovimientoInventarioOfertaVideojuego.objects.exists()


@pytest.mark.parametrize(
    "cabeceras",
    [
        {},
        {"HTTP_X_FIRMA_PAGO": "invalida", "HTTP_X_FIRMA_TIMESTAMP": "123"},
    ],
)
@override_settings(PAGOS_WEBHOOK_SECRETO=SECRETO)
def test_firma_ausente_o_invalida_no_procesa_el_evento(
    cabeceras, intento_pendiente, pedido_con_item
):
    cuerpo = _cuerpo(_evento(intento_pendiente.referencia))

    respuesta = _enviar(cuerpo=cuerpo, cabeceras=cabeceras)

    assert respuesta.status_code == 401
    assert respuesta.json()["error"]["code"] == "firma_invalida"
    intento_pendiente.refresh_from_db()
    assert intento_pendiente.estado_id == "pendiente"
    assert not Venta.objects.exists()
    assert not MovimientoInventarioOfertaVideojuego.objects.exists()


@override_settings(PAGOS_WEBHOOK_SECRETO="")
def test_sin_secreto_rechaza_todo_incluso_con_firma_valida(intento_pendiente):
    cuerpo = _cuerpo(_evento(intento_pendiente.referencia))

    respuesta = _enviar(cuerpo=cuerpo, cabeceras=_firmar(cuerpo))

    assert respuesta.status_code == 401
    assert respuesta.json()["error"]["code"] == "firma_invalida"
    intento_pendiente.refresh_from_db()
    assert intento_pendiente.estado_id == "pendiente"


@override_settings(PAGOS_WEBHOOK_SECRETO=SECRETO)
def test_cuerpo_mal_formado_devuelve_400(intento_pendiente):
    cuerpo = b"{no es json"
    respuesta = _enviar(cuerpo=cuerpo, cabeceras=_firmar(cuerpo))

    assert respuesta.status_code == 400
    assert respuesta.json()["error"]["code"] == "datos_invalidos"
    intento_pendiente.refresh_from_db()
    assert intento_pendiente.estado_id == "pendiente"


@override_settings(PAGOS_WEBHOOK_SECRETO=SECRETO)
def test_tipo_desconocido_devuelve_400(intento_pendiente):
    evento = _evento(intento_pendiente.referencia, tipo="pago.gratuito")

    respuesta = _enviar(evento)

    assert respuesta.status_code == 400
    assert respuesta.json()["error"]["code"] == "datos_invalidos"
    assert "tipo" in respuesta.json()["error"]["details"]
    intento_pendiente.refresh_from_db()
    assert intento_pendiente.estado_id == "pendiente"


@override_settings(PAGOS_WEBHOOK_SECRETO=SECRETO)
def test_evento_repetido_es_200_sin_efectos(intento_pendiente, pedido_con_item, oferta):
    evento = _evento(intento_pendiente.referencia)
    primera = _enviar(evento)
    segunda = _enviar(evento)

    assert primera.status_code == 200
    assert primera.json()["data"]["ya_procesado"] is False
    assert segunda.status_code == 200
    assert segunda.json()["data"]["ya_procesado"] is True
    assert segunda["Idempotent-Replayed"] == "true"
    assert IntentoPago.objects.filter(pedido=pedido_con_item).count() == 1
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1
    assert MovimientoInventarioOfertaVideojuego.objects.count() == 1
    oferta.refresh_from_db()
    assert oferta.stock == 8


@override_settings(PAGOS_WEBHOOK_SECRETO=SECRETO)
def test_evento_contradictorio_devuelve_409_sin_modificar(
    intento_pendiente, pedido_con_item, oferta
):
    assert _enviar(_evento(intento_pendiente.referencia)).status_code == 200

    respuesta = _enviar(
        _evento(intento_pendiente.referencia, tipo="pago.rechazado", id_evento="evt-2")
    )

    assert respuesta.status_code == 409
    assert respuesta.json()["error"]["code"] == "evento_conflictivo"
    intento_pendiente.refresh_from_db()
    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    assert intento_pendiente.estado_id == "aprobado"
    assert pedido_con_item.estado_id == "pagado"
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1
    assert MovimientoInventarioOfertaVideojuego.objects.count() == 1
    assert oferta.stock == 8


@override_settings(PAGOS_WEBHOOK_SECRETO=SECRETO)
def test_referencia_inexistente_devuelve_404():
    respuesta = _enviar(_evento("NO-EXISTE"))

    assert respuesta.status_code == 404
    assert respuesta.json()["error"]["code"] == "intento_no_encontrado"


@override_settings(
    PAGOS_WEBHOOK_SECRETO=SECRETO, PAGOS_WEBHOOK_TOLERANCIA_SEGUNDOS=1
)
def test_marca_de_tiempo_fuera_de_tolerancia(intento_pendiente):
    cuerpo = _cuerpo(_evento(intento_pendiente.referencia))
    antigua = int(time.time()) - 600

    respuesta = _enviar(cuerpo=cuerpo, cabeceras=_firmar(cuerpo, marca=antigua))

    assert respuesta.status_code == 401
    assert respuesta.json()["error"]["code"] == "firma_invalida"
    intento_pendiente.refresh_from_db()
    assert intento_pendiente.estado_id == "pendiente"


@override_settings(PAGOS_WEBHOOK_SECRETO=SECRETO)
def test_webhook_es_inmune_a_csrf_y_no_anula_los_throttles(
    intento_pendiente, pedido_con_item
):
    cliente = APIClient(enforce_csrf_checks=True)
    assert PagoWebhookView.get_throttles is APIView.get_throttles

    respuesta = _enviar(_evento(intento_pendiente.referencia), cliente=cliente)

    assert respuesta.status_code == 200
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "pagado"


@override_settings(PAGOS_WEBHOOK_SECRETO=SECRETO, PAGOS_SIMULADO_DIFERIDO=True)
def test_modo_diferido_no_descuenta_stock_hasta_el_webhook(
    usuario_cliente, pedido_con_item, oferta
):
    cantidad = pedido_con_item.detalles.first().cantidad
    stock_inicial = oferta.stock
    cliente = APIClient()
    cliente.force_authenticate(usuario_cliente)

    pago = cliente.post(
        "/api/v1/pagos/", {"pedido": pedido_con_item.pk}, format="json"
    )

    assert pago.status_code == 202
    intento = IntentoPago.objects.get(pedido=pedido_con_item)
    assert intento.estado_id == "pendiente"
    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    assert pedido_con_item.estado_id == "pendiente"
    assert oferta.stock == stock_inicial
    assert not Venta.objects.exists()
    assert not MovimientoInventarioOfertaVideojuego.objects.exists()

    webhook = _enviar(_evento(intento.referencia))

    assert webhook.status_code == 200
    assert webhook.json()["data"]["ya_procesado"] is False
    intento.refresh_from_db()
    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    assert intento.estado_id == "aprobado"
    assert pedido_con_item.estado_id == "pagado"
    assert oferta.stock == stock_inicial - cantidad
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1
    assert MovimientoInventarioOfertaVideojuego.objects.count() == 1
    assert Pedido.objects.filter(pk=pedido_con_item.pk).count() == 1
