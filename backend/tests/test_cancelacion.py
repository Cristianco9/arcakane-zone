"""
Pruebas de cancelación de pedidos:
  - Un pedido pendiente SÍ puede cancelarse
  - Un pedido pagado NO puede cancelarse
  - Un pedido ya cancelado NO puede cancelarse de nuevo
"""
import pytest
from django.test import override_settings

from pagos.services import procesar_pago_simulado
from pedidos.models import Pedido
from pedidos.services import cancelar_pedido


@pytest.mark.django_db
def test_cancelar_pedido_pendiente(pedido_con_item):
    exito, mensaje = cancelar_pedido(pedido_con_item)

    assert exito is True
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "cancelado"


@pytest.mark.django_db
def test_no_cancelar_pedido_pagado(pedido_con_item):
    with override_settings(PAGOS_SIMULADO_MODO="aprobar"):
        procesar_pago_simulado(pedido_con_item)

    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "pagado"

    exito, mensaje = cancelar_pedido(pedido_con_item)
    assert exito is False
    assert "pendiente" in mensaje.lower()
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "pagado"  # no cambió


@pytest.mark.django_db
def test_no_cancelar_pedido_ya_cancelado(pedido_con_item):
    cancelar_pedido(pedido_con_item)
    exito, mensaje = cancelar_pedido(pedido_con_item)  # segundo intento
    assert exito is False
    assert "pendiente" in mensaje.lower()
