"""Reportes de administración expuestos como recursos JSON de solo lectura."""
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db.models import (
    Count,
    DecimalField,
    F,
    IntegerField,
    OuterRef,
    Q,
    Subquery,
    Sum,
    Value,
)
from django.db.models.functions import Coalesce
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.generics import GenericAPIView

from catalogo.models import (
    Categoria,
    Genero,
    OfertaVideojuego,
    Plataforma,
    Videojuego,
)
from pagos.models import Venta
from pedidos.models import DetallePedido, Pedido
from reportes.views import UMBRAL_BAJO_STOCK
from ..models import AuditoriaAdministrativa

from ..exceptions import respuesta_exitosa
from ..pagination import StandardResultsSetPagination
from ..permissions import TieneRolReporte, TieneRolReporteInventario
from ..schema import EJEMPLO_ERROR_400, EJEMPLO_ERROR_403, envelope_reporte, errores
from ..serializers import OfertaVideojuegoSerializer, VentaSerializer

_OFERTAS = {"type": "array", "items": {"$ref": "#/components/schemas/OfertaVideojuego"}}
_VENTAS = {"type": "array", "items": {"$ref": "#/components/schemas/Venta"}}
_RESPUESTA_DASHBOARD = envelope_reporte(
    {
        "type": "object",
        "required": [
            "resumen", "usuarios", "catalogo", "agotados", "bajo_stock",
            "actividad_reciente",
        ],
        "properties": {
            "resumen": {
                "type": "object",
                "properties": {
                    "total_ventas": {"type": "string", "example": "1234.50"},
                    "num_pedidos_pagados": {"type": "integer"},
                    "conteo_pendiente": {"type": "integer"},
                    "conteo_pagado": {"type": "integer"},
                    "conteo_cancelado": {"type": "integer"},
                    "umbral_bajo_stock": {"type": "integer"},
                    "num_ventas_confirmadas": {"type": "integer"},
                    "total_ventas_periodo": {"type": "string", "example": "1234.50"},
                    "num_ventas_periodo": {"type": "integer"},
                    "desde": {"type": "string", "format": "date"},
                    "hasta": {"type": "string", "format": "date"},
                    "zona_horaria": {"type": "string", "example": "America/Bogota"},
                },
            },
            "usuarios": {
                "type": "object",
                "required": ["total", "activos", "inactivos", "nuevos_periodo"],
                "properties": {
                    "total": {"type": "integer"},
                    "activos": {"type": "integer"},
                    "inactivos": {"type": "integer"},
                    "nuevos_periodo": {"type": "integer"},
                },
            },
            "catalogo": {
                "type": "object",
                "required": [
                    "videojuegos_activos", "ofertas_publicadas", "ofertas_disponibles",
                    "ofertas_agotadas", "ofertas_bajo_stock",
                ],
                "properties": {
                    "videojuegos_activos": {"type": "integer"},
                    "ofertas_publicadas": {"type": "integer"},
                    "ofertas_disponibles": {"type": "integer"},
                    "ofertas_agotadas": {"type": "integer"},
                    "ofertas_bajo_stock": {"type": "integer"},
                    "umbral_bajo_stock": {"type": "integer"},
                },
            },
            "agotados": _OFERTAS,
            "bajo_stock": _OFERTAS,
            "actividad_reciente": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "id": {"type": "integer"},
                        "actor_id": {"type": "integer", "nullable": True},
                        "accion": {"type": "string"},
                        "tipo_recurso": {"type": "string"},
                        "recurso_id": {"type": "string"},
                        "fecha_hora": {"type": "string", "format": "date-time"},
                        "resultado": {"type": "string", "enum": ["exito", "fallo"]},
                    },
                },
            },
        },
    }
)
def _respuesta_listado(items):
    return envelope_reporte(
        {
            "type": "object",
            "required": ["resultados", "resumen"],
            "properties": {
                "resultados": items,
                "resumen": {"type": "object", "additionalProperties": True},
            },
        }
    )


_EJEMPLOS_ERROR = {
    400: (EJEMPLO_ERROR_400,),
    403: (EJEMPLO_ERROR_403,),
}


def _ofertas_catalogo():
    return OfertaVideojuego.objects.select_related(
        "videojuego", "plataforma", "estado_publicacion"
    ).prefetch_related("videojuego__categorias", "videojuego__generos")


