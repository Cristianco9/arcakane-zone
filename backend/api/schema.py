"""Esquema OpenAPI centralizado de la API v1 (AZ-S2-BE-15).

El renderer ``EnvelopeJSONRenderer`` envuelve las respuestas exitosas y el
manejador ``api_exception_handler`` construye el sobre de error. En lugar de
repetir ese detalle en cada vista, un hook de postprocesado aplica los dos
sobres a todas las operaciones generadas por drf-spectacular. Así el YAML
describe exactamente lo que recibe el cliente sin tocar el comportamiento.
"""
from django.core.exceptions import FieldDoesNotExist
from django.db.models import PositiveIntegerField
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from drf_spectacular.openapi import AutoSchema
from drf_spectacular.utils import OpenApiExample, OpenApiParameter, OpenApiResponse
from rest_framework import serializers

# Códigos reales devueltos por api/exceptions.py y por las vistas.
CODIGOS_ERROR = [
    "datos_invalidos",
    "no_autenticado",
    "credenciales_invalidas",
    "permiso_denegado",
    "no_encontrado",
    "metodo_no_permitido",
    "demasiadas_solicitudes",
    "conflicto",
    "pedido_ya_pagado",
    "pedido_no_pagable",
    "pedido_no_cancelable",
    "transicion_no_permitida",
    "clave_idempotencia_en_uso",
    "pago_rechazado",
    "firma_invalida",
    "intento_no_encontrado",
    "evento_conflictivo",
    "bd_no_disponible",
    "error_api",
    "error_interno",
]

ESQUEMA_ESTADO = {
    "type": "object",
    "required": ["status", "version"],
    "properties": {
        "status": {"type": "string", "enum": ["ok", "ready"]},
        "version": {"type": "string", "example": "v1"},
        "database": {"type": "string", "example": "ok"},
    },
}

ESQUEMA_TOKEN = {
    "type": "object",
    "required": ["token", "expires_at"],
    "properties": {
        "token": {"type": "string", "description": "Opaque token for the Bearer authorization scheme."},
        "expires_at": {"type": "string", "format": "date-time"},
    },
}

ESQUEMA_SESION = {
    "type": "object",
    "required": ["token", "expires_at"],
    "properties": {
        "usuario": {"type": "object", "description": "Perfil devuelto por `UsuarioSerializer`."},
        "token": {"type": "string", "description": "Opaque token for the Bearer authorization scheme."},
        "expires_at": {"type": "string", "format": "date-time"},
    },
}

ESQUEMA_MENSAJE = {
    "type": "object",
    "properties": {"message": {"type": "string"}},
}

ESQUEMA_EVENTO_WEBHOOK = {
    "type": "object",
    "required": ["id_evento", "tipo", "referencia", "ya_procesado"],
    "properties": {
        "id_evento": {"type": "string"},
        "tipo": {"type": "string", "enum": ["pago.aprobado", "pago.rechazado"]},
        "referencia": {"type": "string"},
        "ya_procesado": {"type": "boolean"},
    },
}

_METODOS_HTTP = {
    "get",
    "post",
    "put",
    "patch",
    "delete",
    "head",
    "options",
    "trace",
}

_ESQUEMA_ERROR_DETALLE = {
    "type": "object",
    "description": "Detalle del error según api/exceptions.py.",
}


class ApiTokenScheme(OpenApiAuthenticationExtension):
    """Document header authentication with an opaque bearer token."""

    target_class = "api.authentication.ApiTokenAuthentication"
    name = "TokenAuth"
    match_subclasses = True
    priority = 1

    def get_security_requirement(self, auto_schema):
        return {self.name: []}

    def get_security_definition(self, auto_schema):
        return {
            "type": "http",
            "scheme": "bearer",
            "description": (
                "Opaque API token issued by `/api/v1/auth/login/`. "
                "The legacy Token authorization scheme remains accepted."
            ),
        }


class ApiAutoSchema(AutoSchema):
    """Mantiene el contrato de tipos estable entre motores de base de datos."""

    def _insert_field_validators(self, field, schema):
        super()._insert_field_validators(field, schema)
        if not isinstance(field, serializers.IntegerField):
            return
        modelo = getattr(getattr(field.parent, "Meta", None), "model", None)
        if modelo is None:
            return
        try:
            campo = modelo._meta.get_field(field.source)
        except FieldDoesNotExist:
            return
        if isinstance(campo, PositiveIntegerField):
            # SQLite admite enteros mayores que el tipo integer de PostgreSQL.
            limite = min(schema.get("maximum", 2_147_483_647), 2_147_483_647)
            schema["maximum"] = limite
            schema.pop("format", None)


