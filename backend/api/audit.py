"""Contexto y señales para la bitácora administrativa transversal."""
from contextvars import ContextVar
from uuid import uuid4

from django.db.models.signals import m2m_changed, post_delete, post_save

from .models import AuditoriaAdministrativa
from .observabilidad import contexto_actual
from .observabilidad import nuevo_request_id
from .throttling import ip_del_cliente
from .utils import es_administrador

_peticion_auditoria = ContextVar("api_auditoria_peticion", default=None)


def activar_peticion_auditoria(request):
    request_id = contexto_actual().get("request_id")
    encabezado = request.META.get("HTTP_X_REQUEST_ID", "")
    request._audit_request_id = (
        request_id
        if request_id not in (None, "-")
        else nuevo_request_id(encabezado) if encabezado else str(uuid4())
    )
    return _peticion_auditoria.set(request)


def restaurar_peticion_auditoria(token):
    _peticion_auditoria.reset(token)


def _actor_tiene_rol(usuario, codigo):
    return bool(
        usuario
        and getattr(usuario, "is_authenticated", False)
        and usuario.roles.filter(codigo=codigo).exists()
    )


def _es_admin(usuario):
    return es_administrador(usuario)


def _crear_evento(
    *, actor, accion, tipo_recurso, recurso_id, metadatos=None, ip=None,
    resultado=AuditoriaAdministrativa.Resultado.EXITO,
    auditoria_cuenta_ref="", historial_pedido_ref="", movimiento_inventario_ref="",
):
    contexto = contexto_actual()
    request = _peticion_auditoria.get()
    if ip is None:
        ip = ip_del_cliente(request) if request else contexto.get("ip")
    request_id = getattr(request, "_audit_request_id", None) if request else None
    request_id = request_id or contexto.get("request_id")
    if request_id in (None, "-"):
        encabezado = request.META.get("HTTP_X_REQUEST_ID", "") if request else ""
        request_id = nuevo_request_id(encabezado) if encabezado else ""
    return AuditoriaAdministrativa.objects.create(
        actor=actor,
        accion=accion,
        tipo_recurso=tipo_recurso,
        recurso_id=str(recurso_id),
        resultado=resultado,
        metadatos=metadatos or {},
        direccion_ip=ip or None,
        request_id=request_id or "",
        auditoria_cuenta_ref=str(auditoria_cuenta_ref or ""),
        historial_pedido_ref=str(historial_pedido_ref or ""),
        movimiento_inventario_ref=str(movimiento_inventario_ref or ""),
    )


def registrar_fallo_administrativo(request, status_code):
    """Registra rechazos de escrituras administrativas sin copiar su payload."""
    if request.method not in {"POST", "PUT", "PATCH", "DELETE"} or status_code < 400:
        return
    actor = getattr(request, "user", None)
    if not (
        _es_admin(actor)
        or _actor_tiene_rol(actor, "soporte")
        or _actor_tiene_rol(actor, "gestor_inventario")
    ):
        return
    request_id = getattr(request, "_audit_request_id", "")
    if request_id and AuditoriaAdministrativa.objects.filter(request_id=request_id).exists():
        return
    coincidencia = getattr(request, "resolver_match", None)
    nombre_ruta = getattr(coincidencia, "url_name", None) or "desconocida"
    _crear_evento(
        actor=actor,
        accion="administracion.operacion_rechazada",
        tipo_recurso="api.endpoint" if request.path.startswith("/api/") else "admin.endpoint",
        recurso_id=nombre_ruta[:100],
        resultado=AuditoriaAdministrativa.Resultado.FALLO,
        metadatos={"status_code": int(status_code)},
    )


def registrar_auditoria_cuenta(sender, instance, created, **kwargs):
    if not created:
        return
    objetivo_id = instance.usuario_afectado_id or instance.detalles.get("id")
    codigo_rol = instance.detalles.get("codigo")
    _crear_evento(
        actor=instance.actor,
        accion=f"cuentas.{instance.accion}",
        tipo_recurso="cuentas.usuario" if instance.usuario_afectado_id else "cuentas.rol",
        recurso_id=objetivo_id or codigo_rol or "desconocido",
        metadatos={"auditoria_cuenta_id": instance.pk},
        ip=instance.direccion_ip,
        auditoria_cuenta_ref=instance.pk,
    )


def registrar_historial_pedido(sender, instance, created, **kwargs):
    if not created or not _es_admin(instance.actor):
        return
    _crear_evento(
        actor=instance.actor,
        accion="pedidos.estado_cambiado",
        tipo_recurso="pedidos.pedido",
        recurso_id=instance.pedido_id,
        metadatos={"estado": instance.estado_id, "historial_pedido_id": instance.pk},
        historial_pedido_ref=instance.pk,
    )


