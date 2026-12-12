"""Confirm a reviewed cart and store its fulfillment details."""
import hashlib
import json

from django.db import transaction
from rest_framework.exceptions import NotFound

from api.exceptions import ErrorDeNegocio
from pagos.services import procesar_pago

from .invoices import get_or_issue_invoice
from .models import CheckoutDetails, DetallePedido, Pedido
from .services import (
    _descontar_stock_confirmacion,
    cambiar_estado_pedido,
    lock_order_inventory,
    revalidar_carrito,
)
from .transiciones import MANUAL


def cart_revision(order):
    lines = list(order.detalles.order_by("pk").values_list("pk", "cantidad", "precio_unitario"))
    return hashlib.sha256(json.dumps(lines, default=str).encode()).hexdigest()


@transaction.atomic
def submit_checkout(customer, cart_id, revision, details):
    # Lock by identity rather than status so a concurrent replay sees the first result.
    order = Pedido.objects.select_for_update().filter(pk=cart_id, cliente=customer).first()
    if order is None:
        raise NotFound()
    existing = CheckoutDetails.objects.filter(order=order).first()
    if existing is not None:
        return order, existing, False
    if order.estado_id != "pendiente" or not order.detalles.exists():
        raise ErrorDeNegocio("El carrito ya no está disponible para confirmar.")

    offers = lock_order_inventory(order)
    changes = revalidar_carrito(order, sincronizar=False)
    if changes or revision != cart_revision(order):
        raise ErrorDeNegocio(
            "Tu carrito cambió. Revisa los productos y el total antes de confirmar.",
            extra={"ajustes": changes},
        )

    card_payment = details["payment_method"] == CheckoutDetails.PaymentMethod.CARD_SIMULATED
    if card_payment:
        payment = procesar_pago(order)
        if not payment.exito:
            return order, None, False
        order.refresh_from_db()

    lines = list(order.detalles.order_by("pk"))
    for line in lines:
        line.sku_snapshot = offers[line.oferta_id].sku
    DetallePedido.objects.bulk_update(lines, ["sku_snapshot"])

    checkout = CheckoutDetails.objects.create(order=order, **details)
    if card_payment:
        get_or_issue_invoice(order.pk)
        return order, checkout, True

    _descontar_stock_confirmacion(order, lines, offers, customer)
    order = cambiar_estado_pedido(
        order.pk,
        "confirmado",
        actor=customer,
        observacion="Order confirmed with offline payment.",
        origen=MANUAL,
        solo_desde=("pendiente",),
    )
    return order, checkout, True
