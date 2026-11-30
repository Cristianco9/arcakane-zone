
"""Matriz declarativa de RBAC de la API v1 (AZ-S2-BE-07).

Este módulo es la única fuente de verdad de:
- Los roles de negocio (por Rol.codigo).
- Las reglas por vista, acción y método HTTP.
- La matriz publicada en docs/api/API.md.

Las vistas utilizan estas reglas desde api/permissions.py.
La documentación se genera mediante generar_tabla_markdown().
"""

from rest_framework.permissions import SAFE_METHODS


# Centinelas para reglas que no dependen de un rol concreto.
PUBLICO = "PUBLICO"
AUTENTICADO = "AUTENTICADO"


# Roles de negocio.
ROL_ADMINISTRADOR = "administrador"
ROL_GESTOR_INVENTARIO = "gestor_inventario"
ROL_SOPORTE = "soporte"
ROL_CLIENTE = "cliente"

# Alias para compatibilidad con implementaciones anteriores.
ROL_ADMIN = (ROL_ADMINISTRADOR,)

ROLES_NEGOCIO = (
    ROL_ADMINISTRADOR,
    ROL_GESTOR_INVENTARIO,
    ROL_SOPORTE,
    ROL_CLIENTE,
)

# Roles nuevos sembrados por migraciones, seed_catalogo y fixtures.
ROLES_NUEVOS = [
    {
        "codigo": ROL_GESTOR_INVENTARIO,
        "nombre": "Gestor de inventario",
        "descripcion": "Gestiona el catálogo y el libro mayor de inventario.",
    },
    {
        "codigo": ROL_SOPORTE,
        "nombre": "Soporte",
        "descripcion": "Atiende y gestiona los mensajes de contacto.",
    },
]

# Jerarquía utilizada por la administración de cuentas.
JERARQUIA_ROLES = {
    ROL_CLIENTE: 0,
    ROL_SOPORTE: 1,
    ROL_GESTOR_INVENTARIO: 1,
    ROL_ADMINISTRADOR: 2,
}


# Reglas reutilizables.
_ADMIN = (ROL_ADMINISTRADOR,)
_CATALOGO = (ROL_ADMINISTRADOR, ROL_GESTOR_INVENTARIO)
_SOPORTE_GESTION = (ROL_ADMINISTRADOR, ROL_SOPORTE)
_SOPORTE_LECTURA = (
    ROL_ADMINISTRADOR,
    ROL_SOPORTE,
    ROL_CLIENTE,
)

# Alias para compatibilidad con otras clases de permisos.
ROLES_GESTION_CATALOGO = _CATALOGO
ROLES_GESTION_INVENTARIO = _CATALOGO
ROLES_GESTION_CONTACTO = _SOPORTE_GESTION
ROLES_LECTURA_CONTACTO = _SOPORTE_LECTURA


# Matriz centralizada de permisos.
REGLAS = {
    "publico": {"*": PUBLICO},
    "autenticado": {"*": AUTENTICADO},
    "admin": {"*": _ADMIN},

    "catalogo": {
        "GET": PUBLICO,
        "HEAD": PUBLICO,
        "OPTIONS": PUBLICO,
        "POST": _CATALOGO,
        "PUT": _CATALOGO,
        "PATCH": _CATALOGO,
        "DELETE": _CATALOGO,
        "ofertas": {"GET": PUBLICO},
        "movimientos": {"GET": _CATALOGO},
    },

    "inventario": {"*": _CATALOGO},

    "contactos": {
        "GET": _SOPORTE_LECTURA,
        "HEAD": _SOPORTE_LECTURA,
        "OPTIONS": _SOPORTE_LECTURA,
        "POST": PUBLICO,
        "PUT": _SOPORTE_GESTION,
        "PATCH": _SOPORTE_GESTION,
        "DELETE": _SOPORTE_GESTION,
    },

    "reportes": {"*": _ADMIN},
    "reporte_inventario": {"*": _CATALOGO},
}


def regla_para_metodo(reglas, metodo):
    """Resuelve la regla efectiva de un método HTTP."""
    if not isinstance(reglas, dict):
        return reglas

    metodo = str(metodo).upper()

    if metodo in reglas:
        return reglas[metodo]

    return reglas.get("*")


