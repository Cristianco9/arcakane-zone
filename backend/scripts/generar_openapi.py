#!/usr/bin/env python
"""Genera ``docs/api/openapi.yaml`` de forma determinista (AZ-S2-BE-15).

Se ejecuta desde ``backend/``:

    python scripts/generar_openapi.py           # reescribe el YAML versionado
    python scripts/generar_openapi.py --check   # solo comprueba que esté al día

Fuerza ``arkane_zone.settings_test`` para no depender de ``backend/.env`` y
fijar los servidores del esquema. Cualquier error o advertencia de drf-spectacular
y cualquier fallo de validación OpenAPI aborta la generación.
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE_DIR))
# La generación NUNCA debe leer backend/.env: los SERVERS y el resto de valores
# sensibles no pueden cambiar el YAML versionado.
os.environ["DJANGO_SETTINGS_MODULE"] = "arkane_zone.settings_test"

import django  # noqa: E402

django.setup()

from drf_spectacular.drainage import GENERATOR_STATS  # noqa: E402
from drf_spectacular.generators import SchemaGenerator  # noqa: E402
from drf_spectacular.renderers import OpenApiYamlRenderer  # noqa: E402
from drf_spectacular.validation import validate_schema  # noqa: E402

DESTINO = BASE_DIR.parent / "docs" / "api" / "openapi.yaml"
COMANDO = "python scripts/generar_openapi.py"


def generar_yaml() -> bytes:
    """Devuelve el YAML validado, o termina con un mensaje claro de error."""
    GENERATOR_STATS.reset()
    GENERATOR_STATS.enable_trace_lineno()
    esquema = SchemaGenerator().get_schema(request=None, public=True)
    GENERATOR_STATS.emit_summary()
    if GENERATOR_STATS:
        raise SystemExit(
            "El esquema tiene errores o advertencias; corrigiéndolos antes de "
            "regenerar. No se ha modificado docs/api/openapi.yaml."
        )
    try:
        validate_schema(esquema)
    except Exception as exc:  # drf-spectacular lanza su propia excepción
        raise SystemExit(f"Esquema OpenAPI no válido: {exc}") from exc
    return OpenApiYamlRenderer().render(esquema, renderer_context={})


def main() -> int:
    analizador = argparse.ArgumentParser(description=__doc__)
    analizador.add_argument(
        "--check",
        action="store_true",
        help="no escribe nada: comprueba que el YAML versionado esté actualizado",
    )
    args = analizador.parse_args()
    contenido = generar_yaml()

    if args.check:
        if not DESTINO.is_file():
            print(
                f"Falta {DESTINO.relative_to(BASE_DIR.parent)}. "
                f"Regéneralo con `{COMANDO}` desde backend/.",
                file=sys.stderr,
            )
            return 1
        if DESTINO.read_bytes() != contenido:
            print(
                f"{DESTINO.relative_to(BASE_DIR.parent)} está desactualizado. "
                f"Regéneralo con `{COMANDO}` desde backend/ y confirma el cambio.",
                file=sys.stderr,
            )
            return 1
        print("docs/api/openapi.yaml está actualizado.")
        return 0

    DESTINO.parent.mkdir(parents=True, exist_ok=True)
    DESTINO.write_bytes(contenido)
    print(f"Esquema OpenAPI generado en {DESTINO}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
