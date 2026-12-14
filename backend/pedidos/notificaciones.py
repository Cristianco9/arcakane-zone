"""Notificación opcional de cambios de estado del pedido (AZ-S2-BE-13).

Se habilita con ``PEDIDOS_NOTIFICAR_CAMBIOS=True``. El envío se agenda con
``transaction.on_commit`` desde el servicio de transiciones y es tolerante a
fallos: si el correo no se puede enviar, se registra en el log y la transición
ya confirmada no se revierte.
"""
import logging

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string

from .models import EstadoPedido

logger = logging.getLogger(__name__)

ETIQUETAS = {
    "pagado": "Pago aprobado",
    "cancelado": "Pedido cancelado",
}


def etiqueta_estado(codigo: str) -> str:
    """Usa el nombre del catálogo si está disponible; si no, una etiqueta fija."""
    nombre = EstadoPedido.objects.filter(codigo=codigo).values_list("nombre", flat=True).first()
    return nombre or ETIQUETAS.get(codigo, codigo)


def notificar_cambio_estado(pedido_id, estado_codigo: str) -> None:
    """Envía texto y HTML al cliente; nunca propaga errores de correo."""
    if not getattr(settings, "PEDIDOS_NOTIFICAR_CAMBIOS", False):
        return
    try:
        from .models import Pedido

        pedido = Pedido.objects.select_related("cliente").get(pk=pedido_id)
        correo = pedido.cliente.email
        if not correo:
            return
        etiqueta = etiqueta_estado(estado_codigo)
        contexto = {
            "pedido": pedido,
            "estado": estado_codigo,
            "etiqueta": etiqueta,
        }
        asunto = f"Arcakane Zone — Pedido #{pedido.pk}: {etiqueta}"
        texto = render_to_string("emails/pedido_estado.txt", contexto)
        html = render_to_string("emails/pedido_estado.html", contexto)
        mensaje = EmailMultiAlternatives(asunto, texto, to=[correo])
        mensaje.attach_alternative(html, "text/html")
        mensaje.send(fail_silently=False)
    except Exception:
        logger.exception(
            "No se pudo enviar la notificación del pedido %s (%s)",
            pedido_id,
            estado_codigo,
        )