def error_response(descripcion, ejemplos=()):
    """Respuesta de error con contenido, para que los ejemplos se conserven.

    El hook ``envolver_respuestas`` sustituye este esquema intermedio por el
    sobre real ``{success: false, error: {...}}``.
    """
    return OpenApiResponse(
        response=_ESQUEMA_ERROR_DETALLE,
        description=descripcion,
        examples=list(ejemplos),
    )


def errores(*codigos, ejemplos=None):
    """Mapa de respuestas de error reutilizable en ``extend_schema``."""
    descripciones = {
        400: "Datos de entrada inválidos (código `datos_invalidos`).",
        401: "No autenticado o firma inválida (código `no_autenticado`).",
        402: "El pago fue rechazado por la pasarela.",
        403: "Sin permiso para realizar la operación.",
        404: "El recurso solicitado no existe.",
        405: "El método HTTP no está permitido para este recurso.",
        409: "Conflicto de negocio o de idempotencia.",
        429: "Se superó el límite de solicitudes.",
        410: "La operación ya no está disponible en esta API.",
        503: "La base de datos no está disponible.",
    }
    ejemplos = ejemplos or {}
    return {
        codigo: error_response(descripciones[codigo], ejemplos.get(codigo, ()))
        for codigo in codigos
    }


PARAM_IDEMPOTENCY_KEY = OpenApiParameter(
    "Idempotency-Key",
    str,
    OpenApiParameter.HEADER,
    required=False,
    description=(
        "Clave de idempotencia. Con la misma clave y petición se devuelve el "
        "resultado original; no se aplica un segundo cargo ni ajuste."
    ),
    examples=[
        OpenApiExample(
            "Clave de idempotencia",
            value="pedido-42-intento-1",
            parameter_only=("Idempotency-Key", OpenApiParameter.HEADER),
        )
    ],
)

RESP_IDEMPOTENT_REPLAYED = OpenApiParameter(
    "Idempotent-Replayed",
    str,
    OpenApiParameter.HEADER,
    response=True,
    description=(
        "`true` cuando la respuesta se reenvía desde una operación ya procesada."
    ),
)

EJEMPLO_ERROR_400 = OpenApiExample(
    "Error de validación (400)",
    value={
        "success": False,
        "error": {
            "code": "datos_invalidos",
            "message": "Datos de entrada inválidos.",
            "details": {"cantidad": ["Asegúrate de que este campo sea mayor que 0."]},
        },
    },
    response_only=True,
)

EJEMPLO_ERROR_401 = OpenApiExample(
    "No autenticado (401)",
    value={
        "success": False,
        "error": {
            "code": "no_autenticado",
            "message": "Se requiere autenticación para realizar esta operación.",
        },
    },
    response_only=True,
)

EJEMPLO_ERROR_403 = OpenApiExample(
    "Permiso denegado (403)",
    value={
        "success": False,
        "error": {
            "code": "permiso_denegado",
            "message": "No tienes permiso para realizar esta operación.",
        },
    },
    response_only=True,
)

EJEMPLO_ERROR_404 = OpenApiExample(
    "No encontrado (404)",
    value={
        "success": False,
        "error": {
            "code": "no_encontrado",
            "message": "El recurso solicitado no existe.",
        },
    },
    response_only=True,
)

EJEMPLO_ERROR_409 = OpenApiExample(
    "Conflicto (409)",
    value={
        "success": False,
        "error": {
            "code": "pedido_no_cancelable",
            "message": "Solo se pueden cancelar pedidos en estado pendiente.",
        },
    },
    response_only=True,
)


EJEMPLO_REGISTRO_REQUEST = OpenApiExample(
    "Registro de cliente",
    request_only=True,
    value={
        "username": "nuevo_cliente",
        "email": "nuevo@example.com",
        "first_name": "Ana",
        "last_name": "Pérez",
        "password": "ClaveSegura123!",
        "password_confirm": "ClaveSegura123!",
    },
)

EJEMPLO_REGISTRO_RESPONSE = OpenApiExample(
    "Cuenta creada",
    response_only=True,
    value={
        "success": True,
        "data": {
            "usuario": {
                "id": 12,
                "username": "nuevo_cliente",
                "email": "nuevo@example.com",
                "rol": 1,
                "rol_nombre": "cliente",
                "roles": [1],
            },
            "token": "4f7c2a...",
            "expires_at": "2026-12-06T12:00:00Z",
        },
        "message": "Cuenta creada exitosamente.",
    },
)

EJEMPLO_LOGIN_REQUEST = OpenApiExample(
    "Inicio de sesión",
    request_only=True,
    value={"username": "nuevo_cliente", "password": "ClaveSegura123!"},
)

