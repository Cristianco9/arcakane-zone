"""Pedidos del cliente y transiciones de estado."""
from django.db.models import Count, Prefetch, Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema, extend_schema_view
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from cuentas.models import Rol
from pagos.models import IntentoPago
from pedidos.models import HistorialEstadoPedido, Pedido
from pedidos.services import cambiar_estado_pedido, cancelar_pedido
from pedidos.transiciones import MANUAL

from ..exceptions import PedidoNoCancelable, respuesta_exitosa
from ..permissions import EsAdministrador
from ..schema import (
    EJEMPLO_ERROR_400,
    EJEMPLO_ERROR_409,
    EJEMPLO_HISTORIAL_RESPONSE,
    EJEMPLO_TRANSICION_REQUEST,
    EJEMPLO_TRANSICION_RESPONSE,
    errores,
)
from ..serializers import (
    HistorialEstadoPedidoSerializer,
    PedidoEstadoSerializer,
    PedidoSerializer,
    TransicionPedidoSerializer,
    codigos_estado_pedido,
)
from ..utils import es_administrador, parse_fecha

_PARAM_ID = OpenApiParameter(
    "id",
    int,
    OpenApiParameter.PATH,
    description="Identificador numérico del pedido.",
)


def _pedidos_visibles(usuario):
    """Pedidos que el usuario puede ver, con las relaciones del serializer."""
    queryset = (
        Pedido.objects.select_related("cliente", "venta")
        .prefetch_related(
            "intentos_pago",
            Prefetch(
                "intentos_pago",
                queryset=IntentoPago.objects.filter(estado_id="aprobado").order_by(
                    "-creado_en", "-pk"
                ),
                to_attr="_intentos_aprobados",
            ),
            "detalles__oferta__videojuego",
            "detalles__oferta__plataforma",
            "detalles__oferta__estado_publicacion",
        )
    )
    if not es_administrador(usuario):
        queryset = queryset.filter(cliente=usuario)
    return queryset


