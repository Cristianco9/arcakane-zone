"""Serializadores de la API REST.

Los serializadores concentran la validación de entrada. Las reglas de negocio
que ya existen en ``pedidos.services`` y ``pagos.services`` se reutilizan tal
cual para no duplicar comportamiento entre las vistas HTML y la API.
"""
import re

from django.conf import settings
from django.contrib.auth import password_validation
from django.core.exceptions import ObjectDoesNotExist, ValidationError as DjangoValidationError
from django.db import transaction
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from catalogo.models import (
    Categoria,
    EstadoPublicacion,
    Genero,
    OfertaVideojuego,
    Plataforma,
    Videojuego,
    VideojuegoCategoria,
    VideojuegoGenero,
)
from cuentas.models import AuditoriaCuenta, Rol, Usuario
from inventario.models import MotivoMovimientoInventario, MovimientoInventarioOfertaVideojuego
from pagos.models import IntentoPago, Venta
from pedidos.models import DetallePedido, EstadoPedido, HistorialEstadoPedido, Pedido
from pedidos.services import motivo_indisponibilidad
from soporte.models import Contacto

from .inventario_service import registrar_ajuste


def _ordenados_por_nombre(gestor):
    """Ordena en Python para reutilizar el ``prefetch_related`` del viewset."""
    return sorted(gestor.all(), key=lambda objeto: objeto.nombre)


def _primero_por_nombre(gestor):
    objetos = _ordenados_por_nombre(gestor)
    return objetos[0] if objetos else None


def codigos_estado_pedido():
    """Códigos vigentes del catálogo de estados (mismo texto del contrato v1)."""
    return list(EstadoPedido.objects.values_list("codigo", flat=True))


@extend_schema_field(OpenApiTypes.INT)
class _PrimerRelacionadoField(serializers.Field):
    """Campo de compatibilidad: un único id, el primero por nombre.

    Sigue aceptando y devolviendo la forma histórica de ``categoria``,
    ``genero`` y ``rol`` aunque el modelo normalize la relación como M2M.
    """

    def __init__(self, queryset, related_name, **kwargs):
        self.queryset = queryset
        self.related_name = related_name
        super().__init__(**kwargs)

    def get_attribute(self, instance):
        return instance

    def to_representation(self, instance):
        primero = _primero_por_nombre(getattr(instance, self.related_name))
        return primero.pk if primero is not None else None

    def to_internal_value(self, data):
        try:
            return self.queryset.get(pk=data)
        except (TypeError, ValueError, ObjectDoesNotExist) as exc:
            raise serializers.ValidationError("Valor inválido.") from exc


@extend_schema_field({"type": "array", "items": {"type": "integer"}})
class _RelacionadosField(serializers.Field):
    """Lista aditiva de ids, ordenada por nombre de forma determinista."""

    def __init__(self, queryset, related_name, **kwargs):
        self.queryset = queryset
        self.related_name = related_name
        super().__init__(**kwargs)

    def get_attribute(self, instance):
        return instance

    def to_representation(self, instance):
        return [objeto.pk for objeto in _ordenados_por_nombre(getattr(instance, self.related_name))]

    def to_internal_value(self, data):
        if not isinstance(data, (list, tuple)):
            raise serializers.ValidationError("Se espera una lista de identificadores.")
        objetos = []
        for valor in data:
            try:
                objeto = self.queryset.get(pk=valor)
            except (TypeError, ValueError, ObjectDoesNotExist) as exc:
                raise serializers.ValidationError("Valor inválido.") from exc
            if objeto not in objetos:
                objetos.append(objeto)
        return objetos


# ── Catálogo ─────────────────────────────────────────────────────────────────

class CategoriaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Categoria
        fields = ["id", "nombre", "descripcion", "activo"]

    def validate_nombre(self, value):
        return value.strip()


class PlataformaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plataforma
        fields = ["id", "nombre", "descripcion", "activo"]

    def validate_nombre(self, value):
        return value.strip()


class GeneroSerializer(serializers.ModelSerializer):
    class Meta:
        model = Genero
        fields = ["id", "nombre", "descripcion", "activo"]

    def validate_nombre(self, value):
        return value.strip()


class EstadoPublicacionSerializer(serializers.ModelSerializer):
    """Catálogo de estados editoriales admitidos por una oferta."""

    class Meta:
        model = EstadoPublicacion
        fields = ["codigo", "nombre", "descripcion"]
        read_only_fields = ["codigo", "nombre", "descripcion"]


class OfertaResumenSerializer(serializers.ModelSerializer):
    """Representación breve de una oferta dentro del detalle de un título."""

    plataforma_nombre = serializers.CharField(source="plataforma.nombre", read_only=True)
    disponible = serializers.BooleanField(read_only=True)

    class Meta:
        model = OfertaVideojuego
        fields = [
            "id",
            "plataforma",
            "plataforma_nombre",
            "sku",
            "precio_vigente",
            "stock",
            "estado_publicacion",
            "disponible",
        ]


class OfertaVideojuegoSerializer(serializers.ModelSerializer):
    videojuego_titulo = serializers.CharField(source="videojuego.titulo", read_only=True)
    plataforma_nombre = serializers.CharField(source="plataforma.nombre", read_only=True)
    disponible = serializers.BooleanField(read_only=True)

    class Meta:
        model = OfertaVideojuego
        fields = [
            "id",
            "videojuego",
            "videojuego_titulo",
            "plataforma",
            "plataforma_nombre",
            "precio_vigente",
            "sku",
            "stock",
            "estado_publicacion",
            "disponible",
            "creado_en",
            "actualizado_en",
        ]
        read_only_fields = ["creado_en", "actualizado_en"]
        # La unicidad se valida en ``validate`` con un mensaje de campo claro.
        validators = []

    def validate_precio_vigente(self, value):
        if value < 0:
            raise serializers.ValidationError("El precio no puede ser negativo.")
        return value

    def validate_stock(self, value):
        if value < 0:
            raise serializers.ValidationError("El stock no puede ser negativo.")
        return value

    def validate_sku(self, value):
        return value.strip().upper()

    def validate(self, attrs):
        videojuego = attrs.get("videojuego", getattr(self.instance, "videojuego", None))
        plataforma = attrs.get("plataforma", getattr(self.instance, "plataforma", None))
        sku = attrs.get("sku", getattr(self.instance, "sku", None))

        if sku:
            existentes_sku = OfertaVideojuego.objects.filter(sku__iexact=sku)
            if self.instance is not None:
                existentes_sku = existentes_sku.exclude(pk=self.instance.pk)
            if existentes_sku.exists():
                raise serializers.ValidationError(
                    {"sku": "Ya existe una oferta con ese SKU."}
                )

        if videojuego and plataforma:
            existentes = OfertaVideojuego.objects.filter(
                videojuego=videojuego, plataforma=plataforma
            )
            if self.instance is not None:
                existentes = existentes.exclude(pk=self.instance.pk)
            if existentes.exists():
                raise serializers.ValidationError(
                    {
                        "plataforma": (
                            "Ya existe una oferta para este videojuego en esa plataforma."
                        )
                    }
                )
        return attrs


class VideojuegoSerializer(serializers.ModelSerializer):
    # ``categoria``/``genero`` se conservan por compatibilidad; las listas
    # ``categorias``/``generos`` son la forma normalizada del contrato.
    categoria = _PrimerRelacionadoField(
        queryset=Categoria.objects, related_name="categorias", required=False
    )
    categoria_nombre = serializers.SerializerMethodField()
    categorias = _RelacionadosField(
        queryset=Categoria.objects, related_name="categorias", required=False
    )
    genero = _PrimerRelacionadoField(
        queryset=Genero.objects, related_name="generos", required=False
    )
    genero_nombre = serializers.SerializerMethodField()
    generos = _RelacionadosField(
        queryset=Genero.objects, related_name="generos", required=False
    )
    disponible = serializers.SerializerMethodField()
    ofertas = OfertaResumenSerializer(many=True, read_only=True)

    class Meta:
        model = Videojuego
        fields = [
            "id",
            "titulo",
            "desarrollador",
            "descripcion",
            "portada",
            "imagen_url",
            "fecha_lanzamiento",
            "categoria",
            "categoria_nombre",
            "categorias",
            "genero",
            "genero_nombre",
            "generos",
            "activo",
            "disponible",
            "ofertas",
            "creado_en",
            "actualizado_en",
        ]
        read_only_fields = ["creado_en", "actualizado_en"]

    def validate_titulo(self, value):
        return value.strip()

    def to_internal_value(self, data):
        # Los errores de campo (p. ej. título vacío) impiden llegar a
        # ``validate``; se añaden aquí para no perder los errores históricos
        # de ``categoria``/``genero`` en la respuesta 400.
        try:
            return super().to_internal_value(data)
        except serializers.ValidationError as exc:
            detalles = exc.detail
            if self.instance is None and isinstance(detalles, dict):
                if not data.get("categoria") and not data.get("categorias"):
                    detalles.setdefault("categoria", ["Este campo es obligatorio."])
                if not data.get("genero") and not data.get("generos"):
                    detalles.setdefault("genero", ["Este campo es obligatorio."])
            raise

    def validate(self, attrs):
        if self.instance is None:
            errores = {}
            if not attrs.get("categoria") and not attrs.get("categorias"):
                errores["categoria"] = ["Este campo es obligatorio."]
            if not attrs.get("genero") and not attrs.get("generos"):
                errores["genero"] = ["Este campo es obligatorio."]
            if errores:
                raise serializers.ValidationError(errores)

        categoria = attrs.pop("categoria", None)
        if categoria is not None and not attrs.get("categorias"):
            attrs["categorias"] = [categoria]
        genero = attrs.pop("genero", None)
        if genero is not None and not attrs.get("generos"):
            attrs["generos"] = [genero]
        return attrs

    @extend_schema_field(OpenApiTypes.STR)
    def get_categoria_nombre(self, obj):
        primero = _primero_por_nombre(obj.categorias)
        return primero.nombre if primero is not None else None

    @extend_schema_field(OpenApiTypes.STR)
    def get_genero_nombre(self, obj):
        primero = _primero_por_nombre(obj.generos)
        return primero.nombre if primero is not None else None

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_disponible(self, obj):
        # Calculado sobre las ofertas precargadas para evitar una consulta por
        # videojuego al serializar el listado.
        return any(oferta.disponible for oferta in obj.ofertas.all())

    @staticmethod
    def _sincronizar(modelo, campo, instancia, valores):
        if valores is None:
            return
        modelo.objects.filter(videojuego=instancia).exclude(**{f"{campo}__in": valores}).delete()
        for valor in valores:
            modelo.objects.get_or_create(videojuego=instancia, **{campo: valor})

    def create(self, validated_data):
        categorias = validated_data.pop("categorias", [])
        generos = validated_data.pop("generos", [])
        with transaction.atomic():
            instancia = super().create(validated_data)
            self._sincronizar(VideojuegoCategoria, "categoria", instancia, categorias)
            self._sincronizar(VideojuegoGenero, "genero", instancia, generos)
        return instancia

    def update(self, instance, validated_data):
        categorias = validated_data.pop("categorias", None)
        generos = validated_data.pop("generos", None)
        with transaction.atomic():
            instancia = super().update(instance, validated_data)
            self._sincronizar(VideojuegoCategoria, "categoria", instancia, categorias)
            self._sincronizar(VideojuegoGenero, "genero", instancia, generos)
        return instancia


