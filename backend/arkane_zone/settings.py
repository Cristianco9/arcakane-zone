from pathlib import Path

import environ
from corsheaders.defaults import default_headers
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent

env = environ.Env(DEBUG=(bool, False))
environ.Env.read_env(BASE_DIR / ".env")


def _validar_secret_key(valor: str, debug: bool) -> str:
    """Rechaza claves vacías o de ejemplo antes de arrancar en producción."""
    clave = (valor or "").strip()
    if not clave:
        raise ImproperlyConfigured(
            "SECRET_KEY está vacía. Genera una clave real con: openssl rand -hex 32"
        )

    # La suite usa settings_test.py con claves cortas a propósito; el módulo
    # de producción sí exige una clave con entropía suficiente para `check --deploy`.
    es_test = env("DJANGO_SETTINGS_MODULE", default="").endswith("settings_test")
    if debug or es_test:
        return clave

    ejemplos = {
        "cambia-esto-por-una-clave-larga-y-aleatoria",
        "replace-with-a-long-random-secret-key",
        "test-key",
        "secret",
        "changeme",
    }
    if (
        clave in ejemplos
        or clave.startswith("django-insecure-")
        or len(clave) < 50
        or len(set(clave)) < 5
    ):
        raise ImproperlyConfigured(
            "SECRET_KEY es de ejemplo o demasiado débil para producción. "
            "Genera una clave real con: openssl rand -hex 32"
        )
    return clave


SECRET_KEY = _validar_secret_key(env("SECRET_KEY", default=""), env("DEBUG"))
DEBUG = env("DEBUG")
ADMIN_LOCAL_HABILITADO = env.bool("ADMIN_LOCAL_HABILITADO", default=False)
ALLOWED_HOSTS = env.list("ALLOWED_HOSTS", default=["localhost", "127.0.0.1", "backend"])

# Render expone el hostname del servicio en esta variable; lo agregamos automáticamente.
RENDER_EXTERNAL_HOSTNAME = env("RENDER_EXTERNAL_HOSTNAME", default=None)
if RENDER_EXTERNAL_HOSTNAME:
    ALLOWED_HOSTS.append(RENDER_EXTERNAL_HOSTNAME)

INSTALLED_APPS = [
    # django-unfold debe ir antes de django.contrib.admin
    "unfold",
    "unfold.contrib.filters",
    "unfold.contrib.forms",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # API REST
    "corsheaders",
    "rest_framework",
    "rest_framework.authtoken",
    "drf_spectacular",
    "api",
    # Apps del proyecto
    "cuentas",
    "catalogo",
    "inventario",
    "pedidos",
    "pagos",
    "reportes",
    "soporte",
    "analitica",
]

MIDDLEWARE = [
    # Debe ir primero: cubre también a SecurityMiddleware y garantiza que
    # todo log de la API tenga un request_id y toda respuesta lo devuelva.
    "api.middleware.RequestIdMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",  # debe ir justo después de SecurityMiddleware
    # CORS debe ejecutarse antes de CommonMiddleware.
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "api.middleware.AuditoriaRequestMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    # Garantiza respuestas JSON ante errores no controlados dentro de /api/.
    "api.middleware.ApiErrorMiddleware",
]

ROOT_URLCONF = "arkane_zone.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
            "builtins": [
                "catalogo.templatetags.arkane_filters",
            ],
        },
    },
]

WSGI_APPLICATION = "arkane_zone.wsgi.application"

_database_url = env("DATABASE_URL", default="")
if _database_url:
    _db_config = env.db_url_config(_database_url)
else:
    # En Docker Compose la configuración se pasa como variables POSTGRES_*.
    # Así se evita tener que URL-encodear contraseñas dentro de DATABASE_URL.
    _db_config = {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("POSTGRES_DB"),
        "USER": env("POSTGRES_USER"),
        "PASSWORD": env("POSTGRES_PASSWORD"),
        "HOST": env("POSTGRES_HOST", default="db"),
        "PORT": env("POSTGRES_PORT", default="5432"),
    }
