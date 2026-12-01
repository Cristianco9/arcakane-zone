"""
Pruebas del pago simulado:
  - Aprobado: estado → pagado, stock descontado, Venta generada
  - Rechazado: estado sigue pendiente, stock sin cambios, Venta NO generada
  - No se puede pagar un pedido ya pagado
"""
import pytest
from django.test import override_settings

from pagos.models import IntentoPago, Venta
from pagos.services import procesar_pago_simulado
from pedidos.models import Pedido


@pytest.mark.django_db
def test_pago_aprobado_cambia_estado_a_pagado(pedido_con_item):
    with override_settings(PAGOS_SIMULADO_MODO="aprobar"):
        exito, _ = procesar_pago_simulado(pedido_con_item)

    assert exito is True
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "pagado"


@pytest.mark.django_db
def test_pago_aprobado_descuenta_stock(pedido_con_item, oferta):
    stock_inicial = oferta.stock
    cantidad_pedida = pedido_con_item.detalles.first().cantidad

    with override_settings(PAGOS_SIMULADO_MODO="aprobar"):
        procesar_pago_simulado(pedido_con_item)

    oferta.refresh_from_db()
    assert oferta.stock == stock_inicial - cantidad_pedida


@pytest.mark.django_db
def test_pago_aprobado_genera_venta(pedido_con_item):
    with override_settings(PAGOS_SIMULADO_MODO="aprobar"):
        procesar_pago_simulado(pedido_con_item)

    assert Venta.objects.filter(pedido=pedido_con_item).exists()
    venta = Venta.objects.get(pedido=pedido_con_item)
    intento = IntentoPago.objects.get(pedido=pedido_con_item, estado_id="aprobado")
    assert venta.total == pedido_con_item.total
    assert venta.intento_aprobado_id == intento.pk


@pytest.mark.django_db
def test_pago_rechazado_no_cambia_estado(pedido_con_item):
    with override_settings(PAGOS_SIMULADO_MODO="rechazar"):
        exito, _ = procesar_pago_simulado(pedido_con_item)

    assert exito is False
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "pendiente"


@pytest.mark.django_db
def test_pago_rechazado_no_descuenta_stock(pedido_con_item, oferta):
    stock_inicial = oferta.stock

    with override_settings(PAGOS_SIMULADO_MODO="rechazar"):
        procesar_pago_simulado(pedido_con_item)

    oferta.refresh_from_db()
    assert oferta.stock == stock_inicial


@pytest.mark.django_db
def test_pago_rechazado_no_genera_venta(pedido_con_item):
    with override_settings(PAGOS_SIMULADO_MODO="rechazar"):
        procesar_pago_simulado(pedido_con_item)

    assert not Venta.objects.filter(pedido=pedido_con_item).exists()


@pytest.mark.django_db
def test_no_se_puede_pagar_pedido_ya_pagado(pedido_con_item):
    """Intentar pagar un pedido que ya fue pagado debe fallar."""
    with override_settings(PAGOS_SIMULADO_MODO="aprobar"):
        procesar_pago_simulado(pedido_con_item)

    # Segundo intento sobre el mismo pedido
    exito, mensaje = procesar_pago_simulado(pedido_con_item)
    assert exito is False
    assert "pendiente" in mensaje.lower()
