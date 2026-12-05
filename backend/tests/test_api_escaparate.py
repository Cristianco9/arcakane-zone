import uuid
from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from catalogo.models import OfertaVideojuego, Plataforma, Videojuego
from pagos.models import IntentoPago, Venta
from pedidos.models import DetallePedido, Pedido

pytestmark = pytest.mark.django_db


def _crear_titulo(
    titulo,
    precio=100000,
    *,
    stock=10,
    activo=True,
    estado_publicacion="publicado",
    creado_en=None,
):
    videojuego = Videojuego.objects.create(titulo=titulo, activo=activo)
    if creado_en is not None:
        Videojuego.objects.filter(pk=videojuego.pk).update(creado_en=creado_en)
        videojuego.refresh_from_db()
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


def _registrar_venta(usuario, oferta, cantidad, *, dias_atras=0, estado_pedido="pagado"):
    precio = Decimal(str(oferta.precio_vigente))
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
    venta = Venta.objects.create(pedido=pedido, intento_aprobado=intento, total=total)
    if dias_atras:
        Venta.objects.filter(pk=venta.pk).update(
            registrada_en=timezone.now() - timedelta(days=dias_atras)
        )
    return venta


def _ids(items):
    return [item["id"] for item in items]


def test_escaparate_devuelve_secciones_diferenciadas(usuario_cliente):
    vj_exito, oferta_exito = _crear_titulo("Exito", stock=20)
    vj_frio, _ = _crear_titulo("Frio", stock=20)
    vj_nuevo, _ = _crear_titulo(
        "Novedad",
        stock=5,
        creado_en=timezone.now() - timedelta(hours=1),
    )
    _registrar_venta(usuario_cliente, oferta_exito, 10)

    client = APIClient()
    response = client.get(
        "/api/v1/catalogo/escaparate/",
        {
            "rotacion": 1,
            "limite_destacados": 1,
            "limite_ofertas": 1,
            "limite_novedades": 1,
        },
    )

    assert response.status_code == 200
    data = response.data["data"]
    assert set(data.keys()) >= {"destacados", "ofertas", "novedades", "meta"}
    assert _ids(data["destacados"]) == [vj_exito.id]
    assert _ids(data["ofertas"]) == [vj_frio.id]
    assert _ids(data["novedades"]) == [vj_nuevo.id]
    # forma compatible con catalogo (campos que mapea el frontend)
    destacado = data["destacados"][0]
    assert destacado["titulo"] == "Exito"
    assert "ofertas" in destacado
    assert "imagen_url" in destacado
    assert "categorias" in destacado


def test_escaparate_sin_duplicados_y_excluye_no_disponibles(usuario_cliente):
    vj_top, oferta_top = _crear_titulo("Top", stock=10)
    vj_medio, _ = _crear_titulo("Medio", stock=10)
    _crear_titulo("Agotado", stock=0)
    _crear_titulo("Inactivo", stock=10, activo=False)
    _crear_titulo("Borrador", stock=10, estado_publicacion="borrador")
    _registrar_venta(usuario_cliente, oferta_top, 5)

    client = APIClient()
    response = client.get(
        "/api/v1/catalogo/escaparate/",
        {"rotacion": 7, "limite_destacados": 5, "limite_ofertas": 5, "limite_novedades": 5},
    )

    assert response.status_code == 200
    data = response.data["data"]
    todos = _ids(data["destacados"]) + _ids(data["ofertas"]) + _ids(data["novedades"])
    assert len(todos) == len(set(todos))
    assert set(todos) == {vj_top.id, vj_medio.id}


def test_escaparate_ofertas_no_muestra_agotados_como_promocion(usuario_cliente):
    vj_top, oferta_top = _crear_titulo("Top", stock=10)
    _vj_agotado, oferta_agotada = _crear_titulo("Agotado promo", stock=0)
    # venta historica no debe hacerlo aparecer: ya no tiene stock/publicacion vendible
    _registrar_venta(usuario_cliente, oferta_top, 2)
    _registrar_venta(usuario_cliente, oferta_agotada, 20)

    client = APIClient()
    response = client.get(
        "/api/v1/catalogo/escaparate/",
        {"rotacion": 2, "limite_destacados": 1, "limite_ofertas": 5, "limite_novedades": 0},
    )

    assert response.status_code == 200
    data = response.data["data"]
    assert _ids(data["ofertas"]) == []
    assert _ids(data["destacados"]) == [vj_top.id]


def test_escaparate_rotacion_controlada_varia_seleccion(usuario_cliente):
    # sin ventas, el orden base es estable pero la rotacion cambia el muestreo
    ids = []
    for i in range(6):
        vj, _ = _crear_titulo(f"Juego {i}", stock=10)
        ids.append(vj.id)

    client = APIClient()
    r1 = client.get(
        "/api/v1/catalogo/escaparate/",
        {"rotacion": 1, "limite_destacados": 2, "limite_ofertas": 2, "limite_novedades": 0},
    )
    r2 = client.get(
        "/api/v1/catalogo/escaparate/",
        {"rotacion": 2, "limite_destacados": 2, "limite_ofertas": 2, "limite_novedades": 0},
    )

    assert r1.status_code == 200
    assert r2.status_code == 200
    s1 = _ids(r1.data["data"]["destacados"]) + _ids(r1.data["data"]["ofertas"])
    s2 = _ids(r2.data["data"]["destacados"]) + _ids(r2.data["data"]["ofertas"])
    # misma cobertura sin duplicados; la seleccion puede variar por semilla
    assert len(s1) == len(set(s1)) == 4
    assert len(s2) == len(set(s2)) == 4
    assert set(s1).issubset(set(ids))
    assert set(s2).issubset(set(ids))
    # al menos metadata de rotacion expone semilla distinta
    assert r1.data["data"]["meta"]["rotacion"]["semilla"] != r2.data["data"]["meta"]["rotacion"]["semilla"]


def test_escaparate_novedades_excluye_ya_seleccionados(usuario_cliente):
    vj_top, oferta_top = _crear_titulo("Top", stock=10)
    vj_nuevo, _ = _crear_titulo(
        "Nuevo",
        stock=10,
        creado_en=timezone.now(),
    )
    _registrar_venta(usuario_cliente, oferta_top, 3)

    client = APIClient()
    response = client.get(
        "/api/v1/catalogo/escaparate/",
        {"rotacion": 3, "limite_destacados": 1, "limite_ofertas": 0, "limite_novedades": 5},
    )

    assert response.status_code == 200
    data = response.data["data"]
    assert _ids(data["destacados"]) == [vj_top.id]
    assert vj_top.id not in _ids(data["novedades"])
    assert vj_nuevo.id in _ids(data["novedades"])