@extend_schema_field({"type": "array", "items": {"type": "integer"}, "minItems": 1})
class _RelacionadosRegistroField(_RelacionadosField):
    def to_internal_value(self, data):
        ids = serializers.ListField(
            child=serializers.IntegerField(), allow_empty=False,
        ).run_validation(data)
        return super().to_internal_value(ids)


class RegistroOfertaSerializer(OfertaVideojuegoSerializer):
    """Oferta anidada con plataforma activa y SKU único."""

    plataforma = serializers.PrimaryKeyRelatedField(
        queryset=Plataforma.objects.filter(activo=True),
        pk_field=serializers.IntegerField(),
    )
    stock = serializers.IntegerField(min_value=0, max_value=2_147_483_647, required=False)
    estado_publicacion = serializers.SlugRelatedField(
        slug_field="codigo",
        queryset=EstadoPublicacion.objects.all(),
        required=False,
        error_messages={
            "does_not_exist": "Estado de publicación inválido.",
            "invalid": "Estado de publicación inválido.",
        },
    )

    class Meta(OfertaVideojuegoSerializer.Meta):
        fields = OfertaResumenSerializer.Meta.fields
        read_only_fields = ("id",)


class RegistroIntegralVideojuegoSerializer(VideojuegoSerializer):
    """Alta atómica de un título con sus ofertas por plataforma.

    Reutiliza la validación y la sincronización de categorías/géneros de
    ``VideojuegoSerializer``. La lista ``ofertas`` es opcional: un título puede
    registrarse sin presentaciones comerciales. Toda la escritura ocurre dentro
    de una única transacción; si una oferta falla no queda la ficha parcial.
    """

    categoria = _PrimerRelacionadoField(
        queryset=Categoria.objects.filter(activo=True), related_name="categorias", required=False
    )
    categorias = _RelacionadosRegistroField(
        queryset=Categoria.objects.filter(activo=True), related_name="categorias", required=False
    )
    genero = _PrimerRelacionadoField(
        queryset=Genero.objects.filter(activo=True), related_name="generos", required=False
    )
    generos = _RelacionadosRegistroField(
        queryset=Genero.objects.filter(activo=True), related_name="generos", required=False
    )
    ofertas = serializers.ListField(
        child=RegistroOfertaSerializer(), required=False, min_length=1, write_only=True,
    )

    def validate(self, attrs):
        attrs = super().validate(attrs)
        ofertas = attrs.get("ofertas") or []

        plataformas = [oferta["plataforma"].pk for oferta in ofertas]
        if len(plataformas) != len(set(plataformas)):
            raise serializers.ValidationError(
                {
                    "ofertas": [
                        "No se puede repetir la misma plataforma en dos ofertas."
                    ]
                }
            )

        skus = [oferta["sku"] for oferta in ofertas]
        if len(skus) != len(set(skus)):
            raise serializers.ValidationError(
                {"ofertas": ["El SKU debe ser único entre las ofertas del registro."]}
            )

        return attrs

    def create(self, validated_data):
        ofertas = validated_data.pop("ofertas", [])
        with transaction.atomic():
            instancia = super().create(validated_data)
            for datos in ofertas:
                stock = datos.pop("stock", 0)
                oferta = OfertaVideojuego.objects.create(videojuego=instancia, **datos)
                if stock:
                    registrar_ajuste(
                        oferta, stock, usuario=self.context["request"].user, carga_inicial=True
                    )
        return instancia


class VideojuegoResumenSerializer(serializers.ModelSerializer):
    categoria = _PrimerRelacionadoField(
        queryset=Categoria.objects, related_name="categorias", read_only=True
    )
    categoria_nombre = serializers.SerializerMethodField()
    categorias = _RelacionadosField(
        queryset=Categoria.objects, related_name="categorias", read_only=True
    )
    genero = _PrimerRelacionadoField(
        queryset=Genero.objects, related_name="generos", read_only=True
    )
    genero_nombre = serializers.SerializerMethodField()
    generos = _RelacionadosField(
        queryset=Genero.objects, related_name="generos", read_only=True
    )

    class Meta:
        model = Videojuego
        fields = [
            "id",
            "titulo",
            "portada",
            "imagen_url",
            "categoria",
            "categoria_nombre",
            "categorias",
            "genero",
            "genero_nombre",
            "generos",
            "activo",
        ]

    @extend_schema_field(OpenApiTypes.STR)
    def get_categoria_nombre(self, obj):
        primero = _primero_por_nombre(obj.categorias)
        return primero.nombre if primero is not None else None

    @extend_schema_field(OpenApiTypes.STR)
    def get_genero_nombre(self, obj):
        primero = _primero_por_nombre(obj.generos)
        return primero.nombre if primero is not None else None


# ── Carrito y pedidos ────────────────────────────────────────────────────────

class OfertaEnDetalleSerializer(serializers.ModelSerializer):
    """Datos comerciales actuales de la oferta referenciada por una línea."""

    videojuego = VideojuegoResumenSerializer(read_only=True)
    plataforma_nombre = serializers.CharField(source="plataforma.nombre", read_only=True)

    class Meta:
        model = OfertaVideojuego
        fields = [
            "id",
            "videojuego",
            "plataforma",
            "plataforma_nombre",
            "sku",
            "precio_vigente",
            "stock",
            "estado_publicacion",
        ]


class DetallePedidoSerializer(serializers.ModelSerializer):
    subtotal = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    oferta_detalle = serializers.SerializerMethodField()

    class Meta:
        model = DetallePedido
        fields = [
            "id",
            "oferta",
            "oferta_detalle",
            "cantidad",
            "precio_unitario",
            "titulo_snapshot",
            "plataforma_snapshot",
            "sku_snapshot",
            "subtotal",
        ]
        read_only_fields = [
            "precio_unitario",
            "titulo_snapshot",
            "plataforma_snapshot",
        ]

    @extend_schema_field(OfertaEnDetalleSerializer)
    def get_oferta_detalle(self, obj):
        return OfertaEnDetalleSerializer(obj.oferta, context=self.context).data


