"""Checkout review and confirmation contract."""
import re

from django.db import transaction
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from pedidos.checkout import cart_revision, submit_checkout
from pedidos.models import CheckoutDetails
from pedidos.services import revalidar_carrito

from ..exceptions import respuesta_exitosa
from ..schema import errores
from ..serializers import CarritoSerializer
from .carrito import _carrito_pendiente, _serializar_carrito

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


class CheckoutRequestSerializer(serializers.ModelSerializer):
    cart_id = serializers.IntegerField(min_value=1)
    revision = serializers.RegexField(r"^[a-f0-9]{64}$")
    email = serializers.EmailField(max_length=254)
    postal_code = serializers.RegexField(
        r"^[A-Za-z0-9][A-Za-z0-9 -]*$", max_length=20, required=False, allow_blank=True,
    )

    class Meta:
        model = CheckoutDetails
        exclude = ("id", "order")

    def to_internal_value(self, data):
        if isinstance(data, dict) and data.keys() - self.fields.keys():
            raise serializers.ValidationError({
                "non_field_errors": ["La solicitud contiene campos no admitidos."],
            })
        return super().to_internal_value(data)

    def validate_phone(self, value):
        if not re.fullmatch(r"\+?[0-9 ().-]+", value) or not 7 <= sum(
            character.isdigit() for character in value
        ) <= 15:
            raise serializers.ValidationError("Introduce un número de teléfono válido.")
        return value


class PaymentOptionSerializer(serializers.Serializer):
    code = serializers.CharField()
    label = serializers.CharField()
    instructions = serializers.CharField()


class CheckoutCartSerializer(CarritoSerializer):
    id = serializers.IntegerField(allow_null=True)
    advertencias = serializers.ListField(child=serializers.DictField())

    class Meta(CarritoSerializer.Meta):
        fields = [*CarritoSerializer.Meta.fields, "advertencias"]


class CheckoutReviewSerializer(serializers.Serializer):
    cart = CheckoutCartSerializer()
    revision = serializers.CharField(allow_null=True)
    payment_methods = PaymentOptionSerializer(many=True)


class CheckoutConfirmationSerializer(serializers.Serializer):
    order_id = serializers.IntegerField()
    order_status = serializers.CharField()
    total = serializers.DecimalField(max_digits=12, decimal_places=2)
    payment_status = serializers.ChoiceField(choices=["pending", "paid", "cancelled"])
    payment_method = PaymentOptionSerializer()


@extend_schema_view(
    get=extend_schema(
        tags=["carrito"],
        summary="Review the cart for checkout",
        description="Returns current prices, availability, and supported offline payment methods.",
        responses={200: CheckoutReviewSerializer, **errores(401)},
    ),
    post=extend_schema(
        tags=["carrito"],
        summary="Confirm an order with offline payment",
        description=(
            "Submit the cart ID and revision from GET and the delivery details. The server "
            "calculates the total. Repeating checkout for the same cart returns the existing "
            "order. Stale revisions and stock conflicts require a new review."
        ),
        request=CheckoutRequestSerializer,
        responses={
            200: CheckoutConfirmationSerializer,
            201: CheckoutConfirmationSerializer,
            **errores(400, 401, 404, 409),
        },
    ),
)
class CheckoutView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def get(self, request):
        order = _carrito_pendiente(request.user)
        changes = []
        if order is not None:
            changes = revalidar_carrito(order, sincronizar=True)
            order._prefetched_objects_cache.pop("detalles", None)
        return respuesta_exitosa({
            "cart": _serializar_carrito(order, request, changes),
            "revision": cart_revision(order) if order is not None else None,
            "payment_methods": [
                {"code": code, **option} for code, option in PAYMENT_METHODS.items()
            ],
        })

    def post(self, request):
        serializer = CheckoutRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        order, checkout, created = submit_checkout(
            request.user, data.pop("cart_id"), data.pop("revision"), data,
        )
        payment_status = {
            "pagado": "paid",
            "cancelado": "cancelled",
        }.get(order.estado_id, "pending")
        confirmation = CheckoutConfirmationSerializer(instance={
            "order_id": order.pk,
            "order_status": order.estado_id,
            "total": order.total,
            "payment_status": payment_status,
            "payment_method": {
                "code": checkout.payment_method, **PAYMENT_METHODS[checkout.payment_method],
            },
        })
        return respuesta_exitosa(
            confirmation.data,
            status_code=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )
