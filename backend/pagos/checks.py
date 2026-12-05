"""Chequeos de configuración de pagos (AZ-S2-BE-12)."""
from django.core.checks import Error, register
from django.core.exceptions import ImproperlyConfigured

from .pasarelas import obtener_pasarela


@register()
def verificar_pasarela(app_configs, **kwargs):
    """Falla `manage.py check` si el proveedor configurado no existe."""
    try:
        obtener_pasarela()
    except ImproperlyConfigured as exc:
        return [
            Error(
                str(exc),
                hint="Revisa PAGOS_PROVEEDOR y el registro en pagos.pasarelas.",
                id="pagos.E001",
            )
        ]
    return []