class CarritoDetalleSerializer(DetallePedidoSerializer):
    """Línea del carrito con su disponibilidad actual frente al catálogo."""

    disponible = serializers.SerializerMethodField()
    motivo_no_disponible = serializers.SerializerMethodField()

    class Meta(DetallePedidoSerializer.Meta):
        fields = [*DetallePedidoSerializer.Meta.fields, "disponible", "motivo_no_disponible"]

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_disponible(self, obj):
        return motivo_indisponibilidad(obj) is None

    @extend_schema_field(OpenApiTypes.STR)
    def get_motivo_no_disponible(self, obj):
        return motivo_indisponibilidad(obj)


class _LimiteCantidadCarrito:
    """Comparte la validación del tope configurable de unidades por línea."""

    def validate_cantidad(self, value):
        limite = settings.CARRITO_MAX_CANTIDAD_POR_LINEA
        if value > limite:
            raise serializers.ValidationError(
                f"La cantidad máxima por línea es {limite}."
            )
        return value


class CartQuantityField(serializers.IntegerField):
    """Accept integer values and digit strings from form submissions."""

    def to_internal_value(self, data):
        if type(data) is not int and not (isinstance(data, str) and data.isascii() and data.isdigit()):
            self.fail("invalid")
        return super().to_internal_value(data)


class CarritoItemCreateSerializer(_LimiteCantidadCarrito, serializers.Serializer):
    oferta = serializers.PrimaryKeyRelatedField(queryset=OfertaVideojuego.objects.all())
    cantidad = CartQuantityField(min_value=1, default=1)


class CarritoItemUpdateSerializer(_LimiteCantidadCarrito, serializers.Serializer):
    cantidad = CartQuantityField(min_value=1)


