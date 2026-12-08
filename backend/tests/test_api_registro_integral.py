"""Registro integral atómico de videojuego + ofertas (AZ-S3-BE-10/FE-12)."""
import json
from io import BytesIO
from unittest.mock import patch

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError
from PIL import Image
from rest_framework.test import APIClient

from api.models import AuditoriaAdministrativa, ClaveRegistroIntegral
from catalogo.models import EstadoPublicacion, OfertaVideojuego, Videojuego
from inventario.models import MovimientoInventarioOfertaVideojuego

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
    assert ofertas["INT-001"].stock == 5
    assert ofertas["INT-002"].stock == 0
    movimiento = MovimientoInventarioOfertaVideojuego.objects.get(oferta=ofertas["INT-001"])
    assert movimiento.motivo.codigo == "CARGA_INICIAL"
    assert movimiento.tipo_movimiento.codigo == "ENTRADA"
    assert (movimiento.saldo_anterior, movimiento.saldo_posterior) == (0, 5)
    assert movimiento.usuario_responsable == usuario_admin
    assert not MovimientoInventarioOfertaVideojuego.objects.filter(oferta=ofertas["INT-002"]).exists()
    assert AuditoriaAdministrativa.objects.filter(
        actor=usuario_admin,
        accion="catalogo.videojuego.creado",
        recurso_id=str(juego.pk),
        request_id=response["X-Request-ID"],
    ).exists()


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


def test_fallo_en_segunda_oferta_revierte_ficha_ofertas_stock_y_auditoria(
    usuario_admin, categoria, genero, plataforma, plataforma_alternativa
):
    client = _client()
    client.force_authenticate(usuario_admin)
    payload = _payload(categoria, genero, plataforma, plataforma_alternativa)
    crear_oferta = OfertaVideojuego.objects.create

    def crear_con_fallo(**datos):
        if datos["sku"] == "INT-002":
            assert MovimientoInventarioOfertaVideojuego.objects.filter(oferta__sku="INT-001").exists()
            raise IntegrityError("fallo simulado de la segunda oferta")
        return crear_oferta(**datos)

    with patch("api.serializers.OfertaVideojuego.objects.create", side_effect=crear_con_fallo):
        response = client.post(URL, payload, format="json", HTTP_IDEMPOTENCY_KEY="rollback")

    assert response.status_code == 409
    assert not Videojuego.objects.filter(titulo=payload["titulo"]).exists()
    assert not OfertaVideojuego.objects.filter(sku__in=["INT-001", "INT-002"]).exists()
    assert not MovimientoInventarioOfertaVideojuego.objects.filter(oferta__sku="INT-001").exists()
    assert not ClaveRegistroIntegral.objects.filter(actor=usuario_admin, clave="rollback").exists()
    assert not AuditoriaAdministrativa.objects.filter(
        request_id=response["X-Request-ID"], resultado=AuditoriaAdministrativa.Resultado.EXITO
    ).exists()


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
    assert {"precio_vigente", "stock", "estado_publicacion"} <= detalles["ofertas"]["0"].keys()


def test_catalogo_de_estados_es_publico_y_no_se_codifica():
    response = _client().get("/api/v1/catalogo/estados-publicacion/")

    assert response.status_code == 200
    codigos = {item["codigo"] for item in response.json()["data"]}
    assert codigos == set(
        EstadoPublicacion.objects.values_list("codigo", flat=True)
    )
    assert {"borrador", "publicado", "retirado"} <= codigos



@pytest.mark.parametrize("campo", ["ofertas", "categorias", "generos"])
def test_rechaza_listas_vacias(usuario_admin, categoria, genero, campo):
    client = _client()
    client.force_authenticate(usuario_admin)
    payload = {"titulo": "Juego", "categorias": [categoria.pk], "generos": [genero.pk], campo: []}

    respuesta = client.post(URL, payload, format="json")

    assert respuesta.status_code == 400
    assert campo in respuesta.json()["error"]["details"]
    assert not Videojuego.objects.filter(titulo="Juego").exists()


@pytest.mark.parametrize(
    ("relacion", "campo"),
    [("categoria", "categorias"), ("genero", "generos"), ("plataforma", "ofertas")],
)
@pytest.mark.parametrize("modo", ["inactiva", "inexistente", "nombre"])
def test_rechaza_relaciones_invalidas(
    usuario_admin, categoria, genero, plataforma, plataforma_alternativa, relacion, campo, modo
):
    client = _client()
    client.force_authenticate(usuario_admin)
    payload = _payload(categoria, genero, plataforma, plataforma_alternativa)
    objeto = {"categoria": categoria, "genero": genero, "plataforma": plataforma}[relacion]
    if modo == "inactiva":
        objeto.activo = False
        objeto.save(update_fields=["activo"])
        valor = objeto.pk
    elif modo == "inexistente":
        valor = 2147483647
    else:
        valor = objeto.nombre
    if campo == "ofertas":
        payload["ofertas"][0]["plataforma"] = valor
    else:
        payload[campo] = [valor]

    respuesta = client.post(URL, payload, format="json")

    assert respuesta.status_code == 400
    assert campo in respuesta.json()["error"]["details"]
    assert not Videojuego.objects.filter(titulo=payload["titulo"]).exists()