_db_config["CONN_MAX_AGE"] = 0
DATABASES = {"default": _db_config}

AUTH_USER_MODEL = "cuentas.Usuario"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "es-co"
TIME_ZONE = "America/Bogota"
USE_I18N = True
USE_TZ = True

STATIC_URL = "/static/"
STATICFILES_DIRS = [BASE_DIR / "static"] if (BASE_DIR / "static").exists() else []
STATIC_ROOT = BASE_DIR / "staticfiles"

# WhiteNoise: sirve estáticos comprimidos y con caché en producción.
STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    "staticfiles": {
        "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage",
    },
}

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

# ── Almacenamiento de medios ──────────────────────────────────────────────────
# Si AWS_ACCESS_KEY_ID está definida en .env → Supabase Storage (S3).
# Si no está → disco local (comportamiento por defecto de Django).
_USE_S3 = bool(env("AWS_ACCESS_KEY_ID", default=""))

if _USE_S3:
    AWS_ACCESS_KEY_ID      = env("AWS_ACCESS_KEY_ID")
    AWS_SECRET_ACCESS_KEY  = env("AWS_SECRET_ACCESS_KEY")
    AWS_STORAGE_BUCKET_NAME = env("AWS_STORAGE_BUCKET_NAME", default="media")
    AWS_S3_ENDPOINT_URL    = env("AWS_S3_ENDPOINT_URL")
    AWS_S3_REGION_NAME     = env("AWS_S3_REGION_NAME", default="us-west-2")
    # Dominio público del bucket, sin protocolo. Formato esperado:
    #   <project-ref>.supabase.co/storage/v1/object/public/media
    AWS_S3_CUSTOM_DOMAIN   = env("AWS_S3_CUSTOM_DOMAIN")
    AWS_QUERYSTRING_AUTH   = False   # bucket público → URLs sin firma
    AWS_DEFAULT_ACL        = "public-read"
    AWS_S3_FILE_OVERWRITE  = False   # evita sobreescribir archivos con mismo nombre

    STORAGES["default"] = {
        "BACKEND": "storages.backends.s3boto3.S3Boto3Storage",
    }
    MEDIA_URL = f"https://{AWS_S3_CUSTOM_DOMAIN}/"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

LOGIN_URL = "/cuentas/login/"
LOGIN_REDIRECT_URL = "/"
LOGOUT_REDIRECT_URL = "/cuentas/login/"

# Correo: backend de consola para desarrollo (imprime el enlace de reseteo en la terminal).
# En producción cambiar por smtp.EmailBackend y configurar SMTP.
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
DEFAULT_FROM_EMAIL = "Arcakane Zone <noreply@arkanezone.co>"
# Notificaciones opcionales de cambios de estado del pedido (AZ-S2-BE-13).
PEDIDOS_NOTIFICAR_CAMBIOS = env.bool("PEDIDOS_NOTIFICAR_CAMBIOS", default=False)

INVOICE_SELLER = {
    "name": env.str("INVOICE_SELLER_NAME", default="Arcakane Zone").strip() or "Arcakane Zone",
    "tax_id": env.str("INVOICE_SELLER_TAX_ID", default="").strip(),
    "address": env.str("INVOICE_SELLER_ADDRESS", default="").strip(),
    "email": env.str("INVOICE_SELLER_EMAIL", default="").strip(),
    "phone": env.str("INVOICE_SELLER_PHONE", default="").strip(),
}

# CSRF: permite peticiones desde el dominio de Render en producción.
CSRF_TRUSTED_ORIGINS = env.list(
    "CSRF_TRUSTED_ORIGINS",
    default=[
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
)
if RENDER_EXTERNAL_HOSTNAME:
    CSRF_TRUSTED_ORIGINS.append(f"https://{RENDER_EXTERNAL_HOSTNAME}")

# ── Caché compartida y protección contra fuerza bruta ────────────────────────
# Por defecto los contadores de throttling viven en una tabla de PostgreSQL,
# creada por `manage.py createcachetable` (no requiere migraciones). Con
# REDIS_URL se usa Redis; el paquete `redis` debe estar instalado en el entorno.
def tasa_desde_entorno(nombre: str, defecto: str) -> str | None:
    """Lee una tasa DRF; una cadena vacía desactiva el scope indicado."""
    valor = env(f"THROTTLE_RATE_{nombre}", default=defecto)
    return str(valor).strip() or None


CACHE_TABLE = env("CACHE_TABLE", default="django_cache")
REDIS_URL = env("REDIS_URL", default=None)
if REDIS_URL:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.redis.RedisCache",
            "LOCATION": REDIS_URL,
        }
    }
else:
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.db.DatabaseCache",
            "LOCATION": CACHE_TABLE,
        }
    }

# 0 = confiar solo en REMOTE_ADDR; > 0 = leer X-Forwarded-For desde la derecha.
THROTTLE_NUM_PROXIES = max(0, env.int("THROTTLE_NUM_PROXIES", default=0))
LOGIN_MAX_FAILED_ATTEMPTS = max(1, env.int("LOGIN_MAX_FAILED_ATTEMPTS", default=5))
LOGIN_FAILURE_WINDOW_SECONDS = max(1, env.int("LOGIN_FAILURE_WINDOW_SECONDS", default=900))
LOGIN_LOCKOUT_SECONDS = max(1, env.int("LOGIN_LOCKOUT_SECONDS", default=900))

# Tope de unidades por línea del carrito. Se valida en la API y en el servicio
# para que la regla sea la misma en REST y en las vistas HTML.
CARRITO_MAX_CANTIDAD_POR_LINEA = max(
    1, env.int("CARRITO_MAX_CANTIDAD_POR_LINEA", default=20)
)

# -- Analitica de navegacion (AZ-S3-BE-05) -----------------------------------
# Retencion de eventos anonimos (dias). Un comando de purga puede usar este valor.
ANALITICA_RETENCION_DIAS = max(1, env.int("ANALITICA_RETENCION_DIAS", default=90))
# Limite de eventos por solicitud de ingesta.
ANALITICA_MAX_EVENTOS_LOTE = max(1, env.int("ANALITICA_MAX_EVENTOS_LOTE", default=20))


# ── Pasarela de pagos (AZ-S2-BE-12) ──────────────────────────────────────────
# El proveedor se elige por nombre; un valor desconocido lo detecta el check
# de configuración de pagos (pagos.E001) al arrancar.
PAGOS_PROVEEDOR = env("PAGOS_PROVEEDOR", default="simulado").strip().lower()
PAGOS_SIMULADO_MODO = env("PAGOS_SIMULADO_MODO", default="tasa").strip().lower()
if PAGOS_SIMULADO_MODO not in {"tasa", "aprobar", "rechazar"}:
    raise ImproperlyConfigured(
        "PAGOS_SIMULADO_MODO debe ser 'tasa', 'aprobar' o 'rechazar'; "
        f"se recibió '{PAGOS_SIMULADO_MODO}'."
    )

PAGOS_TASA_APROBACION = env.float("PAGOS_TASA_APROBACION", default=0.9)
if not 0.0 <= PAGOS_TASA_APROBACION <= 1.0:
    raise ImproperlyConfigured(
        "PAGOS_TASA_APROBACION debe estar entre 0 y 1; "
        f"se recibió {PAGOS_TASA_APROBACION}."
    )

PAGOS_SIMULADO_SEMILLA = env(
    "PAGOS_SIMULADO_SEMILLA", default="arkane-zone-v1"
).strip()
if not PAGOS_SIMULADO_SEMILLA:
    raise ImproperlyConfigured("PAGOS_SIMULADO_SEMILLA no puede estar vacía.")