class CarritoSerializer(serializers.ModelSerializer):
    detalles = CarritoDetalleSerializer(many=True, read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    total_items = serializers.SerializerMethodField()

    class Meta:
        model = Pedido
        fields = [
            "id",
            "estado",
            "total",
            "total_items",
            "detalles",
            "creado_en",
            "actualizado_en",
        ]

    @extend_schema_field(OpenApiTypes.INT)
    def get_total_items(self, obj):
        return sum(detalle.cantidad for detalle in obj.detalles.all())


class PagoResumenSerializer(serializers.ModelSerializer):
    """Intento de pago con la forma JSON histórica (``monto`` = ``importe``)."""

    monto = serializers.DecimalField(
        source="importe", max_digits=10, decimal_places=2, read_only=True
    )

    class Meta:
        model = IntentoPago
        fields = ["id", "monto", "estado", "referencia", "creado_en"]


class VentaResumenSerializer(serializers.ModelSerializer):
    class Meta:
        model = Venta
        fields = ["id", "total", "registrada_en"]


class PedidoSerializer(serializers.ModelSerializer):
    cliente = serializers.IntegerField(source="cliente_id", read_only=True)
    cliente_username = serializers.CharField(source="cliente.username", read_only=True)
    detalles = DetallePedidoSerializer(many=True, read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    puede_cancelar = serializers.BooleanField(read_only=True)
    pago = serializers.SerializerMethodField()
    intentos_pago = PagoResumenSerializer(many=True, read_only=True)
    venta = serializers.SerializerMethodField()

    class Meta:
        model = Pedido
        fields = [
            "id",
            "cliente",
            "cliente_username",
            "estado",
            "total",
            "puede_cancelar",
            "detalles",
            "pago",
            "intentos_pago",
            "venta",
            "creado_en",
            "actualizado_en",
        ]

    @extend_schema_field(PagoResumenSerializer)
    def get_pago(self, obj):
        # El viewset precarga el intento aprobado; fuera de él se usa la
        # propiedad de compatibilidad ``Pedido.pago``.
        aprobados = getattr(obj, "_intentos_aprobados", None)
        if aprobados is not None:
            pago = aprobados[0] if aprobados else None
        else:
            pago = getattr(obj, "pago", None)
        if pago is None:
            return None
        return PagoResumenSerializer(pago, context=self.context).data

    @extend_schema_field(VentaResumenSerializer)
    def get_venta(self, obj):
        venta = getattr(obj, "venta", None)
        if venta is None:
            return None
        return VentaResumenSerializer(venta, context=self.context).data


class PedidoEstadoSerializer(serializers.Serializer):
    """Transición de estado permitida a través de ``PATCH /pedidos/{id}/``."""

    estado = serializers.CharField()

    def validate_estado(self, value):
        if value not in codigos_estado_pedido():
            raise serializers.ValidationError(f'"{value}" no es una opción válida.')
        if value != "cancelado":
            raise serializers.ValidationError(
                "La única transición permitida por este endpoint es 'cancelado'."
            )
        return value


class TransicionPedidoSerializer(serializers.Serializer):
    """Cuerpo de ``POST /pedidos/{id}/transicion/`` (solo administradores)."""

    estado = serializers.CharField(required=True, allow_blank=False)
    observacion = serializers.CharField(
        required=False, allow_blank=True, default=""
    )

    def validate_estado(self, value):
        if value not in codigos_estado_pedido():
            raise serializers.ValidationError(f'"{value}" no es un estado válido.')
        return value


class HistorialEstadoPedidoSerializer(serializers.ModelSerializer):
    """Fila del historial; ``desde`` se calcula al ordenar el queryset."""

    desde = serializers.SerializerMethodField()
    hacia = serializers.CharField(source="estado_id", read_only=True)
    actor = serializers.SerializerMethodField()

    class Meta:
        model = HistorialEstadoPedido
        fields = ["desde", "hacia", "fecha", "observacion", "actor"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_desde(self, obj):
        return getattr(obj, "_estado_anterior", None)

    @extend_schema_field(
        {
            "type": "object",
            "properties": {
                "tipo": {"type": "string", "enum": ["sistema", "cliente", "administracion"]},
                "id": {"type": "integer"},
                "usuario": {"type": "string", "nullable": True},
            },
        }
    )
    def get_actor(self, obj):
        if obj.actor_id is None:
            return {"tipo": "sistema", "usuario": None}
        roles = getattr(obj.actor, "_roles_cargados", None)
        if roles is None:
            roles = list(obj.actor.roles.values_list("codigo", flat=True))
        es_gestion = (
            obj.actor.is_staff
            or getattr(obj.actor, "es_administrador", False)
            or "administrador" in roles
            or "soporte" in roles
        )
        tipo = "administracion" if es_gestion else "cliente"
        if self.context.get("actor_enmascarado"):
            return {"tipo": tipo, "usuario": None}
        return {"tipo": tipo, "id": obj.actor_id, "usuario": obj.actor.username}


# ── Pagos y ventas ───────────────────────────────────────────────────────────

class PagoSerializer(serializers.ModelSerializer):
    pedido = serializers.IntegerField(source="pedido_id", read_only=True)
    cliente = serializers.CharField(source="pedido.cliente.username", read_only=True)
    monto = serializers.DecimalField(
        source="importe", max_digits=10, decimal_places=2, read_only=True
    )

    class Meta:
        model = IntentoPago
        fields = [
            "id",
            "pedido",
            "cliente",
            "monto",
            "estado",
            "referencia",
            "creado_en",
        ]


class PagoCreateSerializer(serializers.Serializer):
    pedido = serializers.PrimaryKeyRelatedField(queryset=Pedido.objects.all())


class VentaSerializer(serializers.ModelSerializer):
    pedido = serializers.IntegerField(source="pedido_id", read_only=True)
    cliente = serializers.CharField(source="pedido.cliente.username", read_only=True)
    detalles = DetallePedidoSerializer(source="pedido.detalles", many=True, read_only=True)

    class Meta:
        model = Venta
        fields = [
            "id",
            "pedido",
            "cliente",
            "total",
            "detalles",
            "registrada_en",
        ]


# ── Cuentas ──────────────────────────────────────────────────────────────────

class RolSerializer(serializers.ModelSerializer):
    """``nombre`` conserva el texto histórico del contrato v1.

    La semilla puede tener etiquetas visibles con otra capitalización; el
    código estable es el que la API expuso siempre como ``nombre``.
    """

    nombre = serializers.SerializerMethodField()
    etiqueta = serializers.CharField(source="nombre", read_only=True)
    es_base = serializers.SerializerMethodField()
    tiene_usuarios = serializers.BooleanField(read_only=True)

    class Meta:
        model = Rol
        fields = ["id", "codigo", "nombre", "etiqueta", "descripcion", "activo", "es_base", "tiene_usuarios"]

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_es_base(self, obj):
        from .cuentas_service import ROLES_BASE
        return obj.codigo in ROLES_BASE

    @extend_schema_field(OpenApiTypes.STR)
    def get_nombre(self, obj):
        return obj.codigo or obj.nombre


class UsuarioSerializer(serializers.ModelSerializer):
    # ``rol``/``rol_nombre`` son los campos históricos: exponen el primero por
    # nombre y el código estable, respectivamente. ``roles`` es la lista nueva.
    rol = _PrimerRelacionadoField(
        queryset=Rol.objects, related_name="roles", read_only=True
    )
    rol_nombre = serializers.SerializerMethodField()
    roles = _RelacionadosField(
        queryset=Rol.objects, related_name="roles", read_only=True
    )

    class Meta:
        model = Usuario
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "telefono",
            "direccion",
            "rol",
            "rol_nombre",
            "roles",
            "is_active",
            "is_staff",
            "date_joined",
        ]
        read_only_fields = fields

    @extend_schema_field(OpenApiTypes.STR)
    def get_rol_nombre(self, obj):
        primero = _primero_por_nombre(obj.roles)
        return primero.codigo if primero is not None else None


class UsuarioAdminCreateSerializer(serializers.ModelSerializer):
    """Alta de usuarios internos con contraseña y uno o más roles."""

    password = serializers.CharField(write_only=True, trim_whitespace=False)
    password_confirm = serializers.CharField(write_only=True, trim_whitespace=False)
    roles = serializers.PrimaryKeyRelatedField(
        queryset=Rol.objects.all(), many=True, required=False
    )
    rol = serializers.PrimaryKeyRelatedField(
        queryset=Rol.objects.all(), required=False, write_only=True
    )

    class Meta:
        model = Usuario
        fields = [
            "username",
            "email",
            "first_name",
            "last_name",
            "telefono",
            "direccion",
            "roles",
            "rol",
            "password",
            "password_confirm",
        ]
        extra_kwargs = {
            "username": {"validators": []},
            "first_name": {"required": False},
            "last_name": {"required": False},
            "telefono": {"required": False},
            "direccion": {"required": False},
        }

    def validate_username(self, value):
        if Usuario.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("Ya existe un usuario con ese nombre.")
        return value

    def validate_email(self, value):
        if Usuario.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "Ya existe una cuenta con ese correo electrónico."
            )
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError(
                {"password_confirm": "Las contraseñas no coinciden."}
            )

        if "roles" in attrs and "rol" in attrs:
            raise serializers.ValidationError(
                {"roles": "Usa 'roles' o 'rol', pero no ambos."}
            )
        if "rol" in attrs:
            attrs["roles"] = [attrs.pop("rol")]
        if not attrs.get("roles"):
            raise serializers.ValidationError(
                {"roles": "Debe asignar al menos un rol."}
            )

        candidato = Usuario(
            username=attrs.get("username", ""),
            email=attrs.get("email", ""),
            first_name=attrs.get("first_name", ""),
            last_name=attrs.get("last_name", ""),
        )
        try:
            password_validation.validate_password(attrs["password"], candidato)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(
                {"password": list(exc.messages)}
            ) from exc
        return attrs


class UsuarioAdminUpdateSerializer(serializers.ModelSerializer):
    """Edición administrativa de datos, roles y estado (``is_active``)."""

    roles = serializers.PrimaryKeyRelatedField(
        queryset=Rol.objects.all(), many=True, required=False
    )
    rol = serializers.PrimaryKeyRelatedField(
        queryset=Rol.objects.all(), required=False, write_only=True
    )

    class Meta:
        model = Usuario
        fields = [
            "username",
            "email",
            "first_name",
            "last_name",
            "telefono",
            "direccion",
            "is_active",
            "roles",
            "rol",
        ]
        extra_kwargs = {
            "username": {"validators": [], "required": False},
            "email": {"required": False},
        }

    def validate_username(self, value):
        if (
            Usuario.objects.filter(username__iexact=value)
            .exclude(pk=self.instance.pk)
            .exists()
        ):
            raise serializers.ValidationError("Ya existe un usuario con ese nombre.")
        return value

    def validate_email(self, value):
        if (
            Usuario.objects.filter(email__iexact=value)
            .exclude(pk=self.instance.pk)
            .exists()
        ):
            raise serializers.ValidationError(
                "Ya existe una cuenta con ese correo electrónico."
            )
        return value

    def validate(self, attrs):
        if "roles" in attrs and "rol" in attrs:
            raise serializers.ValidationError(
                {"roles": "Usa 'roles' o 'rol', pero no ambos."}
            )
        if "rol" in attrs:
            attrs["roles"] = [attrs.pop("rol")]
        if "roles" in attrs and not attrs["roles"]:
            raise serializers.ValidationError(
                {"roles": "Debe asignar al menos un rol."}
            )
        return attrs


class RolAdminSerializer(serializers.ModelSerializer):
    """Escritura administrativa del catálogo de roles."""

    class Meta:
        model = Rol
        fields = ["id", "codigo", "nombre", "descripcion", "activo"]
        extra_kwargs = {
            "codigo": {"validators": []},
            "descripcion": {"required": False},
            "activo": {"required": False},
        }

    def validate_codigo(self, value):
        codigo = value.strip().lower()
        if not re.fullmatch(r"[a-z][a-z0-9_]*", codigo):
            raise serializers.ValidationError(
                "El código debe empezar por una letra y usar solo letras "
                "minúsculas, números y guiones bajos."
            )
        return codigo

    def validate_nombre(self, value):
        nombre = value.strip()
        if not nombre:
            raise serializers.ValidationError("El nombre no puede estar vacío.")
        return nombre

    def validate(self, attrs):
        codigo = attrs.get("codigo", getattr(self.instance, "codigo", None))
        nombre = attrs.get("nombre", getattr(self.instance, "nombre", None))
        existentes = Rol.objects.all()
        if self.instance is not None:
            existentes = existentes.exclude(pk=self.instance.pk)
        if codigo and existentes.filter(codigo__iexact=codigo).exists():
            raise serializers.ValidationError(
                {"codigo": "Ya existe un rol con ese código."}
            )
        if nombre and existentes.filter(nombre__iexact=nombre).exists():
            raise serializers.ValidationError(
                {"nombre": "Ya existe un rol con ese nombre."}
            )
        return attrs


class AuditoriaCuentaSerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(source="actor.username", read_only=True)
    usuario_username = serializers.CharField(
        source="usuario_afectado.username", read_only=True
    )
    accion_nombre = serializers.CharField(source="get_accion_display", read_only=True)

    class Meta:
        model = AuditoriaCuenta
        fields = [
            "id",
            "accion",
            "accion_nombre",
            "actor",
            "actor_username",
            "usuario_afectado",
            "usuario_username",
            "detalles",
            "direccion_ip",
            "fecha_hora",
        ]
        read_only_fields = fields


class PerfilSerializer(serializers.ModelSerializer):
    rol = _PrimerRelacionadoField(
        queryset=Rol.objects, related_name="roles", read_only=True
    )
    rol_nombre = serializers.SerializerMethodField()
    roles = _RelacionadosField(
        queryset=Rol.objects, related_name="roles", read_only=True
    )

    class Meta:
        model = Usuario
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "telefono",
            "direccion",
            "foto",
            "rol",
            "rol_nombre",
            "roles",
            "date_joined",
        ]
        read_only_fields = ["id", "username", "rol", "rol_nombre", "roles", "date_joined"]

    @extend_schema_field(OpenApiTypes.STR)
    def get_rol_nombre(self, obj):
        primero = _primero_por_nombre(obj.roles)
        return primero.codigo if primero is not None else None

    def validate_email(self, value):
        if not value:
            return value
        usuarios = Usuario.objects.filter(email__iexact=value).exclude(pk=self.instance.pk)
        if usuarios.exists():
            raise serializers.ValidationError(
                "Ya existe una cuenta con ese correo electrónico."
            )
        return value


class RegistroSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(required=True)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    password_confirm = serializers.CharField(write_only=True, trim_whitespace=False)

    class Meta:
        model = Usuario
        fields = [
            "username",
            "email",
            "first_name",
            "last_name",
            "telefono",
            "direccion",
            "password",
            "password_confirm",
        ]
        extra_kwargs = {
            # La unicidad se valida con un mensaje propio en validate_username.
            "username": {"validators": []},
        }

    def validate_username(self, value):
        if Usuario.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("Ya existe un usuario con ese nombre.")
        return value

    def validate_email(self, value):
        if Usuario.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "Ya existe una cuenta con ese correo electrónico."
            )
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["password_confirm"]:
            raise serializers.ValidationError(
                {"password_confirm": "Las contraseñas no coinciden."}
            )
        usuario = Usuario(
            username=attrs.get("username"),
            email=attrs.get("email"),
            first_name=attrs.get("first_name", ""),
            last_name=attrs.get("last_name", ""),
        )
        try:
            password_validation.validate_password(attrs["password"], usuario)
        except Exception as exc:
            raise serializers.ValidationError({"password": list(exc.messages)}) from exc
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        validated_data.pop("password_confirm")
        password = validated_data.pop("password")
        rol_cliente, _ = Rol.objects.get_or_create(
            codigo="cliente", defaults={"nombre": "cliente"}
        )
        usuario = Usuario(**validated_data)
        usuario.set_password(password)
        usuario.save()
        usuario.roles.add(rol_cliente)
        return usuario


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)


class CambioPasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password_confirm = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_old_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("La contraseña actual es incorrecta.")
        return value

    def validate(self, attrs):
        if attrs["new_password"] != attrs["new_password_confirm"]:
            raise serializers.ValidationError(
                {"new_password_confirm": "Las contraseñas nuevas no coinciden."}
            )
        try:
            password_validation.validate_password(
                attrs["new_password"], self.context["request"].user
            )
        except Exception as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)}) from exc
        return attrs


# ── Soporte ──────────────────────────────────────────────────────────────────

class ContactoSerializer(serializers.ModelSerializer):
    # Los usuarios autenticados pueden omitir nombre/email: se completan con
    # los datos de su cuenta. Para visitantes se validan en ``validate``.
    nombre = serializers.CharField(max_length=150, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)
    asunto = serializers.CharField(max_length=200, required=False, allow_blank=True)

    class Meta:
        model = Contacto
        fields = [
            "id",
            "nombre",
            "email",
            "telefono",
            "asunto",
            "mensaje",
            "usuario",
            "creado_en",
            "atendido",
        ]
        read_only_fields = ["id", "usuario", "creado_en"]

    def validate(self, attrs):
        request = self.context.get("request")
        usuario = getattr(request, "user", None)
        autenticado = bool(usuario and usuario.is_authenticated)

        nombre = attrs.get("nombre", getattr(self.instance, "nombre", ""))
        email = attrs.get("email", getattr(self.instance, "email", ""))
        asunto = attrs.get("asunto", getattr(self.instance, "asunto", ""))

        errores = {}
        if not nombre:
            errores["nombre"] = "El nombre es obligatorio."
        if not email:
            errores["email"] = "El correo electrónico es obligatorio."
        if not asunto:
            errores["asunto"] = "El asunto es obligatorio."
        if errores and not autenticado:
            raise serializers.ValidationError(errores)
        return attrs


class SolicitudInformacionSerializer(serializers.Serializer):
    nombre = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    telefono = serializers.CharField(max_length=20, required=False, allow_blank=True)


# ── Inventario (AZ-S2-BE-03) ─────────────────────────────────────────────────

# ── Merchandising dinámico (AZ-S3-BE-01) ─────────────────────────────────────


class MerchandisingPeriodoSerializer(serializers.Serializer):
    dias = serializers.IntegerField()
    desde = serializers.DateField()
    hasta = serializers.DateField()


class MerchandisingPesosSerializer(serializers.Serializer):
    unidades = serializers.FloatField()
    ingresos = serializers.FloatField()
    disponibilidad = serializers.FloatField()
    rendimiento = serializers.FloatField()


class MerchandisingRotacionSerializer(serializers.Serializer):
    semilla = serializers.IntegerField()
    ventana_segundos = serializers.IntegerField()


class MerchandisingVideojuegoSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    titulo = serializers.CharField()
    imagen_url = serializers.CharField(allow_blank=True)
    portada = serializers.CharField(allow_null=True, required=False)


class MerchandisingOfertaInfoSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    plataforma = serializers.IntegerField()
    plataforma_nombre = serializers.CharField()
    sku = serializers.CharField()
    precio_base = serializers.DecimalField(max_digits=10, decimal_places=2)
    stock = serializers.IntegerField()


class MerchandisingComponentesSerializer(serializers.Serializer):
    unidades = serializers.FloatField()
    ingresos = serializers.FloatField()
    disponibilidad = serializers.FloatField()
    rendimiento = serializers.FloatField()


class MerchandisingMetricaOfertaSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    plataforma = serializers.IntegerField()
    plataforma_nombre = serializers.CharField()
    unidades_vendidas = serializers.IntegerField()
    ingresos = serializers.DecimalField(max_digits=12, decimal_places=2)
    stock = serializers.IntegerField()


class MerchandisingMetricasSerializer(serializers.Serializer):
    unidades_vendidas = serializers.IntegerField()
    ingresos = serializers.DecimalField(max_digits=12, decimal_places=2)
    stock_total = serializers.IntegerField()
    ofertas_disponibles = serializers.IntegerField()
    ofertas = MerchandisingMetricaOfertaSerializer(many=True)


class MerchandisingPromocionSerializer(serializers.Serializer):
    precio_base = serializers.DecimalField(max_digits=10, decimal_places=2)
    descuento_porcentaje = serializers.DecimalField(max_digits=5, decimal_places=2)
    precio_promocional = serializers.DecimalField(max_digits=10, decimal_places=2)


class MerchandisingItemSerializer(serializers.Serializer):
    tipo = serializers.ChoiceField(choices=["destacado", "oferta"])
    videojuego = MerchandisingVideojuegoSerializer()
    oferta = MerchandisingOfertaInfoSerializer()
    puntuacion = serializers.FloatField()
    componentes = MerchandisingComponentesSerializer()
    metricas = MerchandisingMetricasSerializer()
    promocion = MerchandisingPromocionSerializer(allow_null=True, required=False)
    motivo = serializers.CharField()


class MerchandisingSeleccionSerializer(serializers.Serializer):
    periodo = MerchandisingPeriodoSerializer()
    pesos = MerchandisingPesosSerializer()
    rotacion = MerchandisingRotacionSerializer()
    total_candidatos = serializers.IntegerField()
    destacados = MerchandisingItemSerializer(many=True)
    ofertas = MerchandisingItemSerializer(many=True)