def _monto(valor) -> str:
    """Normaliza importes a dos decimales en las respuestas JSON."""
    return f"{valor:.2f}"


def _rango_temporal_local(desde, hasta):
    """Convierte fechas inclusivas al intervalo aware semiabierto del proyecto."""
    zona = timezone.get_current_timezone()
    inicio = timezone.make_aware(datetime.combine(desde, time.min), zona)
    fin_exclusivo = timezone.make_aware(
        datetime.combine(hasta + timedelta(days=1), time.min), zona
    )
    return inicio, fin_exclusivo


class DashboardQuerySerializer(serializers.Serializer):
    desde = serializers.DateField(required=False)
    hasta = serializers.DateField(required=False)
    limite_actividad = serializers.IntegerField(
        required=False, min_value=0, max_value=20, default=10
    )

    def validate(self, attrs):
        hoy = timezone.localdate()
        hasta = attrs.get("hasta") or hoy
        desde = attrs.get("desde") or hasta - timedelta(days=29)
        if hasta > hoy:
            raise serializers.ValidationError(
                {"hasta": "La fecha final no puede estar en el futuro."}
            )
        if desde > hasta:
            raise serializers.ValidationError(
                {"hasta": "La fecha final no puede ser anterior a la inicial."}
            )
        if (hasta - desde).days > 365:
            raise serializers.ValidationError(
                {"hasta": "El periodo no puede superar 366 días."}
            )
        attrs["desde"] = desde
        attrs["hasta"] = hasta
        return attrs


class ReporteBaseView(GenericAPIView):
    permission_classes = [TieneRolReporte]
    pagination_class = StandardResultsSetPagination

    def _paginar(self, queryset, serializer_class, **extra):
        pagina = self.paginate_queryset(queryset)
        if pagina is None:
            resultados = serializer_class(
                queryset, many=True, context=self.get_serializer_context()
            ).data
            return respuesta_exitosa({"resultados": resultados, **extra})

        resultados = serializer_class(
            pagina, many=True, context=self.get_serializer_context()
        ).data
        paginador = self.paginator
        return respuesta_exitosa(
            {"resultados": resultados, **extra},
            pagination=paginador.metadatos(),
        )


