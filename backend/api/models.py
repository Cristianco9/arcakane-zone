"""Modelos propios de la API REST.

El token se guarda solo como hash SHA-256; la clave en claro se devuelve
únicamente al emitirlo (login, registro o refresh).
"""
import hashlib
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone


class Token(models.Model):
    """Token de API con vencimiento; un usuario puede tener varios."""

    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="api_tokens",
    )
    key_hash = models.CharField(max_length=64, unique=True)
    creado_en = models.DateTimeField(auto_now_add=True)
    expira_en = models.DateTimeField()

    class Meta:
        verbose_name = "Token de API"
        verbose_name_plural = "Tokens de API"
        indexes = [
            models.Index(
                fields=["usuario", "expira_en"],
                name="api_token_usuario_expira_idx",
            ),
        ]
        ordering = ["-creado_en"]

    def __str__(self):
        return f"Token de API de {self.usuario}"

    @staticmethod
    def hash_clave(clave: str) -> str:
        return hashlib.sha256(clave.encode("utf-8")).hexdigest()

    @classmethod
    def emitir(cls, usuario):
        """Crea un token nuevo y devuelve ``(instancia, clave_en_claro)``."""
        clave = secrets.token_urlsafe(32)
        ttl_dias = max(1, int(getattr(settings, "API_TOKEN_TTL_DAYS", 7)))
        expira_en = timezone.now() + timedelta(days=ttl_dias)
        token = cls.objects.create(
            usuario=usuario,
            key_hash=cls.hash_clave(clave),
            expira_en=expira_en,
        )
        return token, clave

    @property
    def vigente(self) -> bool:
        return self.expira_en > timezone.now()


class AuditoriaInmutableQuerySet(models.QuerySet):
    """Impide reescribir la bitácora mediante operaciones masivas del ORM."""

    def update(self, **kwargs):
        raise TypeError("La auditoría administrativa es inmutable.")

    def bulk_update(self, objs, fields, batch_size=None):
        raise TypeError("La auditoría administrativa es inmutable.")

    def delete(self):
        raise TypeError("La auditoría administrativa es inmutable.")


class AuditoriaAdministrativa(models.Model):
    """Bitácora transversal append-only de acciones administrativas."""

    class Resultado(models.TextChoices):
        EXITO = "exito", "Éxito"
        FALLO = "fallo", "Fallo"

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="eventos_auditoria_administrativa",
    )
    accion = models.CharField(max_length=100)
    tipo_recurso = models.CharField(max_length=100)
    recurso_id = models.CharField(max_length=100)
    fecha_hora = models.DateTimeField(auto_now_add=True, db_index=True)
    resultado = models.CharField(
        max_length=10,
        choices=Resultado.choices,
        default=Resultado.EXITO,
    )
    metadatos = models.JSONField(default=dict, blank=True)
    direccion_ip = models.GenericIPAddressField(null=True, blank=True)
    request_id = models.CharField(max_length=64, blank=True)
    # Referencias escalares para correlacionar historiales especializados sin
    # acoplar el grafo de migraciones ni duplicar el detalle de sus eventos.
    auditoria_cuenta_ref = models.CharField(max_length=100, blank=True)
    historial_pedido_ref = models.CharField(max_length=100, blank=True)
    movimiento_inventario_ref = models.CharField(max_length=100, blank=True)

    objects = AuditoriaInmutableQuerySet.as_manager()

    class Meta:
        verbose_name = "Auditoría administrativa"
        verbose_name_plural = "Auditorías administrativas"
        ordering = ["-fecha_hora", "-pk"]
        indexes = [
            models.Index(fields=["actor", "-fecha_hora"], name="api_audit_actor_fecha_idx"),
            models.Index(fields=["accion", "-fecha_hora"], name="api_audit_accion_fecha_idx"),
            models.Index(
                fields=["tipo_recurso", "recurso_id", "-fecha_hora"],
                name="api_audit_recurso_fecha_idx",
            ),
            models.Index(fields=["resultado", "-fecha_hora"], name="api_audit_resultado_fecha_idx"),
        ]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise TypeError("La auditoría administrativa es inmutable.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise TypeError("La auditoría administrativa es inmutable.")



class ClaveRegistroIntegral(models.Model):
    """Vincula una clave de reenvío del administrador con el alta confirmada."""

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    clave = models.CharField(max_length=128)
    huella = models.CharField(max_length=64)
    videojuego = models.ForeignKey("catalogo.Videojuego", on_delete=models.SET_NULL, null=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["actor", "clave"], name="api_registro_actor_clave_uniq"),
        ]
