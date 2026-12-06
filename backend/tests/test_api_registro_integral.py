"""Registro integral atómico de videojuego + ofertas (AZ-S3-BE-10/FE-12)."""
from unittest.mock import patch

import pytest
from django.db import IntegrityError
from rest_framework.test import APIClient

from catalogo.models import EstadoPublicacion, Videojuego

pytestmark = pytest.mark.django_db

URL = "/api/v1/catalogo/videojuegos/registro-integral/"


def _client():
    return APIClient()


def _payload(categoria, genero, plataforma, plataforma_alternativa, **extra):
    datos = {
        "titulo": "Juego Integral",
        "desarrollador": "Estudio Arkane",
        "descripcion": "Alta atómica de ficha y ofertas.",
        "imagen_url": "https://cdn.example.com/portada.jpg",
        "fecha_lanzamiento": "2024-05-01",
        "categorias": [categoria.pk],
        "generos": [genero.pk],
        "activo": True,
        "ofertas": [
            {
                "plataforma": plataforma.pk,
                "sku": "int-001",
                "precio_vigente": "120000.00",
                "stock": 5,
                "estado_publicacion": "borrador",
            },
            {
                "plataforma": plataforma_alternativa.pk,
                "sku": "int-002",
                "precio_vigente": "150000.00",
                "stock": 0,
            },
        ],
    }
    datos.update(extra)
    return datos


def test_admin_registra_videojuego_y_ofertas_en_una_operacion(
    usuario_admin, categoria, genero, plataforma, plataforma_alternativa
):
    client = _client()
    client.force_authenticate(usuario_admin)

    response = client.post(
        URL,
        _payload(categoria, genero, plataforma, plataforma_alternativa),
        format="json",
    )

    assert response.status_code == 201
    data = response.json()["data"]
    assert data["titulo"] == "Juego Integral"
    assert data["desarrollador"] == "Estudio Arkane"
    assert len(data["ofertas"]) == 2

    juego = Videojuego.objects.get(pk=data["id"])
    assert juego.categorias.filter(pk=categoria.pk).exists()
    assert juego.generos.filter(pk=genero.pk).exists()
    ofertas = {oferta.sku: oferta for oferta in juego.ofertas.all()}
    assert set(ofertas) == {"INT-001", "INT-002"}
    assert ofertas["INT-001"].estado_publicacion_id == "borrador"
    # Sin estado explícito se publica por defecto.
    assert ofertas["INT-002"].estado_publicacion_id == "publicado"
    assert ofertas["INT-002"].stock == 0


def test_registro_sin_ofertas_es_valido(
    usuario_admin, categoria, genero
):
    client = _client()
    client.force_authenticate(usuario_admin)

    payload = {
        "titulo": "Juego Solo Ficha",
        "categorias": [categoria.pk],
        "generos": [genero.pk],
    }
    response = client.post(URL, payload, format="json")

    assert response.status_code == 201
    juego = Videojuego.objects.get(pk=response.json()["data"]["id"])
    assert juego.ofertas.count() == 0


def test_plataforma_repetida_devuelve_400_y_no_crea_nada(
    usuario_admin, categoria, genero, plataforma
):
    client = _client()
    client.force_authenticate(usuario_admin)

    payload = {
        "titulo": "Juego Duplicado",
        "categorias": [categoria.pk],
        "generos": [genero.pk],
        "ofertas": [
            {
                "plataforma": plataforma.pk,
                "sku": "dup-001",
                "precio_vigente": "10000.00",
                "stock": 1,
            },
            {
                "plataforma": plataforma.pk,
                "sku": "dup-002",
                "precio_vigente": "20000.00",
                "stock": 2,
            },
        ],
    }

    response = client.post(URL, payload, format="json")

    assert response.status_code == 400
    assert "ofertas" in response.json()["error"]["details"]
    assert not Videojuego.objects.filter(titulo="Juego Duplicado").exists()


def test_sku_existente_devuelve_400_sin_registro_parcial(
    usuario_admin, videojuego, categoria, genero, plataforma, oferta
):
    client = _client()
    client.force_authenticate(usuario_admin)

    payload = {
        "titulo": "Juego SKU Existente",
        "categorias": [categoria.pk],
        "generos": [genero.pk],
        "ofertas": [
            {
                "plataforma": plataforma.pk,
                "sku": oferta.sku.lower(),
                "precio_vigente": "10000.00",
                "stock": 1,
            }
        ],
    }

    response = client.post(URL, payload, format="json")

    assert response.status_code == 400
    assert not Videojuego.objects.filter(titulo="Juego SKU Existente").exists()


def test_fallo_de_oferta_revierte_la_ficha(
    usuario_admin, categoria, genero, plataforma
):
    client = _client()
    client.force_authenticate(usuario_admin)
    payload = {
        "titulo": "Juego Atómico",
        "categorias": [categoria.pk],
        "generos": [genero.pk],
        "ofertas": [
            {
                "plataforma": plataforma.pk,
                "sku": "rollback-001",
                "precio_vigente": "10000.00",
                "stock": 1,
            }
        ],
    }

    with patch(
        "api.serializers.OfertaVideojuego.objects.create",
        side_effect=IntegrityError("fallo simulado"),
    ):
        response = client.post(URL, payload, format="json")

    assert response.status_code == 409
    assert not Videojuego.objects.filter(titulo="Juego Atómico").exists()


def test_solo_administradores_pueden_registrar(
    usuario_cliente, usuario_gestor_inventario, categoria, genero
):
    payload = {
        "titulo": "Juego Restringido",
        "categorias": [categoria.pk],
        "generos": [genero.pk],
    }
    cliente = _client()
    cliente.force_authenticate(usuario_cliente)
    gestor = _client()
    gestor.force_authenticate(usuario_gestor_inventario)
    anonimo = _client()

    assert cliente.post(URL, payload, format="json").status_code == 403
    assert gestor.post(URL, payload, format="json").status_code == 403
    assert anonimo.post(URL, payload, format="json").status_code == 401
    assert not Videojuego.objects.filter(titulo="Juego Restringido").exists()


def test_campos_obligatorios_y_formato(
    usuario_admin, plataforma
):
    client = _client()
    client.force_authenticate(usuario_admin)

    response = client.post(
        URL,
        {
            "titulo": "",
            "imagen_url": "no-es-una-url",
            "ofertas": [
                {
                    "plataforma": plataforma.pk,
                    "sku": "neg-001",
                    "precio_vigente": "-1.00",
                    "stock": -3,
                    "estado_publicacion": "inexistente",
                }
            ],
        },
        format="json",
    )

    assert response.status_code == 400
    detalles = response.json()["error"]["details"]
    assert "titulo" in detalles
    assert "categoria" in detalles
    assert "genero" in detalles
    assert "imagen_url" in detalles
    assert "ofertas" in detalles


def test_catalogo_de_estados_es_publico_y_no_se_codifica():
    response = _client().get("/api/v1/catalogo/estados-publicacion/")

    assert response.status_code == 200
    codigos = {item["codigo"] for item in response.json()["data"]}
    assert codigos == set(
        EstadoPublicacion.objects.values_list("codigo", flat=True)
    )
    assert {"borrador", "publicado", "retirado"} <= codigos
