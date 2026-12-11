"""Carrito de compras del usuario autenticado."""
from django.db import transaction
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from pedidos.models import DetallePedido, Pedido
from pedidos.services import (
    actualizar_cantidad,
    agregar_o_incrementar,
    confirmar_pedido,
    get_or_create_carrito,
    quitar_item,
    revalidar_carrito,
)

from ..exceptions import ErrorDeNegocio, respuesta_exitosa
from ..schema import (
    EJEMPLO_CARRITO_ITEM_REQUEST,
    EJEMPLO_CARRITO_ITEM_RESPONSE,
    EJEMPLO_ERROR_400,
    EJEMPLO_ERROR_401,
    EJEMPLO_ERROR_403,
    EJEMPLO_ERROR_404,
    ESQUEMA_MENSAJE,
    errores,
)
from ..serializers import (
    CarritoDetalleSerializer,
    CarritoItemCreateSerializer,
    CarritoItemUpdateSerializer,
    CarritoSerializer,
    PedidoSerializer,
)


def _carrito_pendiente(usuario):
    return (
        Pedido.objects.select_for_update().filter(cliente=usuario, estado_id="pendiente")
        .prefetch_related("detalles__oferta__videojuego", "detalles__oferta__plataforma")
        .first()
    )


def _detalle_del_carrito(usuario, pk):
    try:
        return DetallePedido.objects.select_related(
            "oferta__videojuego", "oferta__plataforma"
        ).get(
            pk=pk,
            pedido__cliente=usuario,
            pedido__estado_id="pendiente",
        )
    except DetallePedido.DoesNotExist as exc:
        raise NotFound("El ítem del carrito no existe.") from exc


def _serializar_carrito(pedido, request, advertencias=None):
    if pedido is None:
        datos = {
            "id": None,
            "estado": "pendiente",
            "total": "0.00",
            "total_items": 0,
            "detalles": [],
        }
    else:
        datos = CarritoSerializer(pedido, context={"request": request}).data
    datos["advertencias"] = advertencias or []
    return datos


@extend_schema_view(
    get=extend_schema(
        tags=["carrito"],
        summary="Ver el carrito activo",
        description=(
            "Devuelve el pedido en estado `pendiente` del usuario (o un carrito "
            "vacío) y revalida precios/disponibilidad. `advertencias` lista los "
            "cambios detectados."
        ),
        responses={
            200: {
                "type": "object",
                "properties": {
                    "id": {"type": "integer", "nullable": True},
                    "estado": {"type": "string", "example": "pendiente"},
                    "total": {"type": "string", "example": "59.98"},
                    "total_items": {"type": "integer", "example": 2},
                    "detalles": {"type": "array", "items": {"type": "object"}},
                    "advertencias": {"type": "array", "items": {"type": "string"}},
                },
            },
            **errores(401),
        },
    ),
    delete=extend_schema(
        tags=["carrito"],
        summary="Vaciar el carrito activo",
        description="Elimina todas las líneas del pedido pendiente del usuario.",
        responses={200: ESQUEMA_MENSAJE, **errores(401)},
    ),
)
class CarritoView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def get(self, request):
        pedido = _carrito_pendiente(request.user)
        advertencias = []
        if pedido is not None:
            # Leer el carrito sincroniza los precios: es la confirmación
            # explícita del cliente antes de pagar.
            advertencias = revalidar_carrito(pedido, sincronizar=True)
            pedido._prefetched_objects_cache.pop("detalles", None)
        return respuesta_exitosa(
            _serializar_carrito(pedido, request, advertencias)
        )

    @transaction.atomic
    def delete(self, request):
        pedido = _carrito_pendiente(request.user)
        if pedido is not None:
            pedido.detalles.all().delete()
        return respuesta_exitosa(
            message="Carrito vaciado correctamente.",
        )


