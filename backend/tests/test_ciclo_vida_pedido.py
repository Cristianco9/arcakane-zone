"""Ciclo de vida del pedido: matriz, transiciÃ³n Ãºnica, reembolso e historial."""
from decimal import Decimal
from importlib import import_module
from pathlib import Path
from types import SimpleNamespace

import pytest
from django.apps import apps as django_apps
from django.conf import settings
from django.core import mail
from django.db import connection
from django.test import override_settings
from inventario.models import MovimientoInventarioOfertaVideojuego
from pagos.models import IntentoPago, Venta
from pagos.services import procesar_pago_simulado
from pedidos.models import HistorialEstadoPedido, Pedido
from pedidos.services import cambiar_estado_pedido
from pedidos.transiciones import (
    MANUAL,
    SISTEMA,
    TRANSICIONES,
    codigos_permitidos_desde,
    matriz_como_datos,
    transicion_para,
)
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db


def _api(usuario=None):
    cliente = APIClient()
    if usuario is not None:
        cliente.force_authenticate(usuario)
    return cliente


def _historial_inicial(pedido):
    return HistorialEstadoPedido.objects.create(
        pedido=pedido,
        estado_id=pedido.estado_id,
        actor=None,
        observacion="Estado inicial del pedido.",
    )


def _pagar(pedido):
    with override_settings(PAGOS_SIMULADO_MODO="aprobar"):
        exito, _ = procesar_pago_simulado(pedido)
    assert exito
    pedido.refresh_from_db()
    assert pedido.estado_id == "pagado"
    return pedido


# â”€â”€ Matriz documentada â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€


def test_matriz_del_modulo_coincide_con_el_adr():
    ruta = Path(settings.BASE_DIR).parent / "docs" / "adr_az-s1-17-estados-catalogo.md"
    texto = ruta.read_text(encoding="utf-8")
    seccion = texto.split("#### Pedido", 1)[1].split("#### Intento de pago", 1)[0]

    documentadas = set()
    for linea in seccion.splitlines():
        if not linea.strip().startswith("|"):
            continue
        celdas = [celda.strip() for celda in linea.strip().strip("|").split("|")]
        if len(celdas) != 4:
            continue
        desde, hacia, disparador, implementada = celdas
        desde, hacia = desde.strip("`"), hacia.strip("`")
        if desde not in {"pendiente", "pagado", "cancelado", "confirmado"}:
            continue
        documentadas.add((desde, hacia, disparador, implementada.upper().startswith("S")))

    esperadas = {
        (tr.desde, tr.hacia, tr.disparador, tr.implementada) for tr in TRANSICIONES
    }
    assert documentadas == esperadas


def test_matriz_marca_origen_y_efectos():
    assert transicion_para("pendiente", "confirmado").tipo == MANUAL
    assert transicion_para("pendiente", "cancelado").tipo == MANUAL
    confirmado_cancelado = transicion_para("confirmado", "cancelado")
    assert confirmado_cancelado.tipo == MANUAL
    assert confirmado_cancelado.reembolsar_y_reponer is True
    # legado
    assert transicion_para("pendiente", "pagado").tipo == SISTEMA
    pagado_cancelado = transicion_para("pagado", "cancelado")
    assert pagado_cancelado.tipo == MANUAL
    assert pagado_cancelado.reembolsar_y_reponer is True
    assert transicion_para("cancelado", "pagado") is None
    assert codigos_permitidos_desde("cancelado") == []
    assert len(matriz_como_datos()) == 5



def test_cambio_a_pagado_por_sistema_escribe_historial(pedido_con_item):
    actualizado = cambiar_estado_pedido(
        pedido_con_item.pk, "pagado", actor=None, origen=SISTEMA
    )

    assert actualizado.estado_id == "pagado"
    filas = list(HistorialEstadoPedido.objects.filter(pedido=pedido_con_item))
    assert [(f.estado_id, f.actor_id) for f in filas] == [("pagado", None)]


def test_cambio_manual_falla_si_la_transicion_es_del_sistema(pedido_con_item):
    from api.exceptions import TransicionNoPermitida

    with pytest.raises(TransicionNoPermitida) as excinfo:
        cambiar_estado_pedido(
            pedido_con_item.pk, "pagado", actor=None, origen=MANUAL
        )

    detalles = excinfo.value.extra
    assert detalles["estado_actual"] == "pendiente"
    assert detalles["estado_solicitado"] == "pagado"
    assert "reservada al sistema" in str(excinfo.value.detail)
    assert not HistorialEstadoPedido.objects.filter(pedido=pedido_con_item).exists()