@extend_schema(
    tags=["reportes"],
    summary="Panel de resumen",
    description=(
        "Resumen aditivo de ventas confirmadas, pedidos, usuarios, catálogo e "
        "inventario, con una muestra limitada de actividad administrativa. "
        "`desde`/`hasta` filtran ventas y altas de usuarios; por defecto cubren "
        "los últimos 30 días y admiten un máximo de 366 días inclusivos. "
        "`limite_actividad` acepta de 0 a 20 (por defecto 10). Requiere rol de reportes."
    ),
    request=None,
    parameters=[DashboardQuerySerializer],
    responses={200: _RESPUESTA_DASHBOARD, **errores(401, 403, ejemplos=_EJEMPLOS_ERROR)},
)
class DashboardView(ReporteBaseView):
    serializer_class = OfertaVideojuegoSerializer

    def get(self, request):
        params = DashboardQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        datos = params.validated_data
        desde, hasta = datos["desde"], datos["hasta"]
        inicio_periodo, fin_periodo = _rango_temporal_local(desde, hasta)

        estados = Pedido.objects.aggregate(
            total=Count("pk"),
            pendiente=Count("pk", filter=Q(estado_id="pendiente")),
            pagado=Count("pk", filter=Q(estado_id="pagado")),
            confirmado=Count("pk", filter=Q(estado_id="confirmado")),
            cancelado=Count("pk", filter=Q(estado_id="cancelado")),
        )
        # Una venta solo es confirmada si el pedido llegó a un estado final de
        # éxito; ventas conservadas en pedidos pendientes/cancelados se excluyen.
        ventas_confirmadas = Venta.objects.filter(
            pedido__estado_id__in=("pagado", "confirmado")
        )
        periodo = Q(
            registrada_en__gte=inicio_periodo,
            registrada_en__lt=fin_periodo,
        )
        ventas = ventas_confirmadas.aggregate(
            monto_total=Coalesce(
                Sum("total"),
                Value(Decimal("0.00")),
                output_field=DecimalField(max_digits=12, decimal_places=2),
            ),
            cantidad=Count("pk"),
            monto_periodo=Coalesce(
                Sum("total", filter=periodo),
                Value(Decimal("0.00")),
                output_field=DecimalField(max_digits=12, decimal_places=2),
            ),
            cantidad_periodo=Count("pk", filter=periodo),
        )

        modelo_usuario = get_user_model()
        usuarios = modelo_usuario.objects.aggregate(
            total=Count("pk"),
            activos=Count("pk", filter=Q(is_active=True)),
            inactivos=Count("pk", filter=Q(is_active=False)),
            nuevos_periodo=Count(
                "pk",
                filter=Q(
                    date_joined__gte=inicio_periodo,
                    date_joined__lt=fin_periodo,
                ),
            ),
        )

        ofertas_publicadas = Q(estado_publicacion_id="publicado")
        ofertas_vendibles = ofertas_publicadas & Q(videojuego__activo=True)
        catalogo = OfertaVideojuego.objects.aggregate(
            ofertas_publicadas=Count("pk", filter=ofertas_publicadas),
            ofertas_disponibles=Count(
                "pk", filter=ofertas_vendibles & Q(stock__gt=0)
            ),
            ofertas_agotadas=Count(
                "pk", filter=ofertas_vendibles & Q(stock=0)
            ),
            ofertas_bajo_stock=Count(
                "pk",
                filter=ofertas_vendibles
                & Q(stock__gt=0, stock__lte=UMBRAL_BAJO_STOCK),
            ),
        )
        catalogo["videojuegos_activos"] = Videojuego.objects.filter(activo=True).count()
        catalogo["umbral_bajo_stock"] = UMBRAL_BAJO_STOCK

        ofertas = _ofertas_catalogo()
        agotados = ofertas.publicadas().filter(stock=0, videojuego__activo=True)
        bajo_stock = ofertas.publicadas().filter(
            stock__gt=0, stock__lte=UMBRAL_BAJO_STOCK, videojuego__activo=True
        )

        return respuesta_exitosa(
            {
                "resumen": {
                    "total_ventas": _monto(ventas["monto_total"]),
                    "num_ventas_confirmadas": ventas["cantidad"],
                    "total_ventas_periodo": _monto(ventas["monto_periodo"]),
                    "num_ventas_periodo": ventas["cantidad_periodo"],
                    "num_pedidos_pagados": estados["confirmado"] + estados["pagado"],
                    "num_pedidos_confirmados": estados["confirmado"] + estados["pagado"],
                    "total_pedidos": estados["total"],
                    "conteo_pendiente": estados["pendiente"],
                    "conteo_pagado": estados["pagado"],
                    "conteo_confirmado": estados["confirmado"],
                    "conteo_cancelado": estados["cancelado"],
                    "umbral_bajo_stock": UMBRAL_BAJO_STOCK,
                    "desde": desde,
                    "hasta": hasta,
                    "zona_horaria": timezone.get_current_timezone_name(),
                },
                "usuarios": usuarios,
                "catalogo": catalogo,
                "agotados": OfertaVideojuegoSerializer(
                    agotados, many=True, context={"request": request}
                ).data,
                "bajo_stock": OfertaVideojuegoSerializer(
                    bajo_stock, many=True, context={"request": request}
                ).data,
                "actividad_reciente": list(
                    AuditoriaAdministrativa.objects.order_by("-fecha_hora", "-pk")
                    .values(
                        "id", "actor_id", "accion", "tipo_recurso", "recurso_id",
                        "fecha_hora", "resultado",
                    )[: datos["limite_actividad"]]
                ),
            }
        )


class ReporteVentasQuerySerializer(serializers.Serializer):
    desde = serializers.DateField(required=False)
    hasta = serializers.DateField(required=False)
    cliente = serializers.IntegerField(required=False, min_value=1)

    def validate(self, attrs):
        desde, hasta = attrs.get("desde"), attrs.get("hasta")
        if desde and hasta and desde > hasta:
            raise serializers.ValidationError(
                {"hasta": "La fecha final no puede ser anterior a la inicial."}
            )
        return attrs