def registrar_movimiento_inventario(sender, instance, created, **kwargs):
    actor = instance.usuario_responsable
    if not created or not (_es_admin(actor) or _actor_tiene_rol(actor, "gestor_inventario")):
        return
    _crear_evento(
        actor=actor,
        accion="inventario.movimiento_registrado",
        tipo_recurso="catalogo.ofertavideojuego",
        recurso_id=instance.oferta_id,
        metadatos={
            "movimiento_id": instance.pk,
            "tipo": instance.tipo_movimiento.codigo,
            "cantidad": instance.cantidad,
            "saldo_anterior": instance.saldo_anterior,
            "saldo_posterior": instance.saldo_posterior,
        },
        movimiento_inventario_ref=instance.pk,
    )


MODELOS_CATALOGO = (
    "catalogo.Categoria",
    "catalogo.Plataforma",
    "catalogo.Genero",
    "catalogo.Desarrolladora",
    "catalogo.Distribuidora",
    "catalogo.ClasificacionEdad",
    "catalogo.Idioma",
    "catalogo.Videojuego",
    "catalogo.EstadoPublicacion",
    "catalogo.OfertaVideojuego",
)


def _registrar_escritura_admin(sender, instance, created=None, **kwargs):
    request = _peticion_auditoria.get()
    actor = getattr(request, "user", None) if request else None
    if not _es_admin(actor) and not _actor_tiene_rol(actor, "gestor_inventario"):
        return
    accion = "eliminado" if created is None else "creado" if created else "actualizado"
    tipo = f"{sender._meta.app_label}.{sender._meta.model_name}"
    _crear_evento(
        actor=actor,
        accion=f"{sender._meta.app_label}.{sender._meta.model_name}.{accion}",
        tipo_recurso=tipo,
        recurso_id=instance.pk,
    )


def _registrar_relaciones_catalogo(sender, instance, action, reverse, model, pk_set, **kwargs):
    if reverse or action not in {"post_add", "post_remove", "post_clear"}:
        return
    request = _peticion_auditoria.get()
    actor = getattr(request, "user", None) if request else None
    if not _es_admin(actor) and not _actor_tiene_rol(actor, "gestor_inventario"):
        return
    _crear_evento(
        actor=actor,
        accion="catalogo.videojuego.relaciones_actualizadas",
        tipo_recurso="catalogo.videojuego",
        recurso_id=instance.pk,
        metadatos={"relacion": sender._meta.model_name, "operacion": action},
    )


def _registrar_contacto(sender, instance, created=None, **kwargs):
    request = _peticion_auditoria.get()
    actor = getattr(request, "user", None) if request else None
    if not _es_admin(actor) and not _actor_tiene_rol(actor, "soporte"):
        return
    accion = "eliminado" if created is None else "creado" if created else "actualizado"
    _crear_evento(
        actor=actor,
        accion=f"soporte.contacto.{accion}",
        tipo_recurso="soporte.contacto",
        recurso_id=instance.pk,
    )


def conectar_senales_auditoria():
    from django.apps import apps

    from cuentas.models import AuditoriaCuenta
    from inventario.models import MovimientoInventarioOfertaVideojuego
    from pedidos.models import HistorialEstadoPedido
    from soporte.models import Contacto

    post_save.connect(
        registrar_auditoria_cuenta,
        sender=AuditoriaCuenta,
        dispatch_uid="api.audit.cuentas",
    )
    post_save.connect(
        registrar_historial_pedido,
        sender=HistorialEstadoPedido,
        dispatch_uid="api.audit.pedidos",
    )
    post_save.connect(
        registrar_movimiento_inventario,
        sender=MovimientoInventarioOfertaVideojuego,
        dispatch_uid="api.audit.inventario",
    )
    post_save.connect(_registrar_contacto, sender=Contacto, dispatch_uid="api.audit.contacto.save")
    post_delete.connect(_registrar_contacto, sender=Contacto, dispatch_uid="api.audit.contacto.delete")
    for etiqueta in MODELOS_CATALOGO:
        modelo = apps.get_model(etiqueta)
        post_save.connect(
            _registrar_escritura_admin,
            sender=modelo,
            dispatch_uid=f"api.audit.{etiqueta}.save",
        )
        post_delete.connect(
            _registrar_escritura_admin,
            sender=modelo,
            dispatch_uid=f"api.audit.{etiqueta}.delete",
        )
    videojuego = apps.get_model("catalogo", "Videojuego")
    for campo in videojuego._meta.many_to_many:
        m2m_changed.connect(
            _registrar_relaciones_catalogo,
            sender=campo.remote_field.through,
            dispatch_uid=f"api.audit.catalogo.videojuego.{campo.name}",
        )