EJEMPLO_LOGIN_RESPONSE = OpenApiExample(
    "Token emitido",
    response_only=True,
    value={
        "success": True,
        "data": {"token": "4f7c2a...", "expires_at": "2026-12-06T12:00:00Z"},
        "message": "Sesión iniciada correctamente.",
    },
)

EJEMPLO_CARRITO_ITEM_REQUEST = OpenApiExample(
    "Agregar oferta al carrito",
    request_only=True,
    value={"oferta": 7, "cantidad": 2},
)

EJEMPLO_CARRITO_ITEM_RESPONSE = OpenApiExample(
    "Ítem agregado",
    response_only=True,
    value={
        "success": True,
        "data": {"id": 31, "oferta": 7, "cantidad": 2, "subtotal": "59.98"},
        "message": "Producto agregado al carrito.",
    },
)

EJEMPLO_PAGO_REQUEST = OpenApiExample(
    "Pagar pedido",
    request_only=True,
    value={"pedido": 42},
)

EJEMPLO_PAGO_RESPONSE = OpenApiExample(
    "Pago aprobado",
    response_only=True,
    value={
        "success": True,
        "data": {
            "id": 9,
            "pedido": 42,
            "monto": "59.98",
            "estado": "aprobado",
            "referencia": "pago-42-9",
        },
        "message": "Pago aprobado correctamente.",
    },
)

EJEMPLO_WEBHOOK_REQUEST = OpenApiExample(
    "Evento de pasarela",
    request_only=True,
    value={
        "id_evento": "evt-20261129-001",
        "tipo": "pago.aprobado",
        "referencia": "pago-42-9",
    },
)

EJEMPLO_WEBHOOK_RESPONSE = OpenApiExample(
    "Evento procesado",
    response_only=True,
    value={
        "success": True,
        "data": {
            "id_evento": "evt-20261129-001",
            "tipo": "pago.aprobado",
            "referencia": "pago-42-9",
            "ya_procesado": False,
        },
        "message": "Evento de pago procesado.",
    },
)

EJEMPLO_TRANSICION_REQUEST = OpenApiExample(
    "Transición manual",
    request_only=True,
    value={"estado": "en_preparacion", "observacion": "Preparando el pedido"},
)

EJEMPLO_TRANSICION_RESPONSE = OpenApiExample(
    "Pedido actualizado",
    response_only=True,
    value={
        "success": True,
        "data": {"id": 42, "estado": "en_preparacion", "total": "59.98"},
        "message": "Pedido #42 actualizado a en_preparacion.",
    },
)

EJEMPLO_HISTORIAL_RESPONSE = OpenApiExample(
    "Historial de estados",
    response_only=True,
    value={
        "success": True,
        "data": [
            {
                "desde": None,
                "hacia": "pendiente",
                "fecha": "2026-11-29T10:00:00Z",
                "observacion": "",
                "actor": {"tipo": "sistema", "usuario": None},
            }
        ],
    },
)


def envelope_reporte(datos):
    """Envoltorio explícito de los reportes (paginated flags en `data`).

    Los reportes construyen el sobre a mano con ``respuesta_exitosa`` y añaden
    ``pagination`` cuando hay páginas. Se documenta aquí completo para que el
    hook no lo envuelva dos veces.
    """
    return {
        "type": "object",
        "required": ["success", "data"],
        "properties": {
            "success": {"type": "boolean", "enum": [True]},
            "data": datos,
            "pagination": {
                "type": "object",
                "description": "Solo presente cuando la respuesta está paginada.",
                "properties": {
                    "count": {"type": "integer"},
                    "page": {"type": "integer"},
                    "page_size": {"type": "integer"},
                    "total_pages": {"type": "integer"},
                    "next": {"type": "string", "nullable": True, "format": "uri"},
                    "previous": {"type": "string", "nullable": True, "format": "uri"},
                },
            },
        },
    }


def _esquema_exitoso(schema):
    return {
        "type": "object",
        "required": ["success", "data"],
        "properties": {
            "success": {"type": "boolean", "enum": [True]},
            "data": schema,
            "message": {
                "type": "string",
                "description": "Mensaje opcional de la operación.",
            },
        },
        "description": "Sobre de respuesta exitosa de la API.",
    }


def _esquema_error():
    """Referencia al componente único de error (inyectado por el hook)."""
    return {"$ref": "#/components/schemas/Error"}


def _esquema_error_component():
    return {
        "type": "object",
        "required": ["success", "error"],
        "properties": {
            "success": {"type": "boolean", "enum": [False]},
            "error": {
                "type": "object",
                "required": ["code", "message"],
                "properties": {
                    "code": {
                        "type": "string",
                        "enum": CODIGOS_ERROR,
                        "description": "Código estable del error.",
                    },
                    "message": {"type": "string", "description": "Mensaje legible."},
                    "details": {
                        "description": (
                            "Detalles opcionales: errores por campo, estado actual "
                            "o resultado del pago rechazado."
                        )
                    },
                },
            },
        },
        "description": "Sobre de error de la API.",
    }