def test_rechaza_skus_repetidos_en_el_mismo_registro(
    usuario_admin, categoria, genero, plataforma, plataforma_alternativa
):
    client = _client()
    client.force_authenticate(usuario_admin)
    payload = _payload(categoria, genero, plataforma, plataforma_alternativa)
    payload["ofertas"][1]["sku"] = " INT-001 "

    respuesta = client.post(URL, payload, format="json")

    assert respuesta.status_code == 400
    assert "ofertas" in respuesta.json()["error"]["details"]
    assert not Videojuego.objects.filter(titulo=payload["titulo"]).exists()


@pytest.mark.parametrize("con_ofertas", [False, True])
def test_reenvio_no_duplica_registro(
    usuario_admin, categoria, genero, plataforma, plataforma_alternativa, con_ofertas
):
    client = _client()
    client.force_authenticate(usuario_admin)
    payload = _payload(categoria, genero, plataforma, plataforma_alternativa)
    if not con_ofertas:
        payload.pop("ofertas")
    encabezado = {"HTTP_IDEMPOTENCY_KEY": "alta-001"}

    primera = client.post(URL, payload, format="json", **encabezado)
    reenvio = client.post(URL, payload, format="json", **encabezado)
    conflicto = client.post(URL, {**payload, "titulo": "Otro"}, format="json", **encabezado)

    assert primera.status_code == 201
    assert reenvio.status_code == 200
    assert reenvio["Idempotent-Replayed"] == "true"
    assert reenvio.json() == primera.json()
    assert conflicto.status_code == 409
    assert Videojuego.objects.filter(titulo=payload["titulo"]).count() == 1
    assert MovimientoInventarioOfertaVideojuego.objects.filter(oferta__sku="INT-001").count() == int(con_ofertas)


def _imagen():
    contenido = BytesIO()
    Image.new("RGB", (2, 2)).save(contenido, format="PNG")
    return SimpleUploadedFile("portada.png", contenido.getvalue(), content_type="image/png")


@pytest.mark.parametrize("valida", [True, False])
def test_registro_multipart_con_portada(
    usuario_admin, categoria, genero, plataforma, plataforma_alternativa, settings, tmp_path, valida
):
    settings.MEDIA_ROOT = tmp_path
    client = _client()
    client.force_authenticate(usuario_admin)
    payload = _payload(categoria, genero, plataforma, plataforma_alternativa)
    for campo in ("categorias", "generos", "ofertas"):
        payload[campo] = json.dumps(payload[campo])
    payload.pop("imagen_url")
    payload["portada"] = _imagen() if valida else SimpleUploadedFile("invalida.png", b"texto plano")

    respuesta = client.post(URL, payload, format="multipart", HTTP_IDEMPOTENCY_KEY="con-portada")

    if not valida:
        assert respuesta.status_code == 400
        assert "portada" in respuesta.json()["error"]["details"]
        assert not Videojuego.objects.filter(titulo=payload["titulo"]).exists()
        assert not list(tmp_path.rglob("*.png"))
        return

    assert respuesta.status_code == 201
    datos = respuesta.json()["data"]
    juego = Videojuego.objects.get(pk=datos["id"])
    assert datos["portada"].endswith(juego.portada.name)
    assert (tmp_path / juego.portada.name).read_bytes() == _imagen().read()
    assert len(datos["ofertas"]) == 2

    reenvio = client.post(
        URL, {**payload, "portada": _imagen()}, format="multipart",
        HTTP_IDEMPOTENCY_KEY="con-portada",
    )
    assert reenvio.status_code == 200
    assert reenvio.json()["data"]["id"] == juego.pk
    assert len(list(tmp_path.rglob("*.png"))) == 1


def test_no_escribe_portada_si_falla_la_oferta(
    usuario_admin, categoria, genero, plataforma, plataforma_alternativa, settings, tmp_path
):
    settings.MEDIA_ROOT = tmp_path
    client = _client()
    client.force_authenticate(usuario_admin)
    payload = _payload(categoria, genero, plataforma, plataforma_alternativa)
    for campo in ("categorias", "generos", "ofertas"):
        payload[campo] = json.dumps(payload[campo])
    payload["portada"] = _imagen()

    with patch("api.serializers.OfertaVideojuego.objects.create", side_effect=IntegrityError):
        respuesta = client.post(URL, payload, format="multipart")

    assert respuesta.status_code == 409
    assert not Videojuego.objects.filter(titulo=payload["titulo"]).exists()
    assert not list(tmp_path.rglob("*.png"))
