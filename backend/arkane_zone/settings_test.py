<<<<<<< HEAD
# Configuración exclusiva para la suite de pruebas automatizadas.
# Usa SQLite en memoria → jamás toca la base de datos de Supabase.
import tempfile

from .settings import *  # noqa: F401, F403

# WhiteNoise exige que STATIC_ROOT exista; en tests evitamos depender de un
# ``collectstatic`` previo creando un directorio temporal.
STATIC_ROOT = tempfile.mkdtemp(prefix="arkane-zone-static-")

# La suite debe ser independiente de las variables del entorno: con DEBUG=False
# SECURE_SSL_REDIRECT redirigiría las peticiones HTTP de las pruebas (301).
DEBUG = True
SECURE_SSL_REDIRECT = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
ALLOWED_HOSTS = ["*"]

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
        # BEGIN IMMEDIATE en cada transacción: los escritores serializan
        # sobre el lock de la BD compartida en memoria (cache=shared), lo
        # que hace deterministas los tests de concurrencia con hilos del
        # libro mayor (AZ-S1-14). Sin esto, la escalada read→write de las
        # transacciones DEFERRED de SQLite produce "database is locked".
        "OPTIONS": {"transaction_mode": "IMMEDIATE"},
    }
}

# Hasheo rápido: hace que los tests sean 10x más veloces
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Desactiva el backend real de correo durante tests
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
# Las pruebas activan las notificaciones con override_settings cuando lo necesitan.
PEDIDOS_NOTIFICAR_CAMBIOS = False

# La suite no depende del entorno: usa el TTL por defecto salvo override.
API_TOKEN_TTL_DAYS = 7

# Documentación disponible y esquema independiente del entorno: mismos SERVERS
# en la máquina local y en CI para que el YAML generado sea reproducible.
API_DOCS_HABILITADA = True
SPECTACULAR_SETTINGS = {
    **SPECTACULAR_SETTINGS,  # noqa: F405
    "SERVERS": [
        {"url": "http://localhost:8000", "description": "Desarrollo local"},
        {"url": "https://arkanezone.co", "description": "Producción"},
    ],
}

# Las vistas del admin renderizan estáticos; en tests no hay collectstatic
# ni manifiesto de WhiteNoise, así que usamos el almacenamiento simple.
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
# Throttling: caché aislada y límites altos por defecto. Cada prueba que
# necesita un límite concreto lo activa con `override_settings`.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "arkane-zone-tests",
    }
}
REST_FRAMEWORK = {
    **REST_FRAMEWORK,  # noqa: F405
    "DEFAULT_THROTTLE_CLASSES": [],
    "DEFAULT_THROTTLE_RATES": {
        scope: None for scope in REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]  # noqa: F405
    },
}
THROTTLE_NUM_PROXIES = 0
LOGIN_MAX_FAILED_ATTEMPTS = 1_000_000
LOGIN_FAILURE_WINDOW_SECONDS = 900
LOGIN_LOCKOUT_SECONDS = 900
=======
# Configuración exclusiva para la suite de pruebas automatizadas.
# Por defecto usa SQLite en memoria → jamás toca la base de datos de Supabase.
import os
import tempfile

from environ import Env

from .settings import *  # noqa: F401, F403

# WhiteNoise exige que STATIC_ROOT exista; en tests evitamos depender de un
# ``collectstatic`` previo creando un directorio temporal.
STATIC_ROOT = tempfile.mkdtemp(prefix="arkane-zone-static-")

# La suite debe ser independiente de las variables del entorno: con DEBUG=False
# SECURE_SSL_REDIRECT redirigiría las peticiones HTTP de las pruebas (301).
DEBUG = True
SECURE_SSL_REDIRECT = False
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
ALLOWED_HOSTS = ["*"]

# Si TEST_DATABASE_URL está definida, la suite entera corre contra PostgreSQL
# (job tests-postgres del CI); sin ella se mantiene el SQLite en memoria local.
_TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "")
if _TEST_DATABASE_URL:
    DATABASES = {"default": Env().db_url_config(_TEST_DATABASE_URL)}
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": ":memory:",
            # BEGIN IMMEDIATE en cada transacción: los escritores serializan
            # sobre el lock de la BD compartida en memoria (cache=shared), lo
            # que hace deterministas los tests de concurrencia con hilos del
            # libro mayor (AZ-S1-14). Sin esto, la escalada read→write de las
            # transacciones DEFERRED de SQLite produce "database is locked".
            "OPTIONS": {"transaction_mode": "IMMEDIATE"},
        }
    }

# Hasheo rápido: hace que los tests sean 10x más veloces
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Desactiva el backend real de correo durante tests
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
# Las pruebas activan las notificaciones con override_settings cuando lo necesitan.
PEDIDOS_NOTIFICAR_CAMBIOS = False

# La suite no depende del entorno: usa el TTL por defecto salvo override.
API_TOKEN_TTL_DAYS = 7

# Las vistas del admin renderizan estáticos; en tests no hay collectstatic
# ni manifiesto de WhiteNoise, así que usamos el almacenamiento simple.
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
# Throttling: caché aislada y límites altos por defecto. Cada prueba que
# necesita un límite concreto lo activa con `override_settings`.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "arkane-zone-tests",
    }
}
REST_FRAMEWORK = {
    **REST_FRAMEWORK,  # noqa: F405
    "DEFAULT_THROTTLE_CLASSES": [],
    "DEFAULT_THROTTLE_RATES": {
        scope: None for scope in REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]  # noqa: F405
    },
}
THROTTLE_NUM_PROXIES = 0
LOGIN_MAX_FAILED_ATTEMPTS = 1_000_000
LOGIN_FAILURE_WINDOW_SECONDS = 900
LOGIN_LOCKOUT_SECONDS = 900
>>>>>>> origin/main