PAGOS_SIMULADO_DIFERIDO = env.bool("PAGOS_SIMULADO_DIFERIDO", default=False)
# Sin secreto no hay firma posible: el webhook rechaza todo (fail closed).
PAGOS_WEBHOOK_SECRETO = env("PAGOS_WEBHOOK_SECRETO", default="")
PAGOS_WEBHOOK_TOLERANCIA_SEGUNDOS = max(
    0, env.int("PAGOS_WEBHOOK_TOLERANCIA_SEGUNDOS", default=300)
)

# ── Merchandising dinámico (AZ-S3-BE-01) ─────────────────────────────────────
# El motor usa ventas consolidadas y stock real. Los pesos se normalizan en
# tiempo de ejecución; un valor en cero desactiva ese componente. El periodo
# se expresa en días y la rotación usa un contador de caché (o una ventana
# temporal si la caché no está disponible).
MERCHANDISING_PERIODO_DIAS = max(1, env.int("MERCHANDISING_PERIODO_DIAS", default=30))
MERCHANDISING_PERIODO_DIAS_MAX = max(
    MERCHANDISING_PERIODO_DIAS,
    env.int("MERCHANDISING_PERIODO_DIAS_MAX", default=365),
)
MERCHANDISING_PESOS = {
    "unidades": max(0.0, env.float("MERCHANDISING_PESO_UNIDADES", default=0.35)),
    "ingresos": max(0.0, env.float("MERCHANDISING_PESO_INGRESOS", default=0.30)),
    "disponibilidad": max(
        0.0, env.float("MERCHANDISING_PESO_DISPONIBILIDAD", default=0.15)
    ),
    "rendimiento": max(
        0.0, env.float("MERCHANDISING_PESO_RENDIMIENTO", default=0.20)
    ),
}
MERCHANDISING_MAX_DESTACADOS = max(
    0, env.int("MERCHANDISING_MAX_DESTACADOS", default=8)
)
MERCHANDISING_MAX_OFERTAS = max(0, env.int("MERCHANDISING_MAX_OFERTAS", default=8))
MERCHANDISING_TOPE_SELECCION = max(
    1, env.int("MERCHANDISING_TOPE_SELECCION", default=50)
)
MERCHANDISING_FACTOR_POOL = max(
    1, env.int("MERCHANDISING_FACTOR_POOL", default=3)
)
MERCHANDISING_DESCUENTO_BASE = min(
    100.0, max(0.0, env.float("MERCHANDISING_DESCUENTO_BASE", default=10.0))
)
MERCHANDISING_DESCUENTO_MAXIMO = min(
    100.0, max(0.0, env.float("MERCHANDISING_DESCUENTO_MAXIMO", default=40.0))
)
MERCHANDISING_PRECIO_MINIMO = max(
    0.0, env.float("MERCHANDISING_PRECIO_MINIMO", default=10000.0)
)
MERCHANDISING_PRECIO_MINIMO_PORCENTAJE = min(
    1.0, max(0.0, env.float("MERCHANDISING_PRECIO_MINIMO_PORCENTAJE", default=0.5))
)
MERCHANDISING_ROTACION_SEGUNDOS = max(
    1, env.int("MERCHANDISING_ROTACION_SEGUNDOS", default=300)
)
MERCHANDISING_REGISTRAR_DECISIONES = env.bool(
    "MERCHANDISING_REGISTRAR_DECISIONES", default=True
)

# ── API REST ─────────────────────────────────────────────────────────────────
# Autenticación por token propio (clientes desacoplados) y por sesión/cookie
# (misma sesión que usa el sitio y el admin de Django).
def ttl_token_desde_entorno() -> int:
    """Días de vigencia de los tokens de API; mínimo 1 día."""
    return max(1, env.int("API_TOKEN_TTL_DAYS", default=7))


API_TOKEN_TTL_DAYS = ttl_token_desde_entorno()

