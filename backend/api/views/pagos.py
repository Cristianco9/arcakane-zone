"""Pagos simulados, ventas registradas y webhook de la pasarela."""
import json

from django.conf import settings
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import mixins, status, viewsets
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from pagos.models import IntentoPago, Venta
from pagos.pasarelas import obtener_pasarela
from pagos.services import clave_idempotencia_para, procesar_evento_pago, procesar_pago

from ..exceptions import FirmaInvalida, respuesta_error, respuesta_exitosa
from ..permissions import EsAdministrador
from ..schema import (
    EJEMPLO_ERROR_400,
    EJEMPLO_ERROR_401,
    EJEMPLO_ERROR_404,
    EJEMPLO_PAGO_REQUEST,
    EJEMPLO_PAGO_RESPONSE,
    EJEMPLO_WEBHOOK_REQUEST,
    EJEMPLO_WEBHOOK_RESPONSE,
    ESQUEMA_EVENTO_WEBHOOK,
    PARAM_IDEMPOTENCY_KEY,
    RESP_IDEMPOTENT_REPLAYED,
    errores,
    error_response,
)
from ..serializers import PagoCreateSerializer, PagoSerializer, VentaSerializer
from ..utils import es_administrador, parse_fecha

_PARAM_ID = OpenApiParameter(
    "id",
    int,
    OpenApiParameter.PATH,
    description="Identificador numérico del intento de pago.",
)

_CUERPO_WEBHOOK = {
    "type": "object",
    "required": ["id_evento", "tipo", "referencia"],
    "properties": {
        "id_evento": {
            "type": "string",
            "description": "Identificador único del evento en la pasarela.",
        },
        "tipo": {
            "type": "string",
            "enum": ["pago.aprobado", "pago.rechazado"],
            "description": "Tipo de evento notificado.",
        },
        "referencia": {
            "type": "string",
            "description": "Referencia del intento de pago afectado.",
        },
    },
}

_FIRMA_WEBHOOK = [
    OpenApiParameter(
        "X-Firma-Pago",
        str,
        OpenApiParameter.HEADER,
        required=True,
        description="Firma HMAC del cuerpo crudo, en hexadecimal.",
    ),
    OpenApiParameter(
        "X-Firma-Timestamp",
        str,
        OpenApiParameter.HEADER,
        required=True,
        description="Marca de tiempo usada en el HMAC.",
    ),
]

_EJEMPLOS_ERROR_PAGO = {
    400: (EJEMPLO_ERROR_400,),
    401: (EJEMPLO_ERROR_401,),
    404: (EJEMPLO_ERROR_404,),
}


@extend_schema(tags=["pagos"])
@extend_schema_view(
    create=extend_schema(
        summary="Pago no disponible",
        description=(
            "El proyecto no procesa pagos desde esta ruta. Confirma el pedido "
            "desde `/api/v1/carrito/confirmar/`; este endpoint responde "
            "410 Gone sin crear intentos ni modificar el pedido."
        ),
        request=None,
        responses={
            410: error_response(
                "Pago deshabilitado; confirma el pedido desde el carrito."
            ),
            **errores(401, 429),
        },
    ),
    list=extend_schema(
        summary="Listar intentos de pago",
        description=(
            "Lista paginada de intentos; los clientes solo ven los de sus pedidos."
        ),
        responses={200: PagoSerializer, **errores(401)},
    ),
    retrieve=extend_schema(
        summary="Ver un intento de pago",
        description="Detalle de un intento de pago visible para el usuario.",
        parameters=[_PARAM_ID],
        responses={200: PagoSerializer, **errores(401, 404)},
    ),
)
class PagoViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        queryset = IntentoPago.objects.select_related("pedido", "pedido__cliente").order_by(
            "-creado_en", "-id"
        )
        if not es_administrador(self.request.user):
            queryset = queryset.filter(pedido__cliente=self.request.user)
        return queryset

    def get_serializer_class(self):
        if self.action == "create":
            return PagoCreateSerializer
        return PagoSerializer

    def create(self, request, *args, **kwargs):
        return respuesta_error(
            "pago_no_disponible",
            "El proyecto no procesa pagos externos. Confirma el pedido desde el carrito.",
            status_code=status.HTTP_410_GONE,
        )


@extend_schema(
    tags=["pagos"],
    summary="Webhook de pagos no disponible",
    description=(
        "La integración de webhooks está deshabilitada. La ruta responde "
        "410 Gone y no procesa eventos ni modifica pedidos."
    ),
    auth=[],
    request=None,
    responses={
        410: error_response("Webhook de pagos deshabilitado."),
    },
)
@method_decorator(csrf_exempt, name="dispatch")
class PagoWebhookView(APIView):
    """Eventos de la pasarela: sin usuario, protegidos solo por firma HMAC."""

    authentication_classes = []
    # Centinela explícito: la prueba guardia de la matriz RBAC lo exige.
    permission_classes = [AllowAny]

    def post(self, request):
        return respuesta_error(
            "pago_no_disponible",
            "El webhook de pasarela externa está deshabilitado.",
            status_code=status.HTTP_410_GONE,
        )


@extend_schema(
    tags=["ventas"],
    description=(
        "Ventas registradas, de solo lectura y solo para administración. "
        "Filtros opcionales `desde` y `hasta` (YYYY-MM-DD) y `cliente` (id). "
        "Las ventas de pedidos cancelados se excluyen."
    ),
    parameters=[
        OpenApiParameter(
            "desde", str, OpenApiParameter.QUERY, description="Fecha inicial (YYYY-MM-DD)."
        ),
        OpenApiParameter(
            "hasta", str, OpenApiParameter.QUERY, description="Fecha final (YYYY-MM-DD)."
        ),
        OpenApiParameter(
            "cliente", int, OpenApiParameter.QUERY, description="ID del cliente."
        ),
    ],
    responses={
        200: VentaSerializer,
        **errores(400, 401, 403, 404, ejemplos=_EJEMPLOS_ERROR_PAGO),
    },
)
@extend_schema_view(
    retrieve=extend_schema(parameters=[_PARAM_ID])
)
class VentaViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = VentaSerializer
    permission_classes = [EsAdministrador]

    def get_queryset(self):
        queryset = (
            Venta.objects.select_related("pedido", "pedido__cliente")
            .prefetch_related(
                "pedido__detalles__oferta__videojuego",
                "pedido__detalles__oferta__plataforma",
                "pedido__detalles__oferta__estado_publicacion",
            )
            .order_by("-registrada_en", "-id")
        )
        params = self.request.query_params
        desde = params.get("desde")
        hasta = params.get("hasta")
        cliente = params.get("cliente")

        try:
            if desde:
                queryset = queryset.filter(registrada_en__date__gte=parse_fecha(desde, "desde"))
            if hasta:
                queryset = queryset.filter(registrada_en__date__lte=parse_fecha(hasta, "hasta"))
        except ValueError as exc:
            raise ValidationError({"fechas": str(exc)}) from exc

        if cliente:
            queryset = queryset.filter(pedido__cliente_id=cliente)
        return queryset
