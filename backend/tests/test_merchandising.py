"""Pruebas del motor de merchandising dinámico (AZ-S3-BE-01)."""
import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from catalogo.merchandising import seleccionar_merchandising
from catalogo.models import (
    DecisionMerchandising,
    OfertaVideojuego,
    Plataforma,
    Videojuego,
)
from pagos.models import IntentoPago, Venta
from pedidos.models import DetallePedido, Pedido

pytestmark = pytest.mark.django_db


# ── Helpers ──────────────────────────────────────────────────────────────────

def _crear_titulo(
    titulo,
    precio=100000,
    *,
    stock=10,
    activo=True,
    estado_publicacion="publicado",
):
    videojuego = Videojuego.objects.create(titulo=titulo, activo=activo)
    plataforma = Plataforma.objects.create(nombre=f"PC-{uuid.uuid4().hex[:8]}")
    oferta = OfertaVideojuego.objects.create(
        videojuego=videojuego,
        plataforma=plataforma,
        precio_vigente=Decimal(str(precio)),
        stock=stock,
        sku=f"SKU-{uuid.uuid4().hex[:12].upper()}",
        estado_publicacion_id=estado_publicacion,
    )
    return videojuego, oferta


def _registrar_venta(
    usuario,
    oferta,
    cantidad,
    *,
    precio_unitario=None,
    dias_atras=0,
    estado_pedido="pagado",
):
    precio = Decimal(
        str(precio_unitario if precio_unitario is not None else oferta.precio_vigente)
    )
    total = precio * cantidad
    pedido = Pedido.objects.create(cliente=usuario, estado_id=estado_pedido)
    DetallePedido.objects.create(
        pedido=pedido,
        oferta=oferta,
        cantidad=cantidad,
        precio_unitario=precio,
    )
    intento = IntentoPago.objects.create(
        pedido=pedido,
        importe=total,
        estado_id="aprobado",
        referencia=f"AP-{uuid.uuid4().hex[:12].upper()}",
    )
    venta = Venta.objects.create(
        pedido=pedido,
        intento_aprobado=intento,
        total=total,
    )
    if dias_atras:
        Venta.objects.filter(pk=venta.pk).update(
            registrada_en=timezone.now() - timedelta(days=dias_atras)
        )
    return venta


def _ids(items):
    return [item.metricas.videojuego.pk for item in items]


# ── Análisis y clasificación ─────────────────────────────────────────────────

def test_destacados_usan_ventas_reales_y_ordenan_por_puntuacion(usuario_cliente):
    vj_exito, oferta_exito = _crear_titulo("Éxito", stock=20)
    vj_medio, oferta_medio = _crear_titulo("Medio", stock=20)
    vj_frio, _oferta_frio = _crear_titulo("Frío", stock=20)

    _registrar_venta(usuario_cliente, oferta_exito, 10)
    _registrar_venta(usuario_cliente, oferta_medio, 4)

    seleccion = seleccionar_merchandising(
        limite_destacados=2, limite_ofertas=1, rotacion=1
    )

    assert _ids(seleccion.destacados) == [vj_exito.pk, vj_medio.pk]
    assert _ids(seleccion.ofertas) == [vj_frio.pk]
    assert seleccion.destacados[0].metricas.unidades_vendidas == 10
    assert seleccion.destacados[0].metricas.ingresos == Decimal("1000000.00")


def test_solo_ventas_consolidadas_cuentan(usuario_cliente):
    vj_vigente, oferta_vigente = _crear_titulo("Vigente")
    vj_otros, oferta_otros = _crear_titulo("Otros")

    _registrar_venta(usuario_cliente, oferta_vigente, 2)
    _registrar_venta(usuario_cliente, oferta_otros, 80, estado_pedido="cancelado")
    pendiente = Pedido.objects.create(cliente=usuario_cliente, estado_id="pendiente")
    DetallePedido.objects.create(
        pedido=pendiente,
        oferta=oferta_otros,
        cantidad=50,
        precio_unitario=oferta_otros.precio_vigente,
    )

    seleccion = seleccionar_merchandising(
        limite_destacados=1, limite_ofertas=1, rotacion=2
    )

    assert _ids(seleccion.destacados) == [vj_vigente.pk]
    assert seleccion.destacados[0].metricas.unidades_vendidas == 2
    assert _ids(seleccion.ofertas) == [vj_otros.pk]
    assert seleccion.ofertas[0].metricas.unidades_vendidas == 0


