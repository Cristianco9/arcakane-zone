"""Pasarelas de pago: interfaz, proveedor simulado y registro."""

from .base import ESTADOS_COBRO, PasarelaPago, ResultadoCobro
from .registro import REGISTRO_PASARELAS, obtener_pasarela
from .simulada import PasarelaSimulada

__all__ = [
    "ESTADOS_COBRO",
    "PasarelaPago",
    "ResultadoCobro",
    "PasarelaSimulada",
    "REGISTRO_PASARELAS",
    "obtener_pasarela",
]