def test_crear_carrito_escribe_fila_inicial(usuario_cliente, oferta):
    from pedidos.services import get_or_create_carrito

    pedido = get_or_create_carrito(usuario_cliente)
    filas = HistorialEstadoPedido.objects.filter(pedido=pedido)
    assert filas.count() == 1
    assert filas.get().estado_id == "pendiente"

    # La misma llamada no duplica la fila inicial.
    get_or_create_carrito(usuario_cliente)
    assert HistorialEstadoPedido.objects.filter(pedido=pedido).count() == 1


# â”€â”€ API de transiciÃ³n â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€


@pytest.mark.parametrize(
    ("estado_inicial", "solicitado"),
    [
        ("pendiente", "pagado"),  # reservada al sistema
        ("cancelado", "pagado"),  # cancelado es terminal
        ("pagado", "pendiente"),  # no estÃ¡ en la matriz
        ("cancelado", "cancelado"),  # no hay auto-transiciÃ³n
    ],
)
def test_transicion_invalida_devuelve_409_con_matriz(
    pedido_con_item, usuario_admin, estado_inicial, solicitado
):
    Pedido.objects.filter(pk=pedido_con_item.pk).update(estado_id=estado_inicial)

    respuesta = _api(usuario_admin).post(
        f"/api/v1/pedidos/{pedido_con_item.pk}/transicion/",
        {"estado": solicitado, "observacion": "prueba"},
        format="json",
    )

    assert respuesta.status_code == 409
    cuerpo = respuesta.json()["error"]
    assert cuerpo["code"] == "transicion_no_permitida"
    detalles = cuerpo["details"]
    assert detalles["estado_actual"] == estado_inicial
    assert detalles["estado_solicitado"] == solicitado
    assert isinstance(detalles["transiciones_permitidas"], list)
    assert len(detalles["matriz"]) == 5


@pytest.mark.parametrize("cuerpo", [{}, {"estado": "inexistente"}])
def test_transicion_con_estado_invalido_devuelve_400(
    pedido_con_item, usuario_admin, cuerpo
):
    respuesta = _api(usuario_admin).post(
        f"/api/v1/pedidos/{pedido_con_item.pk}/transicion/", cuerpo, format="json"
    )

    assert respuesta.status_code == 400
    assert respuesta.json()["error"]["code"] == "datos_invalidos"


def test_transicion_devuelve_404_si_el_pedido_no_existe(usuario_admin):
    respuesta = _api(usuario_admin).post(
        "/api/v1/pedidos/999999/transicion/",
        {"estado": "cancelado"},
        format="json",
    )
    assert respuesta.status_code == 404


def test_transicion_valida_devuelve_200_con_el_serializer(
    pedido_con_item, usuario_admin
):
    _historial_inicial(pedido_con_item)
    respuesta = _api(usuario_admin).post(
        f"/api/v1/pedidos/{pedido_con_item.pk}/transicion/",
        {"estado": "cancelado", "observacion": "CancelaciÃ³n administrativa"},
        format="json",
    )

    assert respuesta.status_code == 200
    datos = respuesta.json()["data"]
    assert datos["estado"] == "cancelado"
    assert datos["id"] == pedido_con_item.pk
    fila = HistorialEstadoPedido.objects.get(pedido=pedido_con_item, estado_id="cancelado")
    assert fila.actor_id == usuario_admin.pk
    assert fila.observacion == "CancelaciÃ³n administrativa"


@pytest.mark.parametrize(
    ("usuario", "esperado"),
    [
        (None, 401),
        ("usuario_cliente", 403),
        ("usuario_soporte", 403),
        ("usuario_admin", 200),
    ],
)
def test_rbac_de_la_ruta_de_transicion(
    request, pedido_con_item, usuario, esperado
):
    usuario = request.getfixturevalue(usuario) if usuario else None
    respuesta = _api(usuario).post(
        f"/api/v1/pedidos/{pedido_con_item.pk}/transicion/",
        {"estado": "cancelado"},
        format="json",
    )
    assert respuesta.status_code == esperado


# â”€â”€ CancelaciÃ³n de un pedido pagado â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€


