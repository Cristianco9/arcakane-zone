from django.contrib import admin
from unfold.admin import ModelAdmin, TabularInline

from .models import CheckoutDetails, DetallePedido, Pedido


class DetallePedidoInline(TabularInline):
    model = DetallePedido
    extra = 0
    readonly_fields = ["sku_snapshot", "subtotal"]

    def has_change_permission(self, request, obj=None):
        return not getattr(obj, "checkout_details", None) and super().has_change_permission(request, obj)

    def has_add_permission(self, request, obj=None):
        return not getattr(obj, "checkout_details", None) and super().has_add_permission(request, obj)

    def has_delete_permission(self, request, obj=None):
        return not getattr(obj, "checkout_details", None) and super().has_delete_permission(request, obj)


class CheckoutDetailsInline(TabularInline):
    model = CheckoutDetails
    extra = 0
    can_delete = False
    readonly_fields = tuple(
        field.name for field in CheckoutDetails._meta.fields if field.name not in {"id", "order"}
    )

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Pedido)
class PedidoAdmin(ModelAdmin):
    list_display = ["id", "cliente", "estado", "total", "creado_en"]
    list_filter = ["estado"]
    search_fields = ["cliente__username", "cliente__email"]
    readonly_fields = ["total", "creado_en", "actualizado_en"]
    inlines = [DetallePedidoInline, CheckoutDetailsInline]
    date_hierarchy = "creado_en"

    def get_readonly_fields(self, request, obj=None):
        fields = super().get_readonly_fields(request, obj)
        if getattr(obj, "checkout_details", None):
            return (*fields, "cliente", "estado")
        return fields
