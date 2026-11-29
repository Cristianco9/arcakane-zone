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
        summary="Pagar un pedido",
        description=(
            "Procesa el cobro simulado del pedido. Con la misma "
            "`Idempotency-Key` se devuelve el resultado original sin aplicar un "
            "segundo cargo; la respuesta incluye `Idempotent-Replayed: true` "
            "cuando ocurre. Según la pasarela responde 201 (aprobado), 202 "
            "(diferido al webhook) o 402 (rechazado)."
        ),
        request=PagoCreateSerializer,
        parameters=[PARAM_IDEMPOTENCY_KEY, RESP_IDEMPOTENT_REPLAYED],
        responses={
            201: PagoSerializer,
            202: PagoSerializer,
            **errores(400, 401, 402, 404, 409, 429, ejemplos=_EJEMPLOS_ERROR_PAGO),
        },
        examples=[EJEMPLO_PAGO_REQUEST, EJEMPLO_PAGO_RESPONSE],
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
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        pedido = serializer.validated_data["pedido"]

        if not es_administrador(request.user) and pedido.cliente_id != request.user.id:
            raise NotFound("El pedido no existe.")

        clave = clave_idempotencia_para(
            request.user.id, request.headers.get("Idempotency-Key")
        )
        resultado = procesar_pago(pedido, clave_idempotencia=clave)
        datos = PagoSerializer(resultado.intento, context={"request": request}).data

        if resultado.pendiente:
            # Modo diferido: el intento existe, pero el stock y la venta
            # esperan al webhook. No es un rechazo.
            respuesta = respuesta_exitosa(
                datos,
                message=resultado.mensaje,
                status_code=status.HTTP_202_ACCEPTED,
            )
        elif not resultado.exito:
            respuesta = respuesta_error(
                "pago_rechazado",
                resultado.mensaje,
                detalles=datos,
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
            )
        else:
            respuesta = respuesta_exitosa(
                datos,
                message=resultado.mensaje,
                status_code=status.HTTP_201_CREATED,
            )

        if resultado.repetido:
            respuesta["Idempotent-Replayed"] = "true"
        return respuesta


@extend_schema(
    tags=["pagos"],
    summary="Webhook de eventos de pago",
    description=(
        "Notificación de la pasarela. No usa sesión ni token: la petición se "
        "autentica con la firma HMAC de las cabeceras `X-Firma-Pago` y "
        "`X-Firma-Timestamp` sobre el cuerpo crudo. Con firma inválida responde "
        "401 sin tocar la base de datos; un evento repetido devuelve el mismo "
        "resultado con `Idempotent-Replayed: true`."
    ),
    auth=[],
    request={"application/json": _CUERPO_WEBHOOK},
    parameters=[
        *_FIRMA_WEBHOOK,
        RESP_IDEMPOTENT_REPLAYED,
    ],
    responses={
        200: ESQUEMA_EVENTO_WEBHOOK,
        **errores(400, 401, 409, ejemplos=_EJEMPLOS_ERROR_PAGO),
    },
    examples=[EJEMPLO_WEBHOOK_REQUEST, EJEMPLO_WEBHOOK_RESPONSE],
)
@method_decorator(csrf_exempt, name="dispatch")
class PagoWebhookView(APIView):
    """Eventos de la pasarela: sin usuario, protegidos solo por firma HMAC."""

    authentication_classes = []
    # Centinela explícito: la prueba guardia de la matriz RBAC lo exige.
    permission_classes = [AllowAny]

    def post(self, request):
        # Comprobación estructural sin efectos: un cuerpo mal formado es 400
        # incluso sin firma. Solo un evento bien formado llega a la firma.
        try:
            evento = json.loads(request.body.decode("utf-8"))
        except (UnicodeDecodeError, ValueError) as exc:
            raise ValidationError({"cuerpo": "El cuerpo debe ser JSON válido."}) from exc
        if not isinstance(evento, dict):
            raise ValidationError({"cuerpo": "El evento debe ser un objeto JSON."})

        errores = {}
        id_evento = evento.get("id_evento")
        tipo = evento.get("tipo")
        referencia = evento.get("referencia")
        if not isinstance(id_evento, str) or not id_evento.strip():
            errores["id_evento"] = "Identificador de evento obligatorio."
        if tipo not in ("pago.aprobado", "pago.rechazado"):
            errores["tipo"] = "Tipo de evento desconocido."
        if not isinstance(referencia, str) or not referencia.strip():
            errores["referencia"] = "Referencia del intento obligatoria."
        if errores:
            raise ValidationError(errores)

        secreto = getattr(settings, "PAGOS_WEBHOOK_SECRETO", "")
        firma = request.headers.get("X-Firma-Pago", "")
        marca = request.headers.get("X-Firma-Timestamp", "")
        # Falla cerrado; con firma inválida NO se toca la base de datos.
        if not secreto or not obtener_pasarela().verificar_firma(
            request.body, firma, marca
        ):
            raise FirmaInvalida()

        ya_procesado = procesar_evento_pago(tipo=tipo, referencia=referencia)
        datos = {
            "id_evento": id_evento,
            "tipo": tipo,
            "referencia": referencia,
            "ya_procesado": ya_procesado,
        }
        respuesta = respuesta_exitosa(
            datos,
            message=(
                "Evento ya procesado." if ya_procesado else "Evento de pago procesado."
            ),
        )
        if ya_procesado:
            respuesta["Idempotent-Replayed"] = "true"
        return respuesta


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
