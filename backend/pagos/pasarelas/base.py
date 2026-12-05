"""Contrato común de las pasarelas de pago (AZ-S2-BE-12).

La API y el servicio de pedidos solo conocen estas tres operaciones: pedir un
cobro, consultar una referencia y verificar la firma de un evento entrante.
Cambiar de proveedor no debe obligar a tocar la lógica de pedidos.
"""
import hashlib
import hmac
import time
from abc import ABC, abstractmethod
from dataclasses import dataclass

from django.conf import settings

ESTADOS_COBRO = ("aprobado", "rechazado", "pendiente")


@dataclass(frozen=True)
class ResultadoCobro:
    """Respuesta de la pasarela: estado, referencia externa y motivo opcional."""

    estado: str
    referencia_externa: str
    motivo: str | None = None

    @property
    def aprobado(self) -> bool:
        return self.estado == "aprobado"

    @property
    def rechazado(self) -> bool:
        return self.estado == "rechazado"

    @property
    def pendiente(self) -> bool:
        return self.estado == "pendiente"


class PasarelaPago(ABC):
    """Interfaz que deben implementar todos los proveedores."""

    @abstractmethod
    def crear_cobro(
        self, *, pedido_id: int, numero_intento: int, importe
    ) -> ResultadoCobro:
        """Pide el cobro y devuelve aprobado, rechazado o pendiente."""

    @abstractmethod
    def consultar(self, referencia: str) -> ResultadoCobro:
        """Recupera el estado conocido de una referencia externa."""

    def verificar_firma(
        self, payload: bytes, firma: str, timestamp: str | None = None
    ) -> bool:
        """Valida el HMAC-SHA256 del webhook.

        El cuerpo firmado es ``timestamp + "." + payload`` (payload CRUDO).
        Sin secreto, sin cabeceras o fuera de tolerancia se falla cerrado.
        """
        secreto = getattr(settings, "PAGOS_WEBHOOK_SECRETO", "") or ""
        if not secreto or not firma or not timestamp:
            return False
        try:
            instante = int(timestamp)
        except (TypeError, ValueError):
            return False
        tolerancia = max(0, int(getattr(settings, "PAGOS_WEBHOOK_TOLERANCIA_SEGUNDOS", 300)))
        if abs(time.time() - instante) > tolerancia:
            return False
        esperada = hmac.new(
            secreto.encode("utf-8"),
            timestamp.encode("utf-8") + b"." + payload,
            hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(esperada, firma)