@extend_schema(
    tags=["reportes"],
    summary="Reporte de ventas",
    description=(
        "Ventas vigentes paginadas con resumen del periodo. Filtros `desde`, "
        "`hasta` (YYYY-MM-DD) y `cliente`. Requiere rol de reportes."
    ),
    request=None,
    parameters=[ReporteVentasQuerySerializer],
    responses={
        200: _respuesta_listado(_VENTAS),
        **errores(400, 401, 403, ejemplos=_EJEMPLOS_ERROR),
    },
)
class ReporteVentasView(ReporteBaseView):
    serializer_class = VentaSerializer

    def get(self, request):
        params = ReporteVentasQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        datos = params.validated_data

        ventas = Venta.objects.exclude(
            pedido__estado_id="cancelado"
        ).select_related("pedido", "pedido__cliente").prefetch_related(
            "pedido__detalles__oferta__videojuego",
            "pedido__detalles__oferta__plataforma",
            "pedido__detalles__oferta__estado_publicacion",
        )
        if datos.get("desde"):
            ventas = ventas.filter(registrada_en__date__gte=datos["desde"])
        if datos.get("hasta"):
            ventas = ventas.filter(registrada_en__date__lte=datos["hasta"])
        if datos.get("cliente"):
            ventas = ventas.filter(pedido__cliente_id=datos["cliente"])

        total_periodo = ventas.aggregate(suma=Sum("total"))["suma"] or 0
        return self._paginar(
            ventas.order_by("-registrada_en"),
            VentaSerializer,
            resumen={
                "total_periodo": _monto(total_periodo),
                "cantidad_ventas": ventas.count(),
                "desde": datos.get("desde"),
                "hasta": datos.get("hasta"),
            },
        )


class ReporteInventarioQuerySerializer(serializers.Serializer):
    filtro = serializers.ChoiceField(
        choices=["todos", "agotados", "bajo_stock", "disponibles", "inactivas"],
        default="todos",
    )


@extend_schema(
    tags=["reportes"],
    summary="Reporte de inventario",
    description=(
        "Ofertas paginadas filtradas por `filtro` (todos, agotados, bajo_stock, "
        "disponibles o inactivas), con totales de stock. Requiere rol de "
        "reportes de inventario."
    ),
    request=None,
    parameters=[ReporteInventarioQuerySerializer],
    responses={
        200: _respuesta_listado(_OFERTAS),
        **errores(400, 401, 403, ejemplos=_EJEMPLOS_ERROR),
    },
)
class ReporteInventarioView(ReporteBaseView):
    permission_classes = [TieneRolReporteInventario]
    serializer_class = OfertaVideojuegoSerializer

    def get(self, request):
        params = ReporteInventarioQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        filtro = params.validated_data["filtro"]

        ofertas = _ofertas_catalogo().order_by("videojuego__titulo", "plataforma__nombre")
        if filtro == "agotados":
            ofertas = ofertas.publicadas().filter(stock=0, videojuego__activo=True)
        elif filtro == "bajo_stock":
            ofertas = ofertas.publicadas().filter(
                stock__gt=0, stock__lte=UMBRAL_BAJO_STOCK, videojuego__activo=True
            )
        elif filtro == "disponibles":
            ofertas = ofertas.publicadas().filter(
                stock__gt=UMBRAL_BAJO_STOCK, videojuego__activo=True
            )
        elif filtro == "inactivas":
            ofertas = ofertas.exclude(estado_publicacion_id="publicado")

        return self._paginar(
            ofertas,
            OfertaVideojuegoSerializer,
            resumen={
                "filtro": filtro,
                "umbral_bajo_stock": UMBRAL_BAJO_STOCK,
                "total_agotados": _ofertas_catalogo()
                .publicadas()
                .filter(stock=0, videojuego__activo=True)
                .count(),
                "total_bajo_stock": _ofertas_catalogo()
                .publicadas()
                .filter(stock__gt=0, stock__lte=UMBRAL_BAJO_STOCK, videojuego__activo=True)
                .count(),
            },
        )


class ReporteVideojuegosQuerySerializer(serializers.Serializer):
    categoria = serializers.IntegerField(required=False, min_value=1)
    genero = serializers.IntegerField(required=False, min_value=1)
    plataforma = serializers.IntegerField(required=False, min_value=1)
    estado = serializers.ChoiceField(choices=["activo", "inactivo"], required=False)
    disponibilidad = serializers.ChoiceField(
        choices=["disponible", "agotado"], required=False
    )