@extend_schema(tags=["pedidos"])
@extend_schema_view(
    list=extend_schema(
        summary="Listar pedidos",
        description=(
            "Lista paginada de pedidos del usuario autenticado (todos para "
            "administración). Los carritos sin líneas se omiten."
        ),
        parameters=[
            OpenApiParameter("q", str, description="Identificador exacto o parte del usuario del cliente."),
            OpenApiParameter("fecha", str, description="Fecha de creación (YYYY-MM-DD, hora de Bogotá)."),
            OpenApiParameter(
                "estado",
                str,
                OpenApiParameter.QUERY,
                required=False,
                description=(
                    "Filtra por código de estado del catálogo: pendiente, "
                    "confirmado, pagado o cancelado."
                ),
            )
        ],
        responses={200: PedidoSerializer, **errores(400, 401)},
    ),
    retrieve=extend_schema(
        summary="Ver un pedido",
        description="Detalle de un pedido visible para el usuario.",
        parameters=[_PARAM_ID],
        responses={200: PedidoSerializer, **errores(401, 404)},
    ),
    partial_update=extend_schema(
        summary="Cancelar un pedido",
        description=(
            "Cancela un pedido pendiente con `PATCH` y `{\"estado\": "
            "\"cancelado\"}`. Solo se admite ese campo y ese destino."
        ),
        request=PedidoEstadoSerializer,
        parameters=[_PARAM_ID],
        responses={
            200: PedidoSerializer,
            **errores(
                400,
                401,
                403,
                404,
                409,
                ejemplos={
                    400: (EJEMPLO_ERROR_400,),
                    409: (EJEMPLO_ERROR_409,),
                },
            ),
        },
    ),
    cancelar=extend_schema(
        summary="Cancelar un pedido (alias)",
        description="Alias de la cancelación mediante `POST /pedidos/{id}/cancelar/`.",
        request=None,
        parameters=[_PARAM_ID],
        responses={
            200: PedidoSerializer,
            **errores(401, 403, 404, 409, ejemplos={409: (EJEMPLO_ERROR_409,)}),
        },
    ),
    historial=extend_schema(
        summary="Historial de estados del pedido",
        description=(
            "Historial cronológico de transiciones. Clientes y soporte ven el "
            "actor enmascarado por tipo; administración ve el usuario."
        ),
        parameters=[_PARAM_ID],
        responses={200: HistorialEstadoPedidoSerializer, **errores(401, 404)},
        examples=[EJEMPLO_HISTORIAL_RESPONSE],
    ),
)
class PedidoViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = PedidoSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "patch", "post", "head", "options"]

    def _queryset_base(self):
        """Pedidos visibles para el usuario con las relaciones del serializer."""
        return _pedidos_visibles(self.request.user)

    def get_queryset(self):
        queryset = self._queryset_base()

        if self.action == "list":
            # ``annotate`` desactiva el orden por defecto del modelo; se
            # reafirma para que la paginación sea determinista.
            queryset = (
                queryset.annotate(num_detalles=Count("detalles"))
                .exclude(num_detalles=0)
                .order_by("-creado_en", "-id")
            )
            params = self.request.query_params
            termino = params.get("q", "").strip()
            if termino:
                criterio = Q(cliente__username__icontains=termino)
                numero = termino.removeprefix("#")
                if numero.isascii() and numero.isdigit() and len(numero) <= 19:
                    criterio |= Q(pk=int(numero))
                queryset = queryset.filter(criterio)
            if params.get("fecha"):
                try:
                    fecha = parse_fecha(params["fecha"])
                except ValueError as exc:
                    raise ValidationError({"fecha": "Usa una fecha válida (YYYY-MM-DD)."}) from exc
                queryset = queryset.filter(creado_en__date=fecha)
        else:
            queryset = queryset.order_by("-creado_en", "-id")

        estado = self.request.query_params.get("estado")
        if estado:
            codigos = codigos_estado_pedido()
            if estado not in codigos:
                raise ValidationError(
                    {
                        "estado": (
                            "Valor inválido. Opciones: " + ", ".join(codigos)
                        )
                    }
                )
            queryset = queryset.filter(estado_id=estado)
        return queryset

    def partial_update(self, request, *args, **kwargs):
        pedido = self.get_object()
        if set(request.data.keys()) - {"estado"}:
            raise ValidationError(
                {
                    "detail": (
                        "Solo se puede modificar el estado del pedido mediante "
                        "PATCH con el campo 'estado'."
                    )
                }
            )
        serializer = PedidoEstadoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return self._cancelar(pedido)

    def update(self, request, *args, **kwargs):
        raise ValidationError(
            {"detail": "Usa PATCH para cancelar un pedido pendiente."}
        )

    @action(detail=True, methods=["post"], url_path="cancelar")
    def cancelar(self, request, pk=None):
        """Alias explícito de la transición ``pendiente -> cancelado``."""
        return self._cancelar(self.get_object())

    def _cancelar(self, pedido):
        exito, mensaje = cancelar_pedido(pedido)
        if not exito:
            raise PedidoNoCancelable(mensaje)
        pedido.refresh_from_db()
        pedido = self.get_queryset().get(pk=pedido.pk)
        serializer = self.get_serializer(pedido)
        return respuesta_exitosa(
            serializer.data,
            message=mensaje,
            status_code=status.HTTP_200_OK,
        )

    @action(detail=True, methods=["get"], url_path="historial")
    def historial(self, request, pk=None):
        """Historial cronológico; el cliente ve el actor solo por su tipo."""
        es_gestion = es_administrador(request.user) or request.user.roles.filter(
            codigo="soporte"
        ).exists()
        if es_gestion:
            # Administración y soporte consultan cualquier pedido.
            pedido = get_object_or_404(Pedido, pk=pk)
        else:
            pedido = self.get_object()
        filas = list(
            HistorialEstadoPedido.objects.filter(pedido=pedido)
            .select_related("estado", "actor")
            .prefetch_related(
                Prefetch(
                    "actor__roles",
                    queryset=Rol.objects.all(),
                    to_attr="_roles_cargados",
                )
            )
            .order_by("fecha", "pk")
        )
        anterior = None
        for fila in filas:
            fila._estado_anterior = anterior
            anterior = fila.estado_id

        serializer = HistorialEstadoPedidoSerializer(
            filas,
            many=True,
            context={
                "request": request,
                "actor_enmascarado": not es_gestion,
            },
        )
        return respuesta_exitosa(serializer.data)

    def retrieve(self, request, *args, **kwargs):
        try:
            return super().retrieve(request, *args, **kwargs)
        except Pedido.DoesNotExist as exc:
            raise NotFound("El pedido no existe.") from exc


@extend_schema(
    tags=["pedidos"],
    summary="Transición administrativa de pedido",
    description=(
        "Permite a administración avanzar el pedido a otro estado válido según "
        "las transiciones permitidas. Registra actor y observación en el historial."
    ),
    request=TransicionPedidoSerializer,
    parameters=[_PARAM_ID],
    responses={
        200: PedidoSerializer,
        **errores(
            400,
            401,
            403,
            404,
            409,
            ejemplos={
                400: (EJEMPLO_ERROR_400,),
                409: (EJEMPLO_ERROR_409,),
            },
        ),
    },
    examples=[EJEMPLO_TRANSICION_REQUEST, EJEMPLO_TRANSICION_RESPONSE],
)
class PedidoTransicionView(APIView):
    """Transición administrativa: vista explícita para que RBAC se evalúe
    antes de cualquier verificación de método (401/403, nunca 405)."""

    permission_classes = [IsAuthenticated, EsAdministrador]

    def post(self, request, pk):
        pedido = get_object_or_404(_pedidos_visibles(request.user), pk=pk)
        serializer = TransicionPedidoSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        actualizado = cambiar_estado_pedido(
            pedido.pk,
            serializer.validated_data["estado"],
            actor=request.user,
            observacion=serializer.validated_data.get("observacion", ""),
            origen=MANUAL,
        )
        pedido_actualizado = _pedidos_visibles(request.user).get(pk=actualizado.pk)
        return respuesta_exitosa(
            PedidoSerializer(pedido_actualizado, context={"request": request}).data,
            message=f"Pedido #{pedido.pk} actualizado a {actualizado.estado_id}.",
            status_code=status.HTTP_200_OK,
        )
