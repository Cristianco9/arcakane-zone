"""Pagos simulados, ventas registradas y webhook de la pasarela."""
import json

from django.conf import settings
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from rest_framework import mixins, status, viewsets
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from pagos.models import IntentoPago, Venta
from pagos.pasarelas import obtener_pasarela
from pagos.services import clave_idempotencia_para, procesar_evento_pago, procesar_pago

from ..exceptions import FirmaInvalida, respuesta_error, respuesta_exitosa
from ..permissions import EsAdministrador
from ..serializers import PagoCreateSerializer, PagoSerializer, VentaSerializer
from ..utils import es_administrador, parse_fecha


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
