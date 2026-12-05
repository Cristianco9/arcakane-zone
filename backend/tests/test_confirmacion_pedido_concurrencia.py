"""Concurrencia al confirmar pedidos: solo válida en PostgreSQL.

Dos confirmaciones simultáneas sobre el mismo carrito no deben duplicar
venta, intentos ni descuento de stock.
"""
import threading

import pytest
from django.db import connection
from rest_framework.test import APIClient

from pagos.models import IntentoPago, Venta
from pedidos.models import Pedido

pytestmark = [
    pytest.mark.skipif(
        connection.vendor != "postgresql",
        reason=(
            "select_for_update no bloquea en SQLite: la carrera solo se puede "
            "verificar en PostgreSQL."
        ),
    ),
    pytest.mark.django_db(transaction=True),
]


def _ejecutar_en_paralelo(*operaciones):
    barrera = threading.Barrier(len(operaciones))
    resultados = [None] * len(operaciones)
    errores = []

    def correr(indice, operacion):
        try:
            barrera.wait()
            resultados[indice] = operacion()
        except BaseException as exc:
            errores.append(exc)
        finally:
            connection.close()

    hilos = [
        threading.Thread(target=correr, args=(i, op))
        for i, op in enumerate(operaciones)
    ]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join()
    if errores:
        raise errores[0]
    return resultados


def _confirmar(usuario):
    client = APIClient()
    client.force_authenticate(usuario)
    return client.post("/api/v1/carrito/confirmar/", {}, format="json")


def test_confirmacion_concurrente_no_duplica_pedido_ni_venta(
    usuario_cliente, pedido_con_item, oferta
):
    stock_inicial = oferta.stock
    cantidad = pedido_con_item.detalles.first().cantidad

    r1, r2 = _ejecutar_en_paralelo(
        lambda: _confirmar(usuario_cliente),
        lambda: _confirmar(usuario_cliente),
    )

    assert sorted([r1.status_code, r2.status_code]) in ([201, 400], [201, 409])

    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    assert pedido_con_item.estado_id == "confirmado"
    assert oferta.stock == stock_inicial - cantidad
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1
    assert IntentoPago.objects.filter(pedido=pedido_con_item).count() == 1
    assert Pedido.objects.filter(cliente=usuario_cliente).count() == 1