class MerchandisingQuerySerializer(serializers.Serializer):
    """Parametros publicos del motor; se acotan a la configuracion vigente."""

    rotacion = serializers.CharField(
        required=False,
        allow_blank=False,
        max_length=100,
        help_text="Semilla para reproducir una seleccion concreta.",
    )
    periodo_dias = serializers.IntegerField(required=False, min_value=1)
    limite_destacados = serializers.IntegerField(required=False, min_value=0)
    limite_ofertas = serializers.IntegerField(required=False, min_value=0)

    def validate(self, attrs):
        from catalogo.merchandising import ConfiguracionMerchandising

        config = ConfiguracionMerchandising.desde_settings()
        if (
            attrs.get("periodo_dias") is not None
            and attrs["periodo_dias"] > config.periodo_dias_max
        ):
            raise serializers.ValidationError(
                {
                    "periodo_dias": (
                        f"El periodo maximo es {config.periodo_dias_max} dias."
                    )
                }
            )
        for campo in ("limite_destacados", "limite_ofertas"):
            if (
                attrs.get(campo) is not None
                and attrs[campo] > config.tope_seleccion
            ):
                raise serializers.ValidationError(
                    {campo: f"El maximo es {config.tope_seleccion}."}
                )
        return attrs


class EscaparateQuerySerializer(MerchandisingQuerySerializer):
    """Parametros del escaparate; hereda limites del motor de merchandising."""

    limite_novedades = serializers.IntegerField(
        required=False,
        min_value=0,
        help_text="Cantidad maxima de novedades a devolver (maximo 20).",
    )

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if (
            attrs.get("limite_novedades") is not None
            and attrs["limite_novedades"] > 20
        ):
            raise serializers.ValidationError(
                {"limite_novedades": "El maximo es 20."}
            )
        return attrs


class EscaparateCriteriosNovedadesSerializer(serializers.Serializer):
    orden = serializers.ListField(child=serializers.CharField())
    filtros = serializers.ListField(child=serializers.CharField())


class EscaparateCacheSerializer(serializers.Serializer):
    clave = serializers.CharField()
    ttl_segundos = serializers.IntegerField()
    estrategia = serializers.CharField()


class EscaparateMetaSerializer(serializers.Serializer):
    periodo = MerchandisingPeriodoSerializer()
    rotacion = MerchandisingRotacionSerializer()
    total_candidatos = serializers.IntegerField()
    criterios_novedades = EscaparateCriteriosNovedadesSerializer()
    cache = EscaparateCacheSerializer()


class EscaparatePromocionSerializer(serializers.Serializer):
    motivo = serializers.CharField()
    precio_base = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    precio_promocional = serializers.DecimalField(max_digits=10, decimal_places=2, required=False)
    descuento_porcentaje = serializers.DecimalField(max_digits=5, decimal_places=2, required=False)


class EscaparateSeleccionadoSerializer(VideojuegoSerializer):
    promocion = EscaparatePromocionSerializer(read_only=True)
    motivo_merchandising = serializers.CharField(read_only=True)

    class Meta(VideojuegoSerializer.Meta):
        fields = [*VideojuegoSerializer.Meta.fields, "promocion", "motivo_merchandising"]


class EscaparateRespuestaSerializer(serializers.Serializer):
    destacados = EscaparateSeleccionadoSerializer(many=True)
    ofertas = EscaparateSeleccionadoSerializer(many=True)
    novedades = VideojuegoSerializer(many=True)
    meta = EscaparateMetaSerializer()

class MovimientoInventarioSerializer(serializers.ModelSerializer):
    """Movimiento del libro mayor; nunca se escribe desde la API."""

    tipo = serializers.CharField(source="tipo_movimiento.codigo", read_only=True)
    motivo = serializers.SerializerMethodField()
    usuario = serializers.SerializerMethodField()
    oferta_sku = serializers.CharField(source="oferta.sku", read_only=True)
    pedido = serializers.SerializerMethodField()

    class Meta:
        model = MovimientoInventarioOfertaVideojuego
        fields = [
            "id",
            "oferta",
            "oferta_sku",
            "tipo",
            "motivo",
            "cantidad",
            "unidad",
            "saldo_anterior",
            "saldo_posterior",
            "fecha_hora",
            "usuario",
            "usuario_responsable",
            "detalle_pedido",
            "pedido",
            "observacion",
            "clave_idempotencia",
        ]
        read_only_fields = fields

    @extend_schema_field(OpenApiTypes.STR)
    def get_motivo(self, obj):
        return obj.motivo.codigo if obj.motivo_id else None

    @extend_schema_field(OpenApiTypes.STR)
    def get_usuario(self, obj):
        return obj.usuario_responsable.username if obj.usuario_responsable_id else None

    @extend_schema_field(OpenApiTypes.INT)
    def get_pedido(self, obj):
        return obj.detalle_pedido.pedido_id if obj.detalle_pedido_id else None


class AjusteInventarioSerializer(serializers.Serializer):
    """Cuerpo de ``POST /inventario/ajustes/``."""

    oferta = serializers.PrimaryKeyRelatedField(queryset=OfertaVideojuego.objects.all())
    cantidad = serializers.IntegerField()
    motivo = serializers.SlugRelatedField(
        slug_field="codigo",
        queryset=MotivoMovimientoInventario.objects.filter(activo=True),
        error_messages={
            "does_not_exist": "El motivo no existe o no está activo.",
            "incorrect_type": "El motivo debe ser su código (p. ej. AJUSTE_FISICO).",
        },
    )
    nota = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_cantidad(self, valor):
        if valor == 0:
            raise serializers.ValidationError("La cantidad debe ser distinta de cero.")
        return valor