def test_excluye_agotados_inactivos_y_no_publicados(usuario_cliente):
    vj_disponible, _ = _crear_titulo("Disponible", stock=5)
    _crear_titulo("Agotado", stock=0)
    _crear_titulo("Inactivo", stock=10, activo=False)
    _crear_titulo("Borrador", stock=10, estado_publicacion="borrador")

    seleccion = seleccionar_merchandising(
        limite_destacados=10, limite_ofertas=10, rotacion=3
    )

    ids = set(_ids(seleccion.destacados) + _ids(seleccion.ofertas))
    assert ids == {vj_disponible.pk}


def test_periodo_configurable_excluye_ventas_antiguas(usuario_cliente):
    vj_reciente, oferta_reciente = _crear_titulo("Reciente", stock=50)
    vj_antiguo, oferta_antiguo = _crear_titulo("Antiguo", stock=50)

    _registrar_venta(usuario_cliente, oferta_reciente, 2, dias_atras=5)
    _registrar_venta(usuario_cliente, oferta_antiguo, 100, dias_atras=60)

    corto = seleccionar_merchandising(
        periodo_dias=30, limite_destacados=1, limite_ofertas=1, rotacion=13
    )
    assert _ids(corto.destacados) == [vj_reciente.pk]
    assert corto.destacados[0].metricas.unidades_vendidas == 2

    largo = seleccionar_merchandising(
        periodo_dias=90, limite_destacados=1, limite_ofertas=1, rotacion=14
    )
    assert _ids(largo.destacados) == [vj_antiguo.pk]
    assert largo.destacados[0].metricas.unidades_vendidas == 100


def test_agrega_ventas_de_todas_las_ofertas_del_titulo(usuario_cliente):
    videojuego, oferta_pc = _crear_titulo("Multiplataforma", precio=100000, stock=20)
    oferta_consola = OfertaVideojuego.objects.create(
        videojuego=videojuego,
        plataforma=Plataforma.objects.create(nombre=f"Consola-{uuid.uuid4().hex[:8]}"),
        precio_vigente=Decimal("120000"),
        stock=30,
        sku=f"SKU-{uuid.uuid4().hex[:12].upper()}",
        estado_publicacion_id="publicado",
    )
    _registrar_venta(usuario_cliente, oferta_pc, 3, precio_unitario=100000)
    _registrar_venta(usuario_cliente, oferta_consola, 2, precio_unitario=120000)

    seleccion = seleccionar_merchandising(
        limite_destacados=1, limite_ofertas=0, rotacion=15
    )

    metrica = seleccion.destacados[0].metricas
    assert metrica.videojuego.pk == videojuego.pk
    assert metrica.unidades_vendidas == 5
    assert metrica.ingresos == Decimal("540000.00")
    assert metrica.stock_total == 50
    assert len(metrica.ofertas) == 2


def test_pesos_configurables_cambian_el_ranking(usuario_cliente, settings):
    vj_unidades, oferta_unidades = _crear_titulo("Muchas unidades", precio=10000, stock=100)
    vj_ingresos, oferta_ingresos = _crear_titulo("Altos ingresos", precio=100000, stock=20)

    _registrar_venta(usuario_cliente, oferta_unidades, 100)
    _registrar_venta(usuario_cliente, oferta_ingresos, 20)

    settings.MERCHANDISING_FACTOR_POOL = 1
    settings.MERCHANDISING_PESOS = {
        "unidades": 1.0,
        "ingresos": 0.0,
        "disponibilidad": 0.0,
        "rendimiento": 0.0,
    }
    por_unidades = seleccionar_merchandising(
        limite_destacados=1, limite_ofertas=1, rotacion=4
    )
    assert _ids(por_unidades.destacados) == [vj_unidades.pk]

    settings.MERCHANDISING_PESOS = {
        "unidades": 0.0,
        "ingresos": 1.0,
        "disponibilidad": 0.0,
        "rendimiento": 0.0,
    }
    por_ingresos = seleccionar_merchandising(
        limite_destacados=1, limite_ofertas=1, rotacion=5
    )
    assert _ids(por_ingresos.destacados) == [vj_ingresos.pk]


# ── Promociones ──────────────────────────────────────────────────────────────

