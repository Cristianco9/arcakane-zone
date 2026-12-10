#!/usr/bin/env sh
set -eu

is_true() {
  case "${1:-}" in
    true|TRUE|True|1|yes|YES) return 0 ;;
    *) return 1 ;;
  esac
}

: "${SECRET_KEY:?SECRET_KEY is required}"

echo "Waiting for the database..."
python - <<'PY'
import os
import sys
import time

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "arkane_zone.settings")

import django

django.setup()

from django.db import connections
from django.db.utils import OperationalError

for attempt in range(1, 31):
    try:
        connections["default"].ensure_connection()
        print("Database is ready.")
        break
    except OperationalError as exc:
        print(f"Database not ready ({attempt}/30): {exc}", file=sys.stderr)
        time.sleep(2)
else:
    sys.exit("Database did not become ready in time.")
PY

echo "Preparing cache table..."
python manage.py createcachetable

if is_true "${RUN_MIGRATIONS:-true}"; then
  echo "Applying database migrations..."
  python manage.py migrate --noinput
fi

if is_true "${ADMIN_LOCAL_HABILITADO:-false}"; then
  python manage.py asegurar_admin_local
fi

if is_true "${COLLECTSTATIC:-true}"; then
  echo "Collecting static files..."
  python manage.py collectstatic --noinput
fi

catalogo_vacio() {
  python manage.py shell -c \
    "from catalogo.models import Videojuego; raise SystemExit(0 if Videojuego.objects.exists() else 1)" \
    >/dev/null 2>&1
}

# Un contenedor recién creado tiene una base de datos sin juegos. Sembramos en
# ese caso aunque SEED_CATALOGO=false para que la tienda nunca arranque vacía.
if is_true "${SEED_CATALOGO:-false}" || ! catalogo_vacio; then
  echo "Seeding catalog..."
  python manage.py seed_catalogo
fi

if is_true "${SEED_VENTAS_DEMO:-false}"; then
  python manage.py seed_ventas_demo
fi

exec "$@"