# Documentación interactiva: abierta en desarrollo por defecto y cerrada en
# producción salvo que se force con la variable de entorno.
API_DOCS_HABILITADA = env.bool("API_DOCS_HABILITADA", default=DEBUG)

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        # Primero: un token inválido/vencido debe dar 401, no 403.
        "api.authentication.ApiTokenAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    # Por defecto todo exige autenticación; cada vista pública lo declara.
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_RENDERER_CLASSES": [
        "api.renderers.EnvelopeJSONRenderer",
    ],
    "DEFAULT_SCHEMA_CLASS": "api.schema.ApiAutoSchema",
    "DEFAULT_PAGINATION_CLASS": "api.pagination.StandardResultsSetPagination",
    "PAGE_SIZE": 20,
    "EXCEPTION_HANDLER": "api.exceptions.api_exception_handler",
    # Throttling: globales anon/user + scopes específicos de las rutas sensibles.
    "DEFAULT_THROTTLE_CLASSES": [
        "api.throttling.AnonimoRateThrottle",
        "api.throttling.UsuarioRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {
        "anon": tasa_desde_entorno("ANON", "100/min"),
        "user": tasa_desde_entorno("USER", "1000/hour"),
        "login": tasa_desde_entorno("LOGIN", "10/min"),
        "registro": tasa_desde_entorno("REGISTRO", "5/hour"),
        "contacto": tasa_desde_entorno("CONTACTO", "5/hour"),
        "analitica_eventos": tasa_desde_entorno("ANALITICA_EVENTOS", "60/min"),
    },
    "NUM_PROXIES": THROTTLE_NUM_PROXIES,
    # Respuestas JSON legibles (tildes y eñes sin escapes).
    "UNICODE_JSON": True,
    "COMPACT_JSON": False,
    # Los importes viajan como cadenas decimales para no perder precisión.
    "COERCE_DECIMAL_TO_STRING": True,
}

# OpenAPI: la generación se hace siempre con `arkane_zone.settings_test`, que
# fija los `SERVERS` y desactiva el throttling para que el YAML sea determinista.
_servidor_render = env("RENDER_EXTERNAL_HOSTNAME", default="")
SPECTACULAR_SETTINGS = {
    "TITLE": "Arcakane Zone API",
    "DESCRIPTION": (
        "API REST v1 de Arcakane Zone. Todas las respuestas exitosas usan el "
        "sobre `{success: true, data: ...}` y los listados añaden "
        "`pagination`. Los errores usan `{success: false, error: {code, message}}`. "
        "La autenticación es `Authorization: Token <clave>` o sesión/cookie."
    ),
    "VERSION": "1.0.0",
    "SCHEMA_PATH_PREFIX": r"/api/v[0-9]",
    "SERVERS": (
        [{"url": f"https://{_servidor_render}", "description": "Producción (Render)"}]
        if _servidor_render
        else []
    )
    + [{"url": "http://localhost:8000", "description": "Desarrollo local"}],
    # Separa los campos de entrada de los de respuesta (ids/fechas de solo lectura).
    "COMPONENT_SPLIT_REQUEST": True,
    # La documentación es herramienta, no un recurso de negocio: se sirve en
    # /schema/ y /docs/ pero no se incluye en el esquema generado.
    "SERVE_INCLUDE_SCHEMA": False,
    "POSTPROCESSING_HOOKS": [
        "drf_spectacular.hooks.postprocess_schema_enums",
        "api.schema.envolver_respuestas",
        # El YAML debe ser idéntico en SQLite y PostgreSQL (CI usa ambos).
        "api.schema.normalizar_enteros_dependientes_del_motor",
    ],
    "SWAGGER_UI_SETTINGS": {
        "deepLinking": True,
        "persistAuthorization": True,
        "tryItOutEnabled": True,
    },
}