@extend_schema(
    tags=["carrito"],
    summary="Agregar una oferta al carrito",
    description=(
        "Add a positive integer quantity (default 1) to the current cart line. "
        "The resulting total must fit current stock. A stock conflict returns "
        "409 with the current stock and the number of units still available to add."
    ),
    request=CarritoItemCreateSerializer,
    responses={
        201: CarritoDetalleSerializer,
        **errores(
            400,
            401,
            403,
            404,
            409,
            429,
            ejemplos={
                400: (EJEMPLO_ERROR_400,),
                401: (EJEMPLO_ERROR_401,),
                403: (EJEMPLO_ERROR_403,),
                404: (EJEMPLO_ERROR_404,),
            },
        ),
    },
    examples=[EJEMPLO_CARRITO_ITEM_REQUEST, EJEMPLO_CARRITO_ITEM_RESPONSE],
)
class CarritoItemsView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        serializer = CarritoItemCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        oferta = serializer.validated_data["oferta"]
        cantidad = serializer.validated_data["cantidad"]

        exito, mensaje = agregar_o_incrementar(request.user, oferta.pk, cantidad)
        if not exito:
            raise ErrorDeNegocio(mensaje)

        pedido = get_or_create_carrito(request.user)
        detalle = _detalle_del_carrito(request.user, pedido.detalles.get(oferta=oferta).pk)
        return respuesta_exitosa(
            CarritoDetalleSerializer(detalle, context={"request": request}).data,
            message=mensaje,
            status_code=status.HTTP_201_CREATED,
        )


@extend_schema_view(
    get=extend_schema(
        tags=["carrito"],
        summary="Ver una línea del carrito",
        description=(
            "Devuelve una línea del pedido pendiente del usuario con su "
            "disponibilidad actual."
        ),
        responses={200: CarritoDetalleSerializer, **errores(401, 404)},
    ),
    patch=extend_schema(
        tags=["carrito"],
        summary="Cambiar la cantidad de una línea",
        description=(
            "Replace the line quantity with a positive integer. Invalid quantities "
            "return 400. Insufficient stock returns 409 with current stock in "
            "the error message. Use DELETE to remove the line."
        ),
        request=CarritoItemUpdateSerializer,
        responses={
            200: CarritoDetalleSerializer,
            **errores(400, 401, 404, 409, ejemplos={400: (EJEMPLO_ERROR_400,)}),
        },
    ),
    delete=extend_schema(
        tags=["carrito"],
        summary="Quitar una línea del carrito",
        description="Elimina la línea indicada del pedido pendiente.",
        responses={200: ESQUEMA_MENSAJE, **errores(401, 404)},
    ),
)
class CarritoItemDetalleView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        detalle = _detalle_del_carrito(request.user, pk)
        return respuesta_exitosa(
            CarritoDetalleSerializer(detalle, context={"request": request}).data
        )

    @transaction.atomic
    def patch(self, request, pk):
        detalle = _detalle_del_carrito(request.user, pk)
        serializer = CarritoItemUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cantidad = serializer.validated_data["cantidad"]

        exito, mensaje = actualizar_cantidad(request.user, detalle.pk, cantidad)
        if not exito:
            raise ErrorDeNegocio(mensaje)

        detalle = _detalle_del_carrito(request.user, pk)
        return respuesta_exitosa(
            CarritoDetalleSerializer(detalle, context={"request": request}).data,
            message=mensaje,
        )

    def delete(self, request, pk):
        detalle = _detalle_del_carrito(request.user, pk)
        exito, mensaje = quitar_item(request.user, detalle.pk)
        if not exito:
            raise NotFound(mensaje)
        return respuesta_exitosa(message=mensaje)

@extend_schema(
    tags=["carrito"],
    summary="Confirmar el carrito como pedido",
    description=(
        "Valida el carrito activo del usuario autenticado y genera un pedido "
        "confirmado sin pasarela de pago externa. Descuenta inventario, crea la "
        "venta y devuelve el pedido generado."
    ),
    request=None,
    responses={201: PedidoSerializer, **errores(400, 401, 404, 409)},
)
class CarritoConfirmarView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        pedido = confirmar_pedido(request.user)
        pedido = (
            Pedido.objects.select_related("cliente", "venta")
            .prefetch_related(
                "intentos_pago",
                "detalles__oferta__videojuego",
                "detalles__oferta__plataforma",
                "detalles__oferta__estado_publicacion",
            )
            .get(pk=pedido.pk)
        )
        return respuesta_exitosa(
            PedidoSerializer(pedido, context={"request": request}).data,
            message=f"Pedido #{pedido.pk} confirmado correctamente.",
            status_code=status.HTTP_201_CREATED,
        )
