"""Proveedor simulado determinista: sin aleatoriedad en tiempo de ejecución."""
import hashlib

from django.conf import settings

from pagos.models import IntentoPago

from .base import PasarelaPago, ResultadoCobro

SEMILLA_POR_DEFECTO = "arkane-zone-v1"


class PasarelaSimulada(PasarelaPago):
    """Resultado reproducible a partir de semilla, pedido y número de intento."""

    def _valor_estable(self, pedido_id: int, numero_intento: int) -> tuple[float, str]:
        semilla = str(getattr(settings, "PAGOS_SIMULADO_SEMILLA", SEMILLA_POR_DEFECTO))
        mensaje = f"{semilla}|{pedido_id}|{numero_intento}".encode("utf-8")
        digest = hashlib.sha256(mensaje).hexdigest()
        valor = int(digest[:16], 16) / float(1 << 64)
        return valor, digest[:16].upper()

    def crear_cobro(
        self, *, pedido_id: int, numero_intento: int, importe=None
    ) -> ResultadoCobro:
        modo = str(getattr(settings, "PAGOS_SIMULADO_MODO", "tasa")).lower()
        valor, digest = self._valor_estable(pedido_id, numero_intento)
        referencia = f"SIM-{digest}"
        if getattr(settings, "PAGOS_SIMULADO_DIFERIDO", False):
            return ResultadoCobro("pendiente", referencia, "confirmación vía webhook")
        if modo == "aprobar":
            return ResultadoCobro("aprobado", referencia)
        if modo == "rechazar":
            return ResultadoCobro("rechazado", referencia, "rechazo forzado por configuración")
        tasa = float(getattr(settings, "PAGOS_TASA_APROBACION", 0.9))
        if valor < tasa:
            return ResultadoCobro("aprobado", referencia)
        return ResultadoCobro("rechazado", referencia, "fuera de la tasa de aprobación")

    def consultar(self, referencia: str) -> ResultadoCobro:
        """Lee el estado del intento; la BD sigue siendo la fuente de verdad."""
        estado = (
            IntentoPago.objects.filter(referencia=referencia)
            .values_list("estado_id", flat=True)
            .first()
        )
        if estado is None:
            return ResultadoCobro("pendiente", referencia, "referencia desconocida")
        return ResultadoCobro(estado, referencia)
