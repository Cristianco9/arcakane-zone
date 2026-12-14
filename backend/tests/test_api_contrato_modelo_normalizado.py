"""Contrato JSON aditivo tras la normalización del modelo (AZ-S2-BE-02)."""
import pytest
from django.test import override_settings
from rest_framework.test import APIClient

from catalogo.models import (
    Categoria,
    Genero,
    VideojuegoCategoria,
    VideojuegoGenero,
)
from pagos.models import Venta


pytestmark = pytest.mark.django_db


def _auth(usuario):
    client = APIClient()
    client.force_authenticate(usuario)
    return client


def test_pago_deshabilitado_no_altera_pedido_ni_crea_intentos(
    usuario_cliente, pedido_con_item
):
    client = _auth(usuario_cliente)

    with override_settings(PAGOS_SIMULADO_MODO="rechazar"):
        rechazado = client.post(
            "/api/v1/pagos/", {"pedido": pedido_con_item.pk}, format="json"
        )
    with override_settings(PAGOS_SIMULADO_MODO="aprobar"):
        aprobado = client.post(
            "/api/v1/pagos/", {"pedido": pedido_con_item.pk}, format="json"
        )

    assert rechazado.status_code == aprobado.status_code == 410
    assert rechazado.json()["error"]["code"] == "pago_no_disponible"
    assert aprobado.json()["error"]["code"] == "pago_no_disponible"

    pedido_con_item.refresh_from_db()
    assert pedido_con_item.estado_id == "pendiente"
    assert not pedido_con_item.intentos_pago.exists()
    assert not Venta.objects.filter(pedido=pedido_con_item).exists()


def test_reporte_videojuegos_no_duplica_por_categorias_multiples(
    usuario_admin, videojuego, oferta, categoria, genero
):
    VideojuegoCategoria.objects.create(
        videojuego=videojuego, categoria=Categoria.objects.create(nombre="Zona")
    )
    VideojuegoGenero.objects.create(
        videojuego=videojuego, genero=Genero.objects.create(nombre="Zelda")
    )

    response = _auth(usuario_admin).get(
        "/api/v1/reportes/videojuegos/", {"categoria": categoria.pk}
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["pagination"]["count"] == 1
    assert [o["id"] for o in payload["data"]["resultados"]] == [oferta.pk]


def test_perfil_expone_roles_aditivos_y_campo_historico(
    usuario_cliente, rol_cliente, rol_admin
):
    usuario_cliente.roles.add(rol_admin)

    data = _auth(usuario_cliente).get("/api/v1/auth/me/").json()["data"]

    assert data["rol"] == rol_admin.pk
    assert data["rol_nombre"] == "administrador"
    assert set(data["roles"]) == {rol_cliente.pk, rol_admin.pk}
