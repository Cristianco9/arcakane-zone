from decimal import Decimal

import pytest
from django.core.management import call_command, CommandError
from rest_framework.test import APIClient

from cuentas.models import Usuario
from inventario.models import MovimientoInventarioOfertaVideojuego
from pagos.models import Venta
from pedidos.models import Pedido


@pytest.mark.django_db
def test_carga_demo_crea_compras_visibles_en_el_dashboard_y_es_idempotente(settings, usuario_admin, oferta):
    settings.DEBUG = True
    oferta.stock = 50
    oferta.save(update_fields=["stock"])

    call_command("seed_ventas_demo")
    call_command("seed_ventas_demo")

    clientes = Usuario.objects.filter(username__startswith="demo-az17-")
    assert clientes.count() == 10
    assert all(not cliente.has_usable_password() for cliente in clientes)
    assert clientes.filter(roles__codigo="cliente").count() == 10
    assert all(cliente.pedidos.filter(estado_id="confirmado").count() == 3 for cliente in clientes)
    assert Venta.objects.filter(pedido__cliente__in=clientes).count() == 30
    assert MovimientoInventarioOfertaVideojuego.objects.filter(detalle_pedido__pedido__cliente__in=clientes).count() == 30
    oferta.refresh_from_db()
    assert oferta.stock == 20

    api = APIClient()
    api.force_authenticate(usuario_admin)
    respuesta = api.get("/api/v1/reportes/dashboard/")
    assert respuesta.status_code == 200
    datos = respuesta.data["data"]
    assert datos["usuarios"]["total"] == 11
    assert datos["resumen"]["num_ventas_periodo"] == 30
    assert Decimal(datos["resumen"]["total_ventas_periodo"]) == 30 * oferta.precio_vigente


@pytest.mark.django_db
def test_carga_demo_revierte_la_operacion_si_no_hay_stock_suficiente(settings, oferta):
    settings.DEBUG = True
    oferta.stock = 2
    oferta.save(update_fields=["stock"])

    with pytest.raises(CommandError, match="stock suficiente"):
        call_command("seed_ventas_demo")

    assert not Usuario.objects.filter(username__startswith="demo-az17-").exists()
    assert not Pedido.objects.exists()
    oferta.refresh_from_db()
    assert oferta.stock == 2


@pytest.mark.django_db
def test_carga_demo_esta_deshabilitada_en_produccion(settings, oferta):
    settings.DEBUG = False
    call_command("seed_ventas_demo")
    assert not Usuario.objects.filter(username__startswith="demo-az17-").exists()
    assert not Venta.objects.exists()