def test_cancelar_pagado_repone_stock_y_registra_reembolso(
    pedido_con_item, oferta, usuario_cliente, usuario_admin, client
):
    stock_inicial = oferta.stock
    cantidad = pedido_con_item.detalles.first().cantidad
    _historial_inicial(pedido_con_item)
    _pagar(pedido_con_item)
    intento_aprobado = IntentoPago.objects.get(
        pedido=pedido_con_item, estado_id="aprobado"
    )
    total = Venta.objects.get(pedido=pedido_con_item).total

    respuesta = _api(usuario_admin).post(
        f"/api/v1/pedidos/{pedido_con_item.pk}/transicion/",
        {"estado": "cancelado", "observacion": "DevoluciÃ³n solicitada"},
        format="json",
    )
    assert respuesta.status_code == 200
    pedido_con_item.refresh_from_db()
    oferta.refresh_from_db()
    intento_aprobado.refresh_from_db()

    assert pedido_con_item.estado_id == "cancelado"
    assert oferta.stock == stock_inicial
    assert Venta.objects.filter(pedido=pedido_con_item).count() == 1
    assert intento_aprobado.estado_id == "aprobado"

    detalle = pedido_con_item.detalles.first()
    clave = f"devolucion-detalle-{detalle.pk}"
    devoluciones = MovimientoInventarioOfertaVideojuego.objects.filter(
        clave_idempotencia=clave
    )
    assert devoluciones.count() == 1
    entrada = devoluciones.get()
    assert entrada.tipo_movimiento.codigo == "ENTRADA"
    assert entrada.motivo.codigo == "DEVOLUCION"
    assert entrada.cantidad == cantidad
    assert entrada.usuario_responsable_id == usuario_admin.pk
    assert entrada.detalle_pedido_id is None
    salida = pedido_con_item.detalles.first().movimiento_inventario.get(
        tipo_movimiento__codigo="SALIDA"
    )
    assert entrada.movimiento_compensado_id == salida.pk

    reembolso = IntentoPago.objects.get(pedido=pedido_con_item, estado_id="reembolsado")
    assert reembolso.importe == total
    assert reembolso.referencia == f"RMB-{pedido_con_item.pk}"
    assert reembolso.clave_idempotencia == f"reembolso-pedido-{pedido_con_item.pk}"
    assert reembolso.pk != intento_aprobado.pk

    estados = list(
        HistorialEstadoPedido.objects.filter(pedido=pedido_con_item).values_list(
            "estado_id", flat=True
        )
    )
    assert estados == ["pendiente", "pagado", "cancelado"]

    # La Venta se conserva pero los reportes no la cuentan.
    dashboard = _api(usuario_admin).get("/api/v1/reportes/dashboard/")
    assert dashboard.json()["data"]["resumen"]["total_ventas"] == "0.00"
    ventas_api = _api(usuario_admin).get("/api/v1/reportes/ventas/")
    assert ventas_api.json()["data"]["resumen"]["total_periodo"] == "0.00"
    assert ventas_api.json()["data"]["resultados"] == []

    client.force_login(usuario_admin)
    reporte_html = client.get("/reportes/ventas/")
    assert reporte_html.status_code == 200
    assert reporte_html.context["total_periodo"] == Decimal("0")


def test_cancelar_dos_veces_no_repone_dos_veces(
    pedido_con_item, oferta, usuario_admin
):
    oferta_inicial = oferta.stock
    _pagar(pedido_con_item)
    url = f"/api/v1/pedidos/{pedido_con_item.pk}/transicion/"
    cuerpo = {"estado": "cancelado", "observacion": "DevoluciÃ³n"}

    primera = _api(usuario_admin).post(url, cuerpo, format="json")
    segunda = _api(usuario_admin).post(url, cuerpo, format="json")

    assert primera.status_code == 200
    assert segunda.status_code == 409
    assert segunda.json()["error"]["code"] == "transicion_no_permitida"
    oferta.refresh_from_db()
    assert oferta.stock == oferta_inicial
    assert IntentoPago.objects.filter(
        pedido=pedido_con_item, estado_id="reembolsado"
    ).count() == 1
    assert HistorialEstadoPedido.objects.filter(
        pedido=pedido_con_item, estado_id="cancelado"
    ).count() == 1


# â”€â”€ Historial y visibilidad por rol â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€


