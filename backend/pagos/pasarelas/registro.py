"""Registro de proveedores y selección por configuración."""
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured

from .base import PasarelaPago
from .simulada import PasarelaSimulada

# Añadir un proveedor = implementar PasarelaPago y registrarlo aquí.
REGISTRO_PASARELAS = {"simulado": PasarelaSimulada}


def obtener_pasarela() -> PasarelaPago:
    """Devuelve la pasarela configurada en ``PAGOS_PROVEEDOR``."""
    nombre = str(getattr(settings, "PAGOS_PROVEEDOR", "simulado") or "simulado").lower()
    try:
        proveedor = REGISTRO_PASARELAS[nombre]
    except KeyError as exc:
        opciones = ", ".join(sorted(REGISTRO_PASARELAS))
        raise ImproperlyConfigured(
            f"PAGOS_PROVEEDOR='{nombre}' no es conocido. Opciones: {opciones}."
        ) from exc
    return proveedor()
