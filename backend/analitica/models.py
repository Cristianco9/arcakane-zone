"""Modelos de analítica de navegación/comportamiento (AZ-S3-BE-05).

Registra eventos anonimizados de navegación para métricas internas.
No almacena contraseñas, tokens, datos financieros ni IP completa.
"""
from __future__ import annotations

import hashlib

from django.conf import settings
from django.db import models
from django.utils import timezone


class TipoEventoNavegacion(models.TextChoices):
    VISITA_INICIO = "visita_inicio", "Visita a la página principal"
    CONSULTA_CATALOGO = "consulta_catalogo", "Consulta de catálogo"
    VISUALIZACION_VIDEOJUEGO = "visualizacion_videojuego", "Visualización de videojuego"
    BUSQUEDA = "busqueda", "Búsqueda"
    USO_FILTRO = "uso_filtro", "Uso de filtro"
    VISUALIZACION_OFERTA = "visualizacion_oferta", "Visualización de oferta"
    AGREGADO_CARRITO = "agregado_carrito", "Agregado al carrito"
    GENERACION_PEDIDO = "generacion_pedido", "Generación de pedido"


def anonimizar_ip(ip: str | None) -> str:
    """Devuelve un hash truncado de la IP; nunca persiste la IP completa."""
    if not ip:
        return ""
    valor = f"{settings.SECRET_KEY}:{ip}".encode("utf-8")
    return hashlib.sha256(valor).hexdigest()[:16]


class EventoNavegacion(models.Model):
    """Evento de comportamiento/navegación registrado con consentimiento."""

    tipo = models.CharField(max_length=40, choices=TipoEventoNavegacion.choices)
    sesion_anonima = models.CharField(max_length=64, db_index=True)
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="eventos_navegacion",
    )
    ruta = models.CharField(max_length=255, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    ip_anonimizada = models.CharField(max_length=16, blank=True, default="")
    creado_en = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        verbose_name = "Evento de navegación"
        verbose_name_plural = "Eventos de navegación"
        ordering = ["-creado_en"]
        indexes = [
            models.Index(fields=["tipo", "creado_en"], name="analitica_tipo_fecha_idx"),
            models.Index(fields=["sesion_anonima", "creado_en"], name="analitica_sesion_fecha_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.tipo} @ {self.creado_en.isoformat()}"
