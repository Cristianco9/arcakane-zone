from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from catalogo.models import Categoria, Plataforma, OfertaVideojuego, Videojuego, VideojuegoCategoria
from pagos.models import IntentoPago, Venta
from pedidos.models import DetallePedido, Pedido

pytestmark = pytest.mark.django_db


def _auth(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


def _crear_venta(pedido, total=None):
    intento = IntentoPago.objects.create(
        pedido=pedido,
        importe=total or pedido.total,
        estado_id="aprobado",
        referencia=f"REF-{pedido.pk}-{IntentoPago.objects.count()+1}",
    )
    return Venta.objects.create(
        pedido=pedido,
        intento_aprobado=intento,
        total=total or pedido.total,
    )


def _pedido_con_detalle(usuario, oferta, cantidad, precio, estado="pagado"):
    pedido = Pedido.objects.create(cliente=usuario, estado_id=estado)
    DetallePedido.objects.create(
        pedido=pedido,
        oferta=oferta,
        cantidad=cantidad,
        precio_unitario=Decimal(precio),
    )
    return pedido


def test_reporte_comercial_requiere_admin(usuario_cliente):
    resp = _auth(usuario_cliente).get("/api/v1/reportes/comercial/")
    assert resp.status_code == 403


def test_reporte_comercial_ranking_y_resumen(usuario_admin, usuario_cliente, oferta, videojuego, plataforma):
    # oferta/videojuego ya existen (fixtures): crear ventas
    pedido1 = _pedido_con_detalle(usuario_cliente, oferta, 2, "80000.00", estado="pagado")
    _crear_venta(pedido1)

    # segundo juego con menos ventas
    cat = videojuego.categorias.first()
    v2 = Videojuego.objects.create(titulo="Otro Juego", desarrollador="Dev", activo=True)
    if cat:
        VideojuegoCategoria.objects.create(videojuego=v2, categoria=cat)
    oferta2 = OfertaVideojuego.objects.create(
        videojuego=v2,
        plataforma=plataforma,
        precio_vigente="50000.00",
        sku="SKU-OTRO-1",
        stock=10,
        estado_publicacion_id="publicado",
    )
    pedido2 = _pedido_con_detalle(usuario_cliente, oferta2, 1, "50000.00", estado="pagado")
    _crear_venta(pedido2)

    # pedido cancelado con venta (no debe contar)
    pedido_cancelado = _pedido_con_detalle(usuario_cliente, oferta2, 5, "50000.00", estado="cancelado")
    _crear_venta(pedido_cancelado)

    resp = _auth(usuario_admin).get("/api/v1/reportes/comercial/")
    assert resp.status_code == 200
    data = resp.json()["data"]

    assert data["resumen"]["total_unidades"] == 3
    assert Decimal(data["resumen"]["total_ingresos"]) == Decimal("210000.00")

    mas = data["mas_vendidos"]
    assert mas[0]["videojuego_id"] == videojuego.pk
    assert mas[0]["unidades_vendidas"] == 2
    assert Decimal(mas[0]["ingresos_generados"]) == Decimal("160000.00")

    menos = data["menos_vendidos"]
    # el menos vendido entre los dos con ventas es v2 (1 unidad) o cualquier con 0; pero ambos tienen ventas
    ids = [x["videojuego_id"] for x in menos]
    assert v2.pk in ids


def test_reporte_comercial_excluye_cancelados_y_sin_venta(usuario_admin, usuario_cliente, oferta):
    # pendiente sin venta
    _pedido_con_detalle(usuario_cliente, oferta, 3, "80000.00", estado="pendiente")
    # cancelado con venta
    p = _pedido_con_detalle(usuario_cliente, oferta, 2, "80000.00", estado="cancelado")
    _crear_venta(p)

    resp = _auth(usuario_admin).get("/api/v1/reportes/comercial/")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["resumen"]["total_unidades"] == 0
    assert Decimal(data["resumen"]["total_ingresos"]) == Decimal("0.00")


def test_reporte_comercial_filtros_fecha_y_plataforma(usuario_admin, usuario_cliente, oferta, plataforma):
    from django.utils import timezone
    from datetime import timedelta

    p1 = _pedido_con_detalle(usuario_cliente, oferta, 1, "80000.00", estado="pagado")
    v1 = _crear_venta(p1)
    Venta.objects.filter(pk=v1.pk).update(registrada_en=timezone.now() - timedelta(days=10))

    p2 = _pedido_con_detalle(usuario_cliente, oferta, 2, "80000.00", estado="pagado")
    _crear_venta(p2)  # hoy

    hoy = timezone.localdate().isoformat()
    resp = _auth(usuario_admin).get(f"/api/v1/reportes/comercial/?desde={hoy}&hasta={hoy}&plataforma={plataforma.pk}")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert data["resumen"]["total_unidades"] == 2
    assert data["resumen"]["plataforma"] == plataforma.pk


def test_reporte_comercial_videojuego_sin_ventas_aparece(usuario_admin, videojuego):
    # videojuego existe por fixture pero sin ventas
    resp = _auth(usuario_admin).get("/api/v1/reportes/comercial/")
    assert resp.status_code == 200
    data = resp.json()["data"]
    # debe aparecer con 0
    encontrados = [x for x in data["mas_vendidos"] + data["menos_vendidos"] if x["videojuego_id"] == videojuego.pk]
    assert encontrados
    assert all(x["unidades_vendidas"] == 0 for x in encontrados)