def regla_de_accion(reglas, accion, metodo):
    """Resuelve la regla de una acción DRF o devuelve None.

    Las acciones específicas sustituyen la regla general únicamente
    cuando el método HTTP es seguro.
    """
    if (
        not accion
        or not isinstance(reglas, dict)
        or accion not in reglas
    ):
        return None

    if str(metodo).upper() not in SAFE_METHODS:
        return None

    regla = reglas[accion]

    if isinstance(regla, dict):
        return regla.get(str(metodo).upper())

    return regla


def _entrada(nombre, ruta, reglas, nota="", accion=None):
    return {
        "nombre": nombre,
        "ruta": f"/api/v1/{ruta}",
        "reglas": reglas,
        "nota": nota,
        "accion": accion,
    }


def _simple(nombre, ruta, regla, nota=""):
    return _entrada(nombre, ruta, {"*": regla}, nota=nota)


# Una entrada por cada endpoint de la API v1.
MATRIZ = [
    _simple("api-root", "", PUBLICO),
    _simple("api-health", "health/", PUBLICO),
    _simple("api-health-ready", "health/ready/", PUBLICO),
    _simple("api-not-found", "{ruta}", PUBLICO, nota="JSON 404"),

    _simple("auth-registro", "auth/registro/", PUBLICO),
    _simple("auth-login", "auth/login/", PUBLICO),
    _simple("auth-logout", "auth/logout/", AUTENTICADO),
    _simple("auth-token-refresh", "auth/token/refresh/", AUTENTICADO),
    _simple("auth-logout-all", "auth/logout-all/", AUTENTICADO),
    _simple("auth-me", "auth/me/", AUTENTICADO),
    _simple("auth-cambiar-password", "auth/me/password/", AUTENTICADO),
    _simple("auth-csrf", "auth/csrf/", PUBLICO),

    _simple("carrito", "carrito/", AUTENTICADO, nota="propietario"),
    _simple("carrito-items", "carrito/items/", AUTENTICADO, nota="propietario"),
    _simple(
        "carrito-item-detalle",
        "carrito/items/{pk}/",
        AUTENTICADO,
        nota="propietario",
    ),

    _simple("inventario-ajuste", "inventario/ajustes/", _CATALOGO),

    _simple("reporte-dashboard", "reportes/dashboard/", _ADMIN),
    _simple("reporte-ventas", "reportes/ventas/", _ADMIN),
    _simple(
        "reporte-inventario",
        "reportes/inventario/",
        _CATALOGO,
    ),
    _simple("reporte-videojuegos", "reportes/videojuegos/", _ADMIN),

    _simple(
        "soporte-mayor-informacion",
        "soporte/mayor-informacion/",
        PUBLICO,
    ),

    _entrada(
        "categoria-list",
        "catalogo/categorias/",
        REGLAS["catalogo"],
    ),
    _entrada(
        "categoria-detail",
        "catalogo/categorias/{pk}/",
        REGLAS["catalogo"],
    ),
    _entrada(
        "plataforma-list",
        "catalogo/plataformas/",
        REGLAS["catalogo"],
    ),
    _entrada(
        "plataforma-detail",
        "catalogo/plataformas/{pk}/",
        REGLAS["catalogo"],
    ),
    _entrada(
        "genero-list",
        "catalogo/generos/",
        REGLAS["catalogo"],
    ),
    _entrada(
        "genero-detail",
        "catalogo/generos/{pk}/",
        REGLAS["catalogo"],
    ),
    _entrada(
        "videojuego-list",
        "catalogo/videojuegos/",
        REGLAS["catalogo"],
    ),
    _entrada(
        "videojuego-detail",
        "catalogo/videojuegos/{pk}/",
        REGLAS["catalogo"],
    ),
    _entrada(
        "videojuego-ofertas",
        "catalogo/videojuegos/{pk}/ofertas/",
        REGLAS["catalogo"],
        nota="acción ofertas (GET público)",
        accion="ofertas",
    ),
    _entrada(
        "oferta-list",
        "catalogo/ofertas/",
        REGLAS["catalogo"],
    ),
    _entrada(
        "oferta-detail",
        "catalogo/ofertas/{pk}/",
        REGLAS["catalogo"],
    ),
    _entrada(
        "oferta-movimientos",
        "catalogo/ofertas/{pk}/movimientos/",
        REGLAS["catalogo"],
        nota="acción movimientos",
        accion="movimientos",
    ),

    _simple(
        "movimiento-inventario-list",
        "inventario/movimientos/",
        _CATALOGO,
    ),
    _simple(
        "movimiento-inventario-detail",
        "inventario/movimientos/{pk}/",
        _CATALOGO,
    ),

    _simple("pedido-list", "pedidos/", AUTENTICADO, nota="propietario"),
    _simple("pedido-detail", "pedidos/{pk}/", AUTENTICADO, nota="propietario"),
    _simple(
        "pedido-cancelar",
        "pedidos/{pk}/cancelar/",
        AUTENTICADO,
        nota="propietario",
    ),

    _simple("pago-list", "pagos/", AUTENTICADO, nota="propietario"),
    _simple("pago-detail", "pagos/{pk}/", AUTENTICADO, nota="propietario"),

    _simple("venta-list", "ventas/", _ADMIN),
    _simple("venta-detail", "ventas/{pk}/", _ADMIN),

    _entrada(
        "contacto-list",
        "soporte/contactos/",
        REGLAS["contactos"],
        nota="propietario",
    ),
    _entrada(
        "contacto-detail",
        "soporte/contactos/{pk}/",
        REGLAS["contactos"],
        nota="propietario",
    ),

    _simple("usuario-list", "usuarios/", _ADMIN),
    _simple("usuario-detail", "usuarios/{pk}/", _ADMIN),
    _simple("usuario-activar", "usuarios/{pk}/activar/", _ADMIN),
    _simple("usuario-desactivar", "usuarios/{pk}/desactivar/", _ADMIN),
    _simple("usuario-auditoria", "usuarios/{pk}/auditoria/", _ADMIN),

    _simple("rol-list", "roles/", _ADMIN),
    _simple("rol-detail", "roles/{pk}/", _ADMIN),
]

