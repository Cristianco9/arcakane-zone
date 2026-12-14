"""Documentación OpenAPI y colección de contratos (AZ-S2-BE-15).

Comprueba que el YAML versionado es reproducible, que cubre todas las rutas de
la API (salvo las herramientas de documentación y el catch-all 404), que el
acceso a `/schema/` y `/docs/` respeta entorno/rol/variable y que el sobre
`{success, data, error}` descrito coincide con las respuestas reales.
"""
from pathlib import Path

import pytest
from django.test import override_settings
from django.urls import URLResolver, reverse
from drf_spectacular.drainage import GENERATOR_STATS
from drf_spectacular.generators import SchemaGenerator
from drf_spectacular.renderers import OpenApiYamlRenderer
from drf_spectacular.validation import validate_schema
from pagos.services import procesar_pago
from rest_framework.test import APIClient

from api import urls as api_urls

pytestmark = pytest.mark.django_db

BASE_DIR = Path(__file__).resolve().parents[1]
YAML_VERSIONADO = BASE_DIR.parent / "docs" / "api" / "openapi.yaml"

# Herramientas de documentación (no son recursos de negocio) y catch-all JSON.
RUTAS_EXCLUIDAS = {"api-schema", "api-docs", "api-not-found"}
METODOS = {"get", "post", "put", "patch", "delete"}


def _generar_esquema():
    GENERATOR_STATS.reset()
    esquema = SchemaGenerator().get_schema(request=None, public=True)
    return esquema


def _yaml(esquema):
    return OpenApiYamlRenderer().render(esquema, renderer_context={})


def _patrones(patterns):
    for patron in patterns:
        if isinstance(patron, URLResolver):
            yield from _patrones(patron.url_patterns)
        else:
            yield patron


def _rutas_del_urlconf():
    """Rutas de la API con los ids de ejemplo sustituidos por `{id}`."""
    rutas = set()
    for patron in _patrones(api_urls.urlpatterns):
        if not patron.name or patron.name in RUTAS_EXCLUIDAS:
            continue
        regex = getattr(patron.pattern, "regex", None)
        claves = set(getattr(patron.pattern, "converters", None) or {})
        if regex is not None:
            claves.update(regex.groupindex)
        kwargs = {clave: 999999 for clave in claves}
        ruta = reverse(patron.name, kwargs=kwargs)
        rutas.add(ruta.replace("/999999/", "/{id}/"))
    return rutas


def _cliente(usuario=None):
    client = APIClient()
    if usuario is not None:
        client.force_authenticate(usuario)
    return client


# ── Esquema generado y versionado ─────────────────────────────────────────────


def test_esquema_valido_sin_advertencias_ni_errores():
    esquema = _generar_esquema()
    GENERATOR_STATS.emit_summary()
    assert not GENERATOR_STATS, "drf-spectacular emitió errores o advertencias"
    validate_schema(esquema)
    assert esquema["openapi"].startswith("3.")
    assert esquema["info"]["version"] == "1.0.0"


def test_servidores_y_seguridad_son_deterministas():
    esquema = _generar_esquema()
    assert esquema["servers"] == [
        {"url": "http://localhost:8000", "description": "Desarrollo local"},
        {"url": "https://arkanezone.co", "description": "Producción"},
    ]
    seguridad = esquema["components"]["securitySchemes"]
    assert seguridad["TokenAuth"]["type"] == "http"
    assert seguridad["TokenAuth"]["scheme"] == "bearer"
    assert "cookieAuth" not in seguridad
    # El webhook no exige TokenAuth: se autentica por firma HMAC. drf-spectacular
    # omite la clave `security` cuando la lista de esquemas está vacía.
    assert esquema["paths"]["/api/v1/pagos/webhook/"]["post"].get("security", []) == []


def test_yaml_versionado_coincide_con_la_generacion():
    esquema = _generar_esquema()
    assert YAML_VERSIONADO.is_file(), (
        "Falta docs/api/openapi.yaml; regenerarlo con "
        "`python scripts/generar_openapi.py` desde backend/"
    )
    assert YAML_VERSIONADO.read_bytes() == _yaml(esquema), (
        "El YAML versionado está desactualizado; regenerarlo con "
        "`python scripts/generar_openapi.py` desde backend/"
    )


def test_todas_las_rutas_estan_documentadas():
    esquema = _generar_esquema()
    documentadas = set(esquema["paths"])
    assert _rutas_del_urlconf() <= documentadas
    # No debe aparecer ninguna ruta que no esté en el urlconf de la API.
    assert documentadas <= _rutas_del_urlconf()


def test_sobre_exitoso_y_error_en_las_operaciones():
    esquema = _generar_esquema()
    login = esquema["paths"]["/api/v1/auth/login/"]["post"]
    exitoso = login["responses"]["200"]["content"]["application/json"]["schema"]
    assert exitoso["properties"]["success"]["enum"] == [True]
    assert "data" in exitoso["properties"]
    for codigo in ("400", "401", "429"):
        error = login["responses"][codigo]["content"]["application/json"]["schema"]
        assert error == {"$ref": "#/components/schemas/Error"}

    error_componente = esquema["components"]["schemas"]["Error"]
    assert error_componente["properties"]["error"]["required"] == ["code", "message"]


def test_invoice_success_is_a_pdf_attachment_and_errors_are_json():
    schema = _generar_esquema()
    responses = schema["paths"]["/api/v1/pedidos/{id}/invoice/"]["get"]["responses"]
    assert responses["200"]["content"]["application/pdf"]["schema"] == {
        "type": "string", "format": "binary",
    }
    assert "Content-Disposition" in responses["200"]["headers"]
    assert responses["404"]["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/Error",
    }


def test_listados_incluyen_paginacion_real():
    esquema = _generar_esquema()
    pedidos = esquema["paths"]["/api/v1/pedidos/"]["get"]
    referencia = pedidos["responses"]["200"]["content"]["application/json"]["schema"][
        "$ref"
    ]
    lista = esquema["components"]["schemas"][referencia.rsplit("/", 1)[-1]]
    assert set(lista["required"]) >= {"success", "data", "pagination"}
    paginacion = lista["properties"]["pagination"]
    assert set(paginacion["required"]) == {
        "count",
        "page",
        "page_size",
        "total_pages",
        "next",
        "previous",
    }


def test_pago_y_webhook_deshabilitados_estan_documentados():
    esquema = _generar_esquema()
    pago = esquema["paths"]["/api/v1/pagos/"]["post"]
    assert "410" in pago["responses"]
    assert "201" not in pago["responses"]
    assert "402" not in pago["responses"]

    webhook = esquema["paths"]["/api/v1/pagos/webhook/"]["post"]
    assert "410" in webhook["responses"]
    assert webhook.get("parameters", []) == []
    assert webhook.get("security", []) == []


# ── Acceso a las herramientas de documentación ────────────────────────────────


@override_settings(DEBUG=True, API_DOCS_HABILITADA=True)
def test_documentacion_publica_en_desarrollo():
    assert _cliente().get("/api/v1/docs/").status_code == 200
    respuesta = _cliente().get("/api/v1/schema/")
    assert respuesta.status_code == 200
    assert "openapi:" in respuesta.content.decode("utf-8")


@override_settings(DEBUG=False)
def test_documentacion_en_produccion_solo_para_administradores(usuario_admin, usuario_cliente):
    assert _cliente().get("/api/v1/docs/").status_code == 401
    assert _cliente(usuario_cliente).get("/api/v1/schema/").status_code == 403
    assert _cliente(usuario_admin).get("/api/v1/docs/").status_code == 200
    assert _cliente(usuario_admin).get("/api/v1/schema/").status_code == 200


@override_settings(API_DOCS_HABILITADA=False)
def test_documentacion_se_puede_cerrar_por_variable(usuario_admin):
    assert _cliente(usuario_admin).get("/api/v1/docs/").status_code == 403
    assert _cliente(usuario_admin).get("/api/v1/schema/").status_code == 403


# ── Contrato del sobre (respuestas reales) ────────────────────────────────────


def test_contrato_sobre_exitoso():
    respuesta = _cliente().get("/api/v1/health/")
    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert set(cuerpo) >= {"success", "data"}
    assert cuerpo["success"] is True
    assert cuerpo["data"]["status"] == "ok"


def test_contrato_error_400():
    respuesta = _cliente().post("/api/v1/auth/login/", {}, format="json")
    assert respuesta.status_code == 400
    cuerpo = respuesta.json()
    assert cuerpo["success"] is False
    assert cuerpo["error"]["code"] == "datos_invalidos"
    assert "message" in cuerpo["error"]


def test_contrato_error_409(usuario_cliente, pedido_con_item):
    with override_settings(PAGOS_SIMULADO_MODO="aprobar"):
        procesar_pago(pedido_con_item)

    respuesta = _cliente(usuario_cliente).post(
        f"/api/v1/pedidos/{pedido_con_item.pk}/cancelar/"
    )
    assert respuesta.status_code == 409
    cuerpo = respuesta.json()
    assert cuerpo["success"] is False
    assert cuerpo["error"]["code"] == "pedido_no_cancelable"
