"""Supported payment methods and their customer-facing instructions."""
from django.conf import settings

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
    CheckoutDetails.PaymentMethod.CARD_SIMULATED: {
        "label": "Tarjeta de prueba",
        "instructions": "Simula un pago con Visa o Mastercard.",
    },
}


def card_checkout_available():
    return settings.PAGOS_PROVEEDOR == "simulado" and not settings.PAGOS_SIMULADO_DIFERIDO
