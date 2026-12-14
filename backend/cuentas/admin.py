from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from unfold.admin import ModelAdmin, TabularInline

from .models import AuditoriaCuenta, Rol, Usuario, UsuarioRol


@admin.register(Rol)
class RolAdmin(ModelAdmin):
    list_display = ["codigo", "nombre", "activo"]
    list_filter = ["activo"]
    search_fields = ["codigo", "nombre"]

    def save_model(self, request, obj, form, change):
        anterior = (
            Rol.objects.filter(pk=obj.pk).values("codigo", "nombre", "activo").first()
            if change
            else None
        )
        super().save_model(request, obj, form, change)
        cambios = {
            campo: {"antes": anterior[campo], "despues": getattr(obj, campo)}
            for campo in ("codigo", "nombre", "activo")
            if anterior and anterior[campo] != getattr(obj, campo)
        }
        if change and not cambios:
            return
        AuditoriaCuenta.objects.create(
            actor=request.user,
            accion="rol_actualizado" if change else "rol_creado",
            detalles={
                "rol_id": obj.pk,
                "codigo": obj.codigo,
                "cambios": cambios,
            },
        )

    def delete_model(self, request, obj):
        datos = {"rol_id": obj.pk, "codigo": obj.codigo, "nombre": obj.nombre}
        super().delete_model(request, obj)
        AuditoriaCuenta.objects.create(
            actor=request.user, accion="rol_eliminado", detalles=datos
        )

    def delete_queryset(self, request, queryset):
        for rol in queryset.iterator():
            self.delete_model(request, rol)


class UsuarioRolInline(TabularInline):
    model = UsuarioRol
    extra = 0
    autocomplete_fields = ("rol",)


@admin.register(Usuario)
class UsuarioAdmin(UserAdmin, ModelAdmin):
    list_display = ["username", "email", "first_name", "last_name", "roles_list", "is_staff", "is_active"]
    list_filter = ["is_staff", "is_active"]
    search_fields = ["username", "email", "first_name", "last_name"]
    inlines = [UsuarioRolInline]
    fieldsets = UserAdmin.fieldsets + (
        ("Información adicional", {"fields": ("telefono", "direccion", "foto")}),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        ("Información adicional", {"fields": ("telefono", "direccion")}),
    )

    @admin.display(description="Roles")
    def roles_list(self, obj):
        return ", ".join(r.nombre for r in obj.roles.all()) or "—"

    def save_model(self, request, obj, form, change):
        campos = ("is_active", "is_staff", "is_superuser")
        anterior = (
            Usuario.objects.filter(pk=obj.pk).values(*campos).first()
            if change
            else None
        )
        roles_anteriores = (
            list(obj.roles.order_by("codigo").values_list("codigo", flat=True))
            if change
            else []
        )
        super().save_model(request, obj, form, change)
        obj._auditoria_admin = {
            "anterior": anterior,
            "roles_anteriores": roles_anteriores,
            "creado": not change,
        }

    def save_related(self, request, form, formsets, change):
        super().save_related(request, form, formsets, change)
        usuario = form.instance
        contexto = getattr(usuario, "_auditoria_admin", {})
        roles_nuevos = list(usuario.roles.order_by("codigo").values_list("codigo", flat=True))
        anterior = contexto.get("anterior")
        cambios = {
            campo: {"antes": anterior[campo], "despues": getattr(usuario, campo)}
            for campo in ("is_active", "is_staff", "is_superuser")
            if anterior and anterior[campo] != getattr(usuario, campo)
        }
        roles_anteriores = contexto.get("roles_anteriores", [])
        if contexto.get("creado"):
            accion = "usuario_creado"
        elif cambios.get("is_active", {}).get("despues") is False:
            accion = "usuario_desactivado"
        elif cambios.get("is_active", {}).get("despues") is True:
            accion = "usuario_activado"
        elif roles_anteriores != roles_nuevos:
            accion = "roles_actualizados"
        else:
            accion = "usuario_actualizado"
        if not contexto.get("creado") and not cambios and roles_anteriores == roles_nuevos:
            return
        AuditoriaCuenta.objects.create(
            actor=request.user,
            usuario_afectado=usuario,
            accion=accion,
            detalles={
                "datos": cambios,
                "roles": {"antes": roles_anteriores, "despues": roles_nuevos},
            },
        )


@admin.register(AuditoriaCuenta)
class AuditoriaCuentaAdmin(ModelAdmin):
    """Historial de solo lectura de los cambios de cuentas y roles."""

    list_display = ["fecha_hora", "accion", "actor", "usuario_afectado"]
    list_filter = ["accion"]
    search_fields = ["actor__username", "usuario_afectado__username", "accion"]
    date_hierarchy = "fecha_hora"
    readonly_fields = [
        "actor",
        "usuario_afectado",
        "accion",
        "detalles",
        "direccion_ip",
        "fecha_hora",
    ]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False