@extend_schema(
    tags=["reportes"],
    summary="Reporte de videojuegos",
    description=(
        "Ofertas paginadas con filtros de catálogo (`categoria`, `genero`, "
        "`plataforma`, `estado` y `disponibilidad`) y resumen. Requiere rol de "
        "reportes."
    ),
    request=None,
    parameters=[ReporteVideojuegosQuerySerializer],
    responses={
        200: _respuesta_listado(_OFERTAS),
        **errores(400, 401, 403, ejemplos=_EJEMPLOS_ERROR),
    },
)
class ReporteVideojuegosView(ReporteBaseView):
    serializer_class = OfertaVideojuegoSerializer

    def get(self, request):
        params = ReporteVideojuegosQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        datos = params.validated_data

        ofertas = _ofertas_catalogo().order_by("videojuego__titulo", "plataforma__nombre")
        if datos.get("categoria"):
            ofertas = ofertas.filter(videojuego__categorias__id=datos["categoria"])
        if datos.get("genero"):
            ofertas = ofertas.filter(videojuego__generos__id=datos["genero"])
        if datos.get("plataforma"):
            ofertas = ofertas.filter(plataforma_id=datos["plataforma"])
        if datos.get("estado") == "activo":
            ofertas = ofertas.filter(videojuego__activo=True)
        elif datos.get("estado") == "inactivo":
            ofertas = ofertas.filter(videojuego__activo=False)
        if datos.get("disponibilidad") == "disponible":
            ofertas = ofertas.publicadas().filter(stock__gt=0, videojuego__activo=True)
        elif datos.get("disponibilidad") == "agotado":
            ofertas = ofertas.publicadas().filter(stock=0, videojuego__activo=True)

        # Los filtros por catálogo M2M no deben duplicar ofertas paginadas.
        ofertas = ofertas.distinct()
        return self._paginar(
            ofertas,
            OfertaVideojuegoSerializer,
            resumen={
                "filtros": {
                    "categoria": datos.get("categoria"),
                    "genero": datos.get("genero"),
                    "plataforma": datos.get("plataforma"),
                    "estado": datos.get("estado"),
                    "disponibilidad": datos.get("disponibilidad"),
                },
                "categorias": Categoria.objects.filter(activo=True).count(),
                "generos": Genero.objects.filter(activo=True).count(),
                "plataformas": Plataforma.objects.filter(activo=True).count(),
            },
        )


class ReporteComercialQuerySerializer(serializers.Serializer):
    desde = serializers.DateField(required=False)
    hasta = serializers.DateField(required=False)
    categoria = serializers.IntegerField(required=False, min_value=1)
    plataforma = serializers.IntegerField(required=False, min_value=1)
    limite = serializers.IntegerField(required=False, min_value=1, max_value=50, default=5)

    def validate(self, attrs):
        desde, hasta = attrs.get("desde"), attrs.get("hasta")
        if desde and hasta and desde > hasta:
            raise serializers.ValidationError(
                {"hasta": "La fecha final no puede ser anterior a la inicial."}
            )
        return attrs


_RESPUESTA_COMERCIAL = envelope_reporte(
    {
        "type": "object",
        "required": ["resumen", "mas_vendidos", "menos_vendidos"],
        "properties": {
            "resumen": {
                "type": "object",
                "properties": {
                    "total_ingresos": {"type": "string", "example": "1234.50"},
                    "total_unidades": {"type": "integer"},
                    "cantidad_videojuegos": {"type": "integer"},
                    "desde": {"type": "string", "nullable": True},
                    "hasta": {"type": "string", "nullable": True},
                },
            },
            "mas_vendidos": {"type": "array", "items": {"type": "object"}},
            "menos_vendidos": {"type": "array", "items": {"type": "object"}},
        },
    }
)