def test_historial_ordeno_y_actor_segun_rol(
    pedido_con_item, usuario_cliente, usuario_admin, usuario_soporte
):
    from cuentas.models import Usuario

    _historial_inicial(pedido_con_item)
    _pagar(pedido_con_item)
    _api(usuario_admin).post(
        f"/api/v1/pedidos/{pedido_con_item.pk}/transicion/",
        {"estado": "cancelado", "observacion": "DevoluciÃ³n"},
        format="json",
    )
    url = f"/api/v1/pedidos/{pedido_con_item.pk}/historial/"

    cliente = _api(usuario_cliente).get(url)
    assert cliente.status_code == 200
    filas = cliente.json()["data"]
    assert [fila["desde"] for fila in filas] == [None, "pendiente", "pagado"]
    assert [fila["hacia"] for fila in filas] == ["pendiente", "pagado", "cancelado"]
    assert all("id" not in fila["actor"] for fila in filas)
    assert [fila["actor"]["tipo"] for fila in filas] == [
        "sistema",
        "sistema",
        "administracion",
    ]

    soporte = _api(usuario_soporte).get(url)
    assert soporte.status_code == 200
    actor_admin = soporte.json()["data"][-1]["actor"]
    assert actor_admin["id"] == usuario_admin.pk
    assert actor_admin["usuario"] == usuario_admin.username

    otro = Usuario.objects.create_user(username="otro_cliente", password="pass1234!")
    assert _api(otro).get(url).status_code == 404


# â”€â”€ Correo opcional â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€


def test_correo_solo_si_esta_activado_y_no_falla_la_transicion(
    pedido_con_item,
    usuario_admin,
    django_capture_on_commit_callbacks,
):
    url = f"/api/v1/pedidos/{pedido_con_item.pk}/transicion/"
    cuerpo = {"estado": "cancelado"}

    with django_capture_on_commit_callbacks(execute=True):
        _api(usuario_admin).post(url, cuerpo, format="json")
    assert mail.outbox == []

    with override_settings(PEDIDOS_NOTIFICAR_CAMBIOS=True):
        with django_capture_on_commit_callbacks(execute=True):
            respuesta = _api(usuario_admin).post(url, cuerpo, format="json")
    assert respuesta.status_code == 409  # ya cancelado: no hay correo nuevo

    otro = Pedido.objects.create(cliente=pedido_con_item.cliente, estado_id="pendiente")
    with override_settings(PEDIDOS_NOTIFICAR_CAMBIOS=True):
        with django_capture_on_commit_callbacks(execute=True):
            respuesta = _api(usuario_admin).post(
                f"/api/v1/pedidos/{otro.pk}/transicion/", cuerpo, format="json"
            )
    assert respuesta.status_code == 200
    assert len(mail.outbox) == 1
    mensaje = mail.outbox[0]
    assert f"Pedido #{otro.pk}" in mensaje.subject
    assert "cancelado" in mensaje.body.lower()
    assert mensaje.alternatives[0][1] == "text/html"
    assert "RMB-" not in mensaje.body


def test_fallo_de_correo_no_revierte_la_transicion(
    pedido_con_item,
    usuario_admin,
    django_capture_on_commit_callbacks,
):
    from unittest.mock import patch

    with override_settings(PEDIDOS_NOTIFICAR_CAMBIOS=True):
        with patch(
            "pedidos.notificaciones.EmailMultiAlternatives.send",
            side_effect=RuntimeError("smtp caÃ­do"),
        ):
            with django_capture_on_commit_callbacks(execute=True):
                respuesta = _api(usuario_admin).post(
                    f"/api/v1/pedidos/{pedido_con_item.pk}/transicion/",
                    {"estado": "cancelado"},
                    format="json",
                )

    assert respuesta.status_code == 200
    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "cancelado"


# â”€â”€ MigraciÃ³n de datos â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€


def test_migracion_reembolsado_idempotente_y_reversible(pedido_con_item):
    modulo = import_module("pagos.migrations.0019_reembolsado_estado_pago")
    Estado = IntentoPago._meta.get_field("estado").remote_field.model
    editor = SimpleNamespace(connection=connection)

    modulo.sembrar(django_apps, editor)
    modulo.sembrar(django_apps, editor)
    assert Estado.objects.filter(codigo="reembolsado").count() == 1

    IntentoPago.objects.create(
        pedido=pedido_con_item,
        importe=Decimal("10.00"),
        estado_id="reembolsado",
        referencia="RMB-test-migracion",
    )
    with pytest.raises(RuntimeError, match="reembolsado"):
        modulo.deshacer(django_apps, editor)
    assert Estado.objects.filter(codigo="reembolsado").exists()

    IntentoPago.objects.filter(referencia="RMB-test-migracion").delete()
    modulo.deshacer(django_apps, editor)
    assert not Estado.objects.filter(codigo="reembolsado").exists()
    modulo.sembrar(django_apps, editor)
    assert Estado.objects.filter(codigo="reembolsado").count() == 1