def test_promociones_respetan_descuento_maximo_y_precio_minimo(
    usuario_cliente, settings
):
    settings.MERCHANDISING_DESCUENTO_BASE = 10.0
    settings.MERCHANDISING_DESCUENTO_MAXIMO = 25.0
    settings.MERCHANDISING_PRECIO_MINIMO = 70000.0
    settings.MERCHANDISING_PRECIO_MINIMO_PORCENTAJE = 0.0

    _vj_top, oferta_top = _crear_titulo("Top", precio=100000, stock=10)
    vj_bajo, oferta_baja = _crear_titulo("Bajo", precio=100000, stock=50)
    _registrar_venta(usuario_cliente, oferta_top, 10)

    seleccion = seleccionar_merchandising(
        limite_destacados=1, limite_ofertas=1, rotacion=6
    )

    assert _ids(seleccion.ofertas) == [vj_bajo.pk]
    promocion = seleccion.ofertas[0].promocion
    assert promocion is not None
    assert promocion.descuento_porcentaje <= Decimal("25.00")
    assert promocion.precio_promocional >= Decimal("70000.00")
    assert promocion.precio_base == Decimal("100000.00")

    oferta_baja.refresh_from_db()
    assert oferta_baja.precio_vigente == Decimal("100000.00")


def test_precio_minimo_limita_el_descuento(usuario_cliente, settings):
    settings.MERCHANDISING_DESCUENTO_BASE = 10.0
    settings.MERCHANDISING_DESCUENTO_MAXIMO = 80.0
    settings.MERCHANDISING_PRECIO_MINIMO = 45000.0
    settings.MERCHANDISING_PRECIO_MINIMO_PORCENTAJE = 0.0

    _vj_top, oferta_top = _crear_titulo("Top", precio=100000, stock=10)
    vj_bajo, oferta_baja = _crear_titulo("Bajo", precio=50000, stock=50)
    _registrar_venta(usuario_cliente, oferta_top, 10)

    seleccion = seleccionar_merchandising(
        limite_destacados=1, limite_ofertas=1, rotacion=7
    )

    assert _ids(seleccion.ofertas) == [vj_bajo.pk]
    promocion = seleccion.ofertas[0].promocion
    assert promocion is not None
    assert promocion.descuento_porcentaje <= Decimal("10.00")
    assert promocion.precio_promocional >= Decimal("45000.00")
    oferta_baja.refresh_from_db()
    assert oferta_baja.precio_vigente == Decimal("50000.00")


def test_promocion_no_es_acumulativa(usuario_cliente, settings):
    settings.MERCHANDISING_DESCUENTO_BASE = 10.0
    settings.MERCHANDISING_DESCUENTO_MAXIMO = 40.0

    _vj_top, oferta_top = _crear_titulo("Top", precio=100000, stock=10)
    _vj_bajo, oferta_baja = _crear_titulo("Bajo", precio=100000, stock=50)
    _registrar_venta(usuario_cliente, oferta_top, 10)

    primera = seleccionar_merchandising(
        limite_destacados=1, limite_ofertas=1, rotacion=8
    )
    segunda = seleccionar_merchandising(
        limite_destacados=1, limite_ofertas=1, rotacion=9
    )

    assert primera.ofertas[0].promocion is not None
    assert segunda.ofertas[0].promocion is not None
    assert (
        primera.ofertas[0].promocion.precio_promocional
        == segunda.ofertas[0].promocion.precio_promocional
    )
    assert primera.ofertas[0].promocion.precio_base == Decimal("100000.00")
    assert segunda.ofertas[0].promocion.precio_base == Decimal("100000.00")
    oferta_baja.refresh_from_db()
    assert oferta_baja.precio_vigente == Decimal("100000.00")


# ── Rotación y bitácora ──────────────────────────────────────────────────────

def test_rotacion_varia_sin_duplicar_entre_secciones(usuario_cliente, settings):
    settings.MERCHANDISING_FACTOR_POOL = 2
    titulos = []
    for posicion in range(12):
        videojuego, oferta = _crear_titulo(
            f"Juego {posicion:02d}", precio=100000, stock=100
        )
        if posicion:
            _registrar_venta(usuario_cliente, oferta, posicion)
        titulos.append(videojuego)

    selecciones = [
        seleccionar_merchandising(
            limite_destacados=3, limite_ofertas=3, rotacion=semilla
        )
        for semilla in range(10)
    ]

    firmas = {tuple(_ids(seleccion.destacados)) for seleccion in selecciones}
    assert len(firmas) > 1

    for seleccion in selecciones:
        ids_destacados = _ids(seleccion.destacados)
        ids_ofertas = _ids(seleccion.ofertas)
        assert len(ids_destacados) == len(set(ids_destacados)) == 3
        assert len(ids_ofertas) == len(set(ids_ofertas)) == 3
        assert set(ids_destacados).isdisjoint(ids_ofertas)
        # El pool acotado mantiene la relevancia: destacados son los que más
        # vendieron y ofertas los de menor movimiento relativo.
        assert all(
            item.metricas.unidades_vendidas >= 6 for item in seleccion.destacados
        )
        assert all(
            item.metricas.unidades_vendidas <= 5 for item in seleccion.ofertas
        )


