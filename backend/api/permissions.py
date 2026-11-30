
"""Permisos reutilizables de la API."""

from rest_framework.exceptions import NotAuthenticated, PermissionDenied
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .rbac import (
    AUTENTICADO,
    PUBLICO,
    REGLAS,
    ROL_ADMIN,
    ROL_SOPORTE,
    regla_de_accion,
)
from .utils import es_administrador, tiene_rol


class EsAdministrador(BasePermission):
    """Exige staff de Django o el rol de negocio administrador."""

    message = "Se requiere rol de administrador."

    def has_permission(self, request, view):
        return es_administrador(request.user)


class LecturaPublicaEscrituraAdmin(BasePermission):
    """Catálogo público para consulta; solo administradores pueden modificarlo."""

    message = "Solo un administrador puede modificar este recurso."

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return True
        return es_administrador(request.user)


class TieneRol(BasePermission):
    """Permite el acceso según las reglas RBAC declaradas."""

    message = "No tienes permiso para realizar esta operación."
    roles_permitidos = ()

    def _regla_para(self, request, view):
        reglas = self.roles_permitidos

        if isinstance(reglas, str):
            return reglas

        if isinstance(reglas, dict):
            accion = getattr(view, "action", None)

            regla_accion = regla_de_accion(
                reglas, accion, request.method
            )

            if regla_accion is not None:
                return regla_accion

            return reglas.get(request.method.upper(), reglas.get("*", ()))

        return reglas

    def has_permission(self, request, view):
        regla = self._regla_para(request, view)

        if regla == PUBLICO:
            return True

        usuario = request.user

        if not usuario or not usuario.is_authenticated:
            raise NotAuthenticated(
                "Se requiere autenticación para realizar esta operación."
            )

        if regla == AUTENTICADO:
            return True

        if es_administrador(usuario):
            return True

        codigos = (
            (regla,)
            if isinstance(regla, str)
            else tuple(regla or ())
        )

        if codigos and tiene_rol(usuario, *codigos):
            return True

        raise PermissionDenied(self.message)


class TieneRolCatalogo(TieneRol):
    """Lectura pública; escritura según las reglas RBAC del catálogo."""

    roles_permitidos = REGLAS["catalogo"]


class TieneRolInventario(TieneRol):
    """Permisos para la gestión del inventario."""

    roles_permitidos = REGLAS["inventario"]


class TieneRolContacto(TieneRol):
    """Creación pública y gestión de contactos según roles y propietario."""

    roles_permitidos = REGLAS["contactos"]

    @staticmethod
    def _puede_gestionar(usuario):
        return (
            es_administrador(usuario)
            or tiene_rol(usuario, ROL_SOPORTE)
        )

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            if self._puede_gestionar(request.user):
                return True

            return obj.usuario_id == request.user.id

        return self._puede_gestionar(request.user)


class TieneRolReporte(TieneRol):
    """Permisos para reportes administrativos."""

    roles_permitidos = REGLAS["reportes"]


class TieneRolReporteInventario(TieneRol):
    """Permisos para consultar reportes de inventario."""

    roles_permitidos = REGLAS["reporte_inventario"]


class PermisoContacto(TieneRolContacto):
    """Alias histórico usado por ContactoViewSet."""


class EsPropietarioOAdministrador(BasePermission):
    """El recurso pertenece al usuario autenticado, salvo que sea administrador."""

    message = "No tienes permiso para acceder a este recurso."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        if es_administrador(request.user):
            return True

        propietario_id = getattr(obj, "cliente_id", None)

        if propietario_id is None:
            propietario_id = getattr(obj, "usuario_id", None)

        return propietario_id == request.user.id
