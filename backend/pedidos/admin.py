from django.contrib import admin
from unfold.admin import ModelAdmin, TabularInline

from .models import CheckoutDetails, DetallePedido, Pedido


class DetallePedidoInline(TabularInline):
    model = DetallePedido
    extra = 0
    readonly_fields = ["subtotal"]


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
