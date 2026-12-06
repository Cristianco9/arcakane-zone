from datetime import timedelta
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from api.models import AuditoriaAdministrativa
from catalogo.models import OfertaVideojuego, Videojuego
from cuentas.models import Usuario
from pagos.models import IntentoPago, Venta
from pedidos.models import Pedido


RUTA = "/api/v1/reportes/dashboard/"


def _auth(usuario):
    cliente = APIClient()
    cliente.force_authenticate(usuario)
    return cliente


@pytest.mark.django_db
def test_dashboard_vacio_mantiene_agregados_y_muestra_periodo(usuario_admin):
    respuesta = _auth(usuario_admin).get(RUTA)

    assert respuesta.status_code == 200
    datos = respuesta.data["data"]
    assert datos["resumen"]["total_ventas"] == "0.00"
    assert datos["usuarios"] == {
        "total": 1,
        "activos": 1,
        "inactivos": 0,
        "nuevos_periodo": 1,
    }
    assert datos["catalogo"]["videojuegos_activos"] == 0
    assert datos["catalogo"]["ofertas_publicadas"] == 0
    assert datos["actividad_reciente"] == []
    assert datos["resumen"]["desde"] == timezone.localdate() - timedelta(days=29)
    assert datos["resumen"]["hasta"] == timezone.localdate()
    assert datos["resumen"]["zona_horaria"] == "America/Bogota"


@pytest.mark.django_db
def test_dashboard_distingue_cuentas_videojuegos_ofertas_y_ventas(
    usuario_admin, usuario_cliente, pedido_con_item, oferta, oferta_agotada,
    intento_aprobado, plataforma,
):
    oferta.stock = 2
    oferta.save(update_fields=["stock"])
    juego_inactivo = Videojuego.objects.create(titulo="Juego inactivo", activo=False)
    OfertaVideojuego.objects.create(
        videojuego=juego_inactivo,
        plataforma=plataforma,
        precio_vigente=Decimal("50.00"),
        sku="INACTIVO-OFERTA-01",
        stock=8,
        estado_publicacion_id="publicado",
    )

    # Las filas de venta no se cuentan mientras el pedido siga pendiente o cancelado.
    Venta.objects.create(
        pedido=pedido_con_item,
        intento_aprobado=intento_aprobado,
        total=Decimal("999.00"),
    )
    pedido_pagado = Pedido.objects.create(
        cliente=usuario_cliente, estado_id="pagado"
    )
    intento_pagado = IntentoPago.objects.create(
        pedido=pedido_pagado,
        importe=Decimal("125.50"),
        estado_id="aprobado",
        referencia="DASH-PAGADO-01",
    )
    Venta.objects.create(
        pedido=pedido_pagado,
        intento_aprobado=intento_pagado,
        total=Decimal("125.50"),
    )
    pedido_cancelado = Pedido.objects.create(
        cliente=usuario_cliente, estado_id="cancelado"
    )
    intento_cancelado = IntentoPago.objects.create(
        pedido=pedido_cancelado,
        importe=Decimal("700.00"),
        estado_id="aprobado",
        referencia="DASH-CANCELADO-01",
    )
    Venta.objects.create(
        pedido=pedido_cancelado,
        intento_aprobado=intento_cancelado,
        total=Decimal("700.00"),
    )
    # La cuenta inactiva queda fuera del periodo actual.
    inactiva = Usuario.objects.create_user(
        username="inactiva_dashboard",
        email="inactiva-dashboard@example.com",
        password="pass1234!",
        is_active=False,
    )
    Usuario.objects.filter(pk=inactiva.pk).update(
        date_joined=timezone.now() - timedelta(days=60)
    )

    datos = _auth(usuario_admin).get(RUTA).data["data"]

    assert datos["usuarios"] == {
        "total": 3,
        "activos": 2,
        "inactivos": 1,
        "nuevos_periodo": 2,
    }
    assert datos["catalogo"]["videojuegos_activos"] == 1
    assert datos["catalogo"]["ofertas_publicadas"] == 3
    assert datos["catalogo"]["ofertas_disponibles"] == 1
    assert datos["catalogo"]["ofertas_agotadas"] == 1
    assert datos["catalogo"]["ofertas_bajo_stock"] == 1
    assert datos["resumen"]["total_ventas"] == "125.50"
    assert datos["resumen"]["num_ventas_confirmadas"] == 1
    assert datos["resumen"]["total_ventas_periodo"] == "125.50"
    assert datos["resumen"]["conteo_pendiente"] == 1
    assert datos["resumen"]["conteo_pagado"] == 1
    assert datos["resumen"]["conteo_cancelado"] == 1