# CORS: el frontend puede vivir en otro origen (por ejemplo, un dominio
# distinto en Render). Con el proxy /api de Vite/Nginx no hace falta, pero
# se deja configurable para integraciones directas.
CORS_ALLOWED_ORIGINS = env.list(
    "CORS_ALLOWED_ORIGINS",
    default=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8080",
        "http://127.0.0.1:8080",
    ],
)
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_HEADERS = (*default_headers, "idempotency-key")
CORS_EXPOSE_HEADERS = ("Idempotent-Replayed",)

# Detrás de un proxy inverso (Nginx, Render, etc.) que termina TLS.
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
USE_X_FORWARDED_HOST = env.bool("USE_X_FORWARDED_HOST", default=False)

# ── Endurecimiento HTTP y cookies ────────────────────────────────────────────
# Detrás del proxy, Nginx/Render envían X-Forwarded-Proto: https, por lo que
# SECURE_SSL_REDIRECT puede permanecer activo sin romper el tráfico legítimo.
# El healthcheck interno envía esa misma cabecera (ver compose.yaml).
# En desarrollo (`DEBUG=True`) se desactiva para no romper el runserver local.
SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=not DEBUG)
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = env("SESSION_COOKIE_SAMESITE", default="Lax")
CSRF_COOKIE_SAMESITE = env("CSRF_COOKIE_SAMESITE", default="Lax")
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = env("SECURE_REFERRER_POLICY", default="same-origin")
X_FRAME_OPTIONS = "DENY"

SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=31536000)
SECURE_HSTS_INCLUDE_SUBDOMAINS = env.bool(
    "SECURE_HSTS_INCLUDE_SUBDOMAINS", default=True
)
# `preload` solo debe enviarse cuando se piensa someter el dominio a la lista
# de precarga de HSTS. Se puede desactivar con SECURE_HSTS_PRELOAD=False.
SECURE_HSTS_PRELOAD = env.bool("SECURE_HSTS_PRELOAD", default=True)

# ── Observabilidad (AZ-S2-BE-09) ─────────────────────────────────────────────
# `LOG_LEVEL=DEBUG` en desarrollo; en producción se emite consola JSON por
# stdout para que la plataforma (Docker/Render) lo recolecte sin archivos.
LOG_LEVEL = env("LOG_LEVEL", default="INFO").upper()
if LOG_LEVEL not in {"CRITICAL", "ERROR", "WARNING", "INFO", "DEBUG", "NOTSET"}:
    LOG_LEVEL = "INFO"

_FORMATTER = "json" if not DEBUG else "texto"
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "filters": {
        "request_context": {"()": "api.observabilidad.RequestContextFilter"},
    },
    "formatters": {
        "json": {"()": "api.observabilidad.JsonFormatter"},
        "texto": {"()": "api.observabilidad.TextoFormatter"},
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "stream": "ext://sys.stdout",
            "level": LOG_LEVEL,
            "formatter": _FORMATTER,
            "filters": ["request_context"],
        }
    },
    "root": {"handlers": ["console"], "level": LOG_LEVEL},
    "loggers": {
        "django": {
            "handlers": ["console"],
            "level": "INFO",
            "filters": ["request_context"],
            "propagate": False,
        },
        "django.request": {
            "handlers": ["console"],
            "level": "ERROR",
            "filters": ["request_context"],
            "propagate": False,
        },
    },
}

# django-unfold — paleta azul eléctrico (valores en RGB sin #)
UNFOLD = {
    "SITE_TITLE": "Arcakane Zone",
    "SITE_HEADER": "Arcakane Zone Admin",
    "SITE_URL": "/",
    "COLORS": {
        "primary": {
            "50":  "230 244 255",
            "100": "204 233 255",
            "200": "153 211 255",
            "300": "102 192 244",  # #66C0F4
            "400": "74  180 245",
            "500": "26  159 255",  # #1A9FFF acento principal
            "600": "20  133 214",
            "700": "21  96  144",
            "800": "31  79  115",
            "900": "23  59  87",
            "950": "16  42  64",
        },
    },
}
