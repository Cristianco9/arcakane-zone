"""Carreras de transiciones de pedido: solo válidas en PostgreSQL.

SQLite no bloquea con ``SELECT FOR UPDATE``; igual que en las pruebas de pagos,
se omiten explícitamente en otros motores. Sin sleeps: ``Barrier`` y cada hilo
cierra su propia conexión.
"""
import threading

import pytest
from django.db import connection
from django.test import override_settings
from pagos.models import IntentoPago
from pagos.services import procesar_pago_simulado
from rest_framework.test import APIClient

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
        except BaseException as exc:  # se reenvía en el hilo principal
            errores.append(exc)
        finally:
            connection.close()

    hilos = [
        threading.Thread(target=correr, args=(indice, operacion))
        for indice, operacion in enumerate(operaciones)
    ]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join()

    if errores:
        raise errores[0]
    return resultados


def _transicion(usuario, pedido_id, estado="cancelado"):
    cliente = APIClient()
    cliente.force_authenticate(usuario)
    return cliente.post(
        f"/api/v1/pedidos/{pedido_id}/transicion/",
        {"estado": estado, "observacion": "Carrera"},
        format="json",
    )


def test_dos_transiciones_simultaneas_una_gana(usuario_admin, pedido_con_item):
    resultados = _ejecutar_en_paralelo(
        lambda: _transicion(usuario_admin, pedido_con_item.pk),
        lambda: _transicion(usuario_admin, pedido_con_item.pk),
    )

    assert sorted(r.status_code for r in resultados) == [200, 409]
    perdedor = next(r for r in resultados if r.status_code == 409)
    assert perdedor.json()["error"]["code"] == "transicion_no_permitida"
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "cancelado"


def test_dos_cancelaciones_de_pagado_reponen_una_sola_vez(
    usuario_admin, pedido_con_item, oferta
):
    with override_settings(PAGOS_SIMULADO_MODO="aprobar"):
        exito, _ = procesar_pago_simulado(pedido_con_item)
    assert exito
    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    stock_pagado = oferta.stock

    resultados = _ejecutar_en_paralelo(
        lambda: _transicion(usuario_admin, pedido_con_item.pk),
        lambda: _transicion(usuario_admin, pedido_con_item.pk),
    )

    assert sorted(r.status_code for r in resultados) == [200, 409]
    oferta.refresh_from_db()
    assert oferta.stock == stock_pagado + pedido_con_item.detalles.first().cantidad
    assert IntentoPago.objects.filter(
        pedido=pedido_con_item, estado_id="reembolsado"
    ).count() == 1