@extend_schema(
    tags=["reportes"],
    summary="Reporte comercial por videojuego",
    description=(
        "Rendimiento comercial por videojuego (unidades e ingresos) calculado "
        "desde ventas vigentes (excluye pedidos cancelados). Filtros: desde, "
        "hasta, categoria, plataforma, limite. Requiere rol de reportes."
    ),
    request=None,
    parameters=[ReporteComercialQuerySerializer],
    responses={200: _RESPUESTA_COMERCIAL, **errores(400, 401, 403, ejemplos=_EJEMPLOS_ERROR)},
)
class ReporteComercialView(ReporteBaseView):
    serializer_class = OfertaVideojuegoSerializer

    def get(self, request):
        params = ReporteComercialQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        datos = params.validated_data
        limite = datos.get("limite", 5)

        detalles = DetallePedido.objects.filter(
            pedido__venta__isnull=False,
        ).exclude(pedido__estado_id="cancelado")

        if datos.get("desde"):
            detalles = detalles.filter(pedido__venta__registrada_en__date__gte=datos["desde"])
        if datos.get("hasta"):
            detalles = detalles.filter(pedido__venta__registrada_en__date__lte=datos["hasta"])
        if datos.get("categoria"):
            detalles = detalles.filter(oferta__videojuego__categorias__id=datos["categoria"])
        if datos.get("plataforma"):
            detalles = detalles.filter(oferta__plataforma_id=datos["plataforma"])

        # Subconsulta agregada por videojuego para evitar duplicaciones por joins.
        ventas_por_juego = (
            detalles.values("oferta__videojuego_id")
            .annotate(
                unidades=Coalesce(Sum("cantidad"), Value(0), output_field=IntegerField()),
                ingresos=Coalesce(Sum(F("cantidad") * F("precio_unitario")), Value(0, output_field=DecimalField(max_digits=14, decimal_places=2)), output_field=DecimalField(max_digits=14, decimal_places=2)),
            )
        )

        unidades_sq = Subquery(
            ventas_por_juego.filter(oferta__videojuego_id=OuterRef("pk")).values("unidades")[:1],
            output_field=IntegerField(),
        )
        ingresos_sq = Subquery(
            ventas_por_juego.filter(oferta__videojuego_id=OuterRef("pk")).values("ingresos")[:1]
        )

        juegos = Videojuego.objects.all()
        if datos.get("categoria"):
            juegos = juegos.filter(categorias__id=datos["categoria"])
        if datos.get("plataforma"):
            juegos = juegos.filter(ofertas__plataforma_id=datos["plataforma"])
        juegos = juegos.distinct().annotate(
            unidades_vendidas=Coalesce(unidades_sq, Value(0), output_field=IntegerField()),
            ingresos_generados=Coalesce(ingresos_sq, Value(0, output_field=DecimalField(max_digits=14, decimal_places=2)), output_field=DecimalField(max_digits=14, decimal_places=2)),
        )

        def _row(j):
            return {
                "videojuego_id": j.pk,
                "titulo": j.titulo,
                "unidades_vendidas": int(j.unidades_vendidas or 0),
                "ingresos_generados": _monto(j.ingresos_generados or 0),
            }

        ranking_base = list(juegos.order_by("-unidades_vendidas", "-ingresos_generados", "titulo"))
        mas_vendidos = [_row(j) for j in ranking_base[:limite]]
        # Menos vendidos: incluye sin ventas (0) al final/orden ascendente.
        menos_vendidos = [_row(j) for j in sorted(
            ranking_base,
            key=lambda j: (int(j.unidades_vendidas or 0), float(j.ingresos_generados or 0), j.titulo.lower()),
        )[:limite]]

        totales = juegos.aggregate(
            total_unidades=Coalesce(Sum("unidades_vendidas"), Value(0), output_field=IntegerField()),
            total_ingresos=Coalesce(Sum("ingresos_generados"), Value(0, output_field=DecimalField(max_digits=14, decimal_places=2)), output_field=DecimalField(max_digits=14, decimal_places=2)),
        )

        return respuesta_exitosa(
            {
                "resumen": {
                    "total_ingresos": _monto(totales["total_ingresos"] or 0),
                    "total_unidades": int(totales["total_unidades"] or 0),
                    "cantidad_videojuegos": len(ranking_base),
                    "desde": datos.get("desde"),
                    "hasta": datos.get("hasta"),
                    "categoria": datos.get("categoria"),
                    "plataforma": datos.get("plataforma"),
                },
                "mas_vendidos": mas_vendidos,
                "menos_vendidos": menos_vendidos,
            }
        )