def test_registra_decisiones_comerciales(usuario_cliente):
    _vj_top, oferta_top = _crear_titulo("Top", precio=100000, stock=10)
    vj_bajo, oferta_baja = _crear_titulo("Bajo", precio=100000, stock=50)
    _registrar_venta(usuario_cliente, oferta_top, 10)

    seleccion = seleccionar_merchandising(
        limite_destacados=1, limite_ofertas=1, rotacion=10
    )

    decisiones = list(DecisionMerchandising.objects.order_by("tipo", "pk"))
    assert len(decisiones) == len(seleccion.destacados) + len(seleccion.ofertas)
    assert {decision.tipo for decision in decisiones} == {"destacado", "oferta"}

    decision_oferta = next(
        decision for decision in decisiones if decision.tipo == "oferta"
    )
    assert decision_oferta.videojuego_id == vj_bajo.pk
    assert decision_oferta.oferta_id == oferta_baja.pk
    assert decision_oferta.precio_base == Decimal("100000.00")
    assert decision_oferta.precio_promocional is not None
    assert decision_oferta.precio_promocional <= decision_oferta.precio_base


# ── API ──────────────────────────────────────────────────────────────────────

def test_endpoint_merchandising_es_publico_y_devuelve_secciones(usuario_cliente):
    vj_top, oferta_top = _crear_titulo("Top", precio=100000, stock=10)
    vj_bajo, oferta_baja = _crear_titulo("Bajo", precio=100000, stock=50)
    _registrar_venta(usuario_cliente, oferta_top, 10)

    response = APIClient().get(
        "/api/v1/catalogo/merchandising/"
        "?rotacion=11&limite_destacados=1&limite_ofertas=1"
    )

    assert response.status_code == 200
    data = response.json()["data"]
    assert data["periodo"]["dias"] == 30
    assert data["destacados"][0]["videojuego"]["id"] == vj_top.pk
    assert data["ofertas"][0]["videojuego"]["id"] == vj_bajo.pk
    assert data["destacados"][0]["tipo"] == "destacado"
    assert data["ofertas"][0]["tipo"] == "oferta"

    ids_destacados = {item["videojuego"]["id"] for item in data["destacados"]}
    ids_ofertas = {item["videojuego"]["id"] for item in data["ofertas"]}
    assert ids_destacados.isdisjoint(ids_ofertas)

    promocion = data["ofertas"][0]["promocion"]
    assert promocion is not None
    assert Decimal(promocion["precio_promocional"]) >= Decimal(
        data["ofertas"][0]["oferta"]["precio_base"]
    ) * Decimal("0.5")

    oferta_baja.refresh_from_db()
    assert oferta_baja.precio_vigente == Decimal("100000.00")


def test_endpoint_merchandising_excluye_agotados(usuario_cliente):
    _vj_ok, _oferta_ok = _crear_titulo("Disponible", stock=5)
    vj_agotado, _oferta_agotada = _crear_titulo("Agotado", stock=0)

    response = APIClient().get(
        "/api/v1/catalogo/merchandising/?rotacion=12&limite_destacados=10&limite_ofertas=10"
    )

    assert response.status_code == 200
    data = response.json()["data"]
    ids = {
        item["videojuego"]["id"]
        for item in data["destacados"] + data["ofertas"]
    }
    assert vj_agotado.pk not in ids


def test_endpoint_merchandising_valida_parametros():
    client = APIClient()

    assert (
        client.get(
            "/api/v1/catalogo/merchandising/?limite_destacados=999"
        ).status_code
        == 400
    )
    assert (
        client.get(
            "/api/v1/catalogo/merchandising/?periodo_dias=0"
        ).status_code
        == 400
    )