@pytest.mark.django_db
def test_dashboard_valida_rangos_y_filtra_metricas_temporales(usuario_admin):
    cliente = _auth(usuario_admin)
    assert cliente.get(RUTA, {"desde": "ayer"}).status_code == 400
    assert cliente.get(
        RUTA, {"desde": "2026-06-01", "hasta": "2026-05-31"}
    ).status_code == 400
    assert cliente.get(
        RUTA, {"desde": "2024-01-01", "hasta": "2026-01-01"}
    ).status_code == 400
    futuro = (timezone.localdate() + timedelta(days=1)).isoformat()
    assert cliente.get(RUTA, {"hasta": futuro}).status_code == 400

    # La fecha final es inclusiva y la zona del proyecto es America/Bogota.
    hoy = timezone.localdate().isoformat()
    datos = cliente.get(RUTA, {"desde": hoy, "hasta": hoy}).data["data"]
    assert datos["resumen"]["desde"].isoformat() == hoy
    assert datos["resumen"]["hasta"].isoformat() == hoy
    assert datos["usuarios"]["nuevos_periodo"] == 1


@pytest.mark.django_db
def test_actividad_reciente_esta_limitada_y_no_expone_metadatos(usuario_admin):
    AuditoriaAdministrativa.objects.bulk_create(
        [
            AuditoriaAdministrativa(
                actor=usuario_admin,
                accion="catalogo.videojuego.actualizado",
                tipo_recurso="catalogo.videojuego",
                recurso_id=str(indice),
                metadatos={"detalle": "no se expone en el dashboard"},
            )
            for indice in range(25)
        ]
    )
    cliente = _auth(usuario_admin)
    respuesta = cliente.get(RUTA, {"limite_actividad": 4})

    assert respuesta.status_code == 200
    eventos = respuesta.data["data"]["actividad_reciente"]
    assert len(eventos) == 4
    assert all(evento["actor_id"] == usuario_admin.pk for evento in eventos)
    assert all("metadatos" not in evento and "actor_username" not in evento for evento in eventos)
    assert cliente.get(RUTA, {"limite_actividad": 21}).status_code == 400
    assert cliente.get(RUTA, {"limite_actividad": 0}).data["data"]["actividad_reciente"] == []


@pytest.mark.django_db
def test_consultas_dashboard_no_crecen_con_la_cantidad_de_ofertas(
    usuario_admin, plataforma, oferta, oferta_agotada
):
    cliente = _auth(usuario_admin)
    # Mantener ambos listados no vacíos en las dos mediciones: prefetch ejecuta
    # una consulta por relación, independiente del número de filas.
    oferta.stock = 1
    oferta.save(update_fields=["stock"])

    with CaptureQueriesContext(connection) as consultas_pocas:
        assert cliente.get(RUTA).status_code == 200

    for indice in range(12):
        juego = Videojuego.objects.create(titulo=f"Juego N+1 {indice}")
        OfertaVideojuego.objects.create(
            videojuego=juego,
            plataforma=plataforma,
            precio_vigente=Decimal("10.00"),
            sku=f"DASH-N1-{indice:02d}",
            stock=0,
            estado_publicacion_id="publicado",
        )

    with CaptureQueriesContext(connection) as consultas_muchas:
        assert cliente.get(RUTA).status_code == 200

    assert len(consultas_muchas) == len(consultas_pocas)