MATRIZ_POR_NOMBRE = {
    entrada["nombre"]: entrada
    for entrada in MATRIZ
}


def etiqueta_regla(regla):
    """Convierte una regla RBAC en una etiqueta legible."""
    if regla == PUBLICO:
        return "público"

    if regla == AUTENTICADO:
        return "autenticado"

    if isinstance(regla, (list, tuple, set)):
        return ", ".join(regla)

    return str(regla)


def generar_tabla_markdown():
    """Genera la tabla RBAC publicada en docs/api/API.md."""
    lineas = [
        "| Ruta | GET | POST | PUT/PATCH | DELETE | Nota |",
        "|---|---|---|---|---|---|",
    ]

    columnas = [
        ("GET",),
        ("POST",),
        ("PUT", "PATCH"),
        ("DELETE",),
    ]

    for entrada in MATRIZ:
        reglas = entrada["reglas"]
        celdas = []

        for metodos in columnas:
            reglas_columna = [
                regla_para_metodo(reglas, metodo)
                for metodo in metodos
            ]

            reglas_columna = [
                regla for regla in reglas_columna
                if regla is not None
            ]

            regla_global = reglas.get("*") if isinstance(reglas, dict) else None

            if not reglas_columna and regla_global is not None:
                reglas_columna = [regla_global]

            etiquetas = list(dict.fromkeys(
                etiqueta_regla(regla)
                for regla in reglas_columna
            ))

            celdas.append(", ".join(etiquetas) if etiquetas else "—")

        regla_accion = regla_de_accion(
            reglas,
            entrada.get("accion"),
            "GET",
        )

        if regla_accion is not None:
            celdas[0] = etiqueta_regla(regla_accion)

        nota = entrada["nota"]

        lineas.append(
            f"| `{entrada['ruta']}` | "
            + " | ".join(celdas)
            + f" | {nota} |"
        )

    return "\n".join(lineas)