def _ya_envuelto(schema, componentes):
    if not isinstance(schema, dict):
        return False
    if "$ref" in schema:
        nombre = schema["$ref"].rsplit("/", 1)[-1]
        if nombre.startswith("Paginated"):
            return True
        schema = componentes.get(nombre, {})
    propiedades = schema.get("properties", {})
    return "success" in propiedades or "pagination" in propiedades


def envolver_respuestas(result, generator=None, request=None, public=None, **kwargs):
    """Aplica el sobre de éxito/error a todas las operaciones del esquema."""
    componentes = result.setdefault("components", {}).setdefault("schemas", {})
    componentes["Error"] = _esquema_error_component()
    for operaciones in result.get("paths", {}).values():
        for metodo, operacion in operaciones.items():
            if metodo.lower() not in _METODOS_HTTP:
                continue
            for codigo, respuesta in operacion.get("responses", {}).items():
                es_error = codigo.isdigit() and 400 <= int(codigo) < 600
                contenido = respuesta.get("content")
                if not contenido:
                    if es_error:
                        respuesta["content"] = {
                            "application/json": {"schema": _esquema_error()}
                        }
                    continue
                for media_type, medio in contenido.items():
                    if media_type != "application/json":
                        continue
                    esquema = medio.get("schema")
                    if not esquema:
                        continue
                    if es_error:
                        medio["schema"] = _esquema_error()
                    elif codigo.startswith("2") and not _ya_envuelto(
                        esquema, componentes
                    ):
                        medio["schema"] = _esquema_exitoso(esquema)
    return result


_MAXIMOS_DEL_MOTOR = {2147483647, 9223372036854775807}
_MINIMOS_DEL_MOTOR = {-2147483648, -9223372036854775808}


def normalizar_enteros_dependientes_del_motor(
    result, generator=None, request=None, public=None, **kwargs
):
    """Quita límites de enteros que dependen del motor de base de datos.

    Django calcula los validadores de ``IntegerField`` con el rango del motor
    (32 bits en PostgreSQL, 64 en SQLite), así que el YAML cambiaría según
    dónde se genere. Esos valores describen el almacenamiento, no el contrato
    de la API: se eliminan para que la documentación sea reproducible en ambos.
    """
    def normalizar(nodo):
        if isinstance(nodo, dict):
            if nodo.get("type") == "integer":
                if nodo.get("maximum") in _MAXIMOS_DEL_MOTOR:
                    nodo.pop("maximum", None)
                    nodo.pop("format", None)
                if nodo.get("minimum") in _MINIMOS_DEL_MOTOR:
                    nodo.pop("minimum", None)
            for valor in nodo.values():
                normalizar(valor)
        elif isinstance(nodo, list):
            for valor in nodo:
                normalizar(valor)

    normalizar(result)
    return result


__all__ = [
    "ApiAutoSchema",
    "ApiTokenScheme",
    "CODIGOS_ERROR",
    "ESQUEMA_ESTADO",
    "ESQUEMA_TOKEN",
    "ESQUEMA_SESION",
    "ESQUEMA_MENSAJE",
    "ESQUEMA_EVENTO_WEBHOOK",
    "EJEMPLO_ERROR_400",
    "EJEMPLO_ERROR_401",
    "EJEMPLO_ERROR_403",
    "EJEMPLO_ERROR_404",
    "EJEMPLO_ERROR_409",
    "EJEMPLO_REGISTRO_REQUEST",
    "EJEMPLO_REGISTRO_RESPONSE",
    "EJEMPLO_LOGIN_REQUEST",
    "EJEMPLO_LOGIN_RESPONSE",
    "EJEMPLO_CARRITO_ITEM_REQUEST",
    "EJEMPLO_CARRITO_ITEM_RESPONSE",
    "EJEMPLO_PAGO_REQUEST",
    "EJEMPLO_PAGO_RESPONSE",
    "EJEMPLO_WEBHOOK_REQUEST",
    "EJEMPLO_WEBHOOK_RESPONSE",
    "EJEMPLO_TRANSICION_REQUEST",
    "EJEMPLO_TRANSICION_RESPONSE",
    "EJEMPLO_HISTORIAL_RESPONSE",
    "PARAM_IDEMPOTENCY_KEY",
    "RESP_IDEMPOTENT_REPLAYED",
    "envolver_respuestas",
    "normalizar_enteros_dependientes_del_motor",
    "envelope_reporte",
    "error_response",
    "errores",
]
