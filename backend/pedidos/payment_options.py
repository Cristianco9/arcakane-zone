"""Supported offline payment methods and their customer-facing instructions."""
from .models import CheckoutDetails

PAYMENT_METHODS = {
    CheckoutDetails.PaymentMethod.CASH_ON_DELIVERY: {
        "label": "Pago contra entrega",
        "instructions": "Paga al recibir el pedido.",
    },
    CheckoutDetails.PaymentMethod.BANK_TRANSFER: {
        "label": "Transferencia bancaria",
        "instructions": "Contacta a soporte con el número de pedido para recibir las instrucciones de transferencia.",
    },
}
