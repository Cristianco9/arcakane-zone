"""Recursos del catálogo: categorías, plataformas, géneros, títulos y ofertas."""
import hashlib
import json
import logging
import re
from collections.abc import Mapping

from django.core.files.uploadedfile import UploadedFile
from django.db import transaction
from django.db.models import Q
from django.http import QueryDict
from drf_spectacular.utils import OpenApiParameter, OpenApiRequest, extend_schema, extend_schema_view
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.filters import OrderingFilter
from rest_framework.parsers import JSONParser, MultiPartParser

from catalogo.models import (
    Categoria,
    EstadoPublicacion,
    Genero,
    OfertaVideojuego,
    Plataforma,
    Videojuego,
)
from inventario.models import MovimientoInventarioOfertaVideojuego

from ..exceptions import ErrorDeNegocio, respuesta_exitosa
from ..filters import BusquedaFilter
from ..models import ClaveRegistroIntegral
from ..schema import error_response, errores
from ..permissions import EsAdministrador, TieneRolCatalogo, TieneRolInventario
from ..serializers import (
    CategoriaSerializer,
    EstadoPublicacionSerializer,
    GeneroSerializer,
    MovimientoInventarioSerializer,
    OfertaVideojuegoSerializer,
    PlataformaSerializer,
    RegistroIntegralVideojuegoSerializer,
    VideojuegoSerializer,
)
from ..utils import es_administrador, parse_bool
from .inventario import filtrar_movimientos, responder_listado_movimientos


logger = logging.getLogger(__name__)

_CAMPOS_JSON_REGISTRO = ("categorias", "generos", "ofertas")
_PATRON_CLAVE_REGISTRO = r"[!-~]{1,128}"


def _datos_registro_integral(data):
    if not isinstance(data, Mapping):
        raise ValidationError({"non_field_errors": ["Se espera un objeto."]})
    if not isinstance(data, QueryDict):
        return data

    datos = dict(data.items())
    for campo in _CAMPOS_JSON_REGISTRO:
        if campo in data:
            if len(data.getlist(campo)) != 1 or not isinstance(datos[campo], str):
                raise ValidationError({campo: ["Envía una sola parte con una lista JSON."]})
            try:
                datos[campo] = json.loads(datos[campo])
            except ValueError as exc:
                raise ValidationError({campo: ["Se espera una lista JSON válida."]}) from exc
    return datos


def _huella_registro(datos):
    campos = datos.copy()
    portada = campos.pop("portada", None)
    archivo = None
    if isinstance(portada, UploadedFile):
        digest = hashlib.sha256()
        for bloque in portada.chunks():
            digest.update(bloque)
        portada.seek(0)
        archivo = {"nombre": portada.name, "sha256": digest.hexdigest()}
        portada = None
    contenido = json.dumps([campos, portada, archivo], sort_keys=True, ensure_ascii=True)
    return hashlib.sha256(contenido.encode()).hexdigest()


class _CatalogoBaseViewSet(viewsets.ModelViewSet):
    permission_classes = [TieneRolCatalogo]
    filter_backends = [BusquedaFilter, OrderingFilter]

    def _solo_activos_para_publico(self, queryset, campo="activo"):
        if es_administrador(self.request.user):
            valor = self.request.query_params.get(campo)
            if valor is not None:
                return queryset.filter(**{campo: parse_bool(valor)})
            return queryset
        return queryset.filter(**{campo: True})


@extend_schema(
    tags=["catálogo"],
    description=(
        "Categorías del catálogo. La lectura es pública y solo muestra activas; "
        "la escritura exige administrador o gestor de inventario."
    ),
    responses={
        200: CategoriaSerializer,
        201: CategoriaSerializer,
        204: None,
        **errores(400, 401, 403, 404),
    },
)
class CategoriaViewSet(_CatalogoBaseViewSet):
    queryset = Categoria.objects.all()
    serializer_class = CategoriaSerializer
    search_fields = ["nombre", "descripcion"]
    ordering_fields = ["nombre", "id"]
    ordering = ["nombre"]

    def get_queryset(self):
        return self._solo_activos_para_publico(Categoria.objects.all())


@extend_schema(
    tags=["catálogo"],
    description=(
        "Plataformas del catálogo. Lectura pública de activas; escritura para "
        "administración y gestión de inventario."
    ),
    responses={
        200: PlataformaSerializer,
        201: PlataformaSerializer,
        204: None,
        **errores(400, 401, 403, 404),
    },
)
class PlataformaViewSet(_CatalogoBaseViewSet):
    queryset = Plataforma.objects.all()
    serializer_class = PlataformaSerializer
    search_fields = ["nombre", "descripcion"]
    ordering_fields = ["nombre", "id"]
    ordering = ["nombre"]

    def get_queryset(self):
        return self._solo_activos_para_publico(Plataforma.objects.all())


@extend_schema(
    tags=["catálogo"],
    description=(
        "Géneros del catálogo. Lectura pública de activos; escritura para "
        "administración y gestión de inventario."
    ),
    responses={
        200: GeneroSerializer,
        201: GeneroSerializer,
        204: None,
        **errores(400, 401, 403, 404),
    },
)
class GeneroViewSet(_CatalogoBaseViewSet):
    queryset = Genero.objects.all()
    serializer_class = GeneroSerializer
    search_fields = ["nombre", "descripcion"]
    ordering_fields = ["nombre", "id"]
    ordering = ["nombre"]

    def get_queryset(self):
        return self._solo_activos_para_publico(Genero.objects.all())


@extend_schema(
    tags=["catálogo"],
    description=(
        "Estados editoriales admitidos por una oferta (`borrador`, `publicado`, "
        "`retirado`). Catálogo de solo lectura para que el panel no codifique en "
        "código los estados válidos (AZ-S3-FE-12)."
    ),
    responses={200: EstadoPublicacionSerializer, **errores(401, 403, 404)},
)
class EstadoPublicacionViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = EstadoPublicacion.objects.all()
    serializer_class = EstadoPublicacionSerializer
    permission_classes = [TieneRolCatalogo]
    filter_backends = [OrderingFilter]
    ordering_fields = ["codigo", "nombre"]
    ordering = ["codigo"]


@extend_schema(
    tags=["catálogo"],
    description=(
        "Videojuegos publicados (los administradores ven también los inactivos). "
        "Admite `search`, `ordering` y los filtros `categoria`, `genero`, "
        "`plataforma` y `disponible`."
    ),
    parameters=[
        OpenApiParameter("categoria", int, description="ID de categoría."),
        OpenApiParameter("genero", int, description="ID de género."),
        OpenApiParameter("plataforma", int, description="ID de plataforma."),
        OpenApiParameter(
            "disponible",
            bool,
            description="true para exigir oferta publicada con stock.",
        ),
    ],
    responses={
        200: VideojuegoSerializer,
        201: VideojuegoSerializer,
        204: None,
        **errores(400, 401, 403, 404),
    },
)
@extend_schema_view(
    ofertas=extend_schema(
        summary="Ofertas de un videojuego",
        description=(
            "Lista paginada de ofertas del título. Para usuarios públicos solo "
            "incluye ofertas publicadas con precio vigente."
        ),
        responses={200: OfertaVideojuegoSerializer, **errores(404)},
    ),
    registro_integral=extend_schema(
        summary="Registrar videojuego y ofertas de forma atómica",
        description=(
            "Alta integral (AZ-S3-BE-10/AZ-S3-FE-12) de la ficha del videojuego "
            "junto a sus ofertas por plataforma. Toda la escritura ocurre en una "
            "única transacción: si una oferta falla no se guarda la ficha. La "
            "lista `ofertas` se omite para registrar solo la ficha. La carga "
            "inicial positiva genera un movimiento de inventario. Exige rol de administrador."
        ),
        parameters=[
            *[
                OpenApiParameter(campo, location=OpenApiParameter.QUERY, exclude=True)
                for campo in ("categoria", "genero", "plataforma", "disponible")
            ],
            OpenApiParameter(
                "Idempotency-Key",
                {"type": "string", "pattern": f"^{_PATRON_CLAVE_REGISTRO}$"},
                OpenApiParameter.HEADER,
                description=(
                    "Clave opcional por administrador. Reenviar el mismo contenido con la "
                    "misma clave devuelve el videojuego existente. Otro contenido devuelve 409."
                ),
            ),
            OpenApiParameter(
                "Idempotent-Replayed", str, OpenApiParameter.HEADER, response=[200],
                description="`true` al responder a un reenvío.",
            ),
        ],
        request={
            "application/json": RegistroIntegralVideojuegoSerializer,
            "multipart/form-data": OpenApiRequest(
                RegistroIntegralVideojuegoSerializer,
                encoding={campo: {"contentType": "application/json"} for campo in _CAMPOS_JSON_REGISTRO},
            ),
        },
        responses={
            200: VideojuegoSerializer,
            201: VideojuegoSerializer,
            **errores(400, 401, 403, 409),
            415: error_response("Formato distinto de JSON o multipart/form-data."),
        },
    ),
)
class VideojuegoViewSet(_CatalogoBaseViewSet):
    serializer_class = VideojuegoSerializer
    search_fields = ["titulo", "descripcion", "categorias__nombre", "generos__nombre"]
    ordering_fields = ["titulo", "fecha_lanzamiento", "creado_en", "id"]
    ordering = ["titulo"]

    def get_queryset(self):
        queryset = Videojuego.objects.prefetch_related(
            "categorias",
            "generos",
            "ofertas__plataforma",
            "ofertas__estado_publicacion",
        )
        queryset = self._solo_activos_para_publico(queryset)

        params = self.request.query_params
        categoria = params.get("categoria")
        genero = params.get("genero")
        plataforma = params.get("plataforma")
        disponible = params.get("disponible")

        # Los filtros M2M pueden repetir filas: ``distinct`` protege la paginación.
        if categoria:
            queryset = queryset.filter(categorias__id=categoria)
        if genero:
            queryset = queryset.filter(generos__id=genero)
        condiciones_oferta = Q()
        if plataforma:
            condiciones_oferta &= Q(ofertas__plataforma_id=plataforma)
        if disponible is not None:
            if parse_bool(disponible):
                condiciones_oferta &= Q(
                    ofertas__estado_publicacion_id="publicado",
                    ofertas__stock__gt=0,
                )
            else:
                queryset = queryset.exclude(
                    ofertas__estado_publicacion_id="publicado",
                    ofertas__stock__gt=0,
                )
        if condiciones_oferta:
            queryset = queryset.filter(condiciones_oferta)
        return queryset.distinct()

    @action(detail=True, methods=["get"], url_path="ofertas")
    def ofertas(self, request, pk=None):
        videojuego = self.get_object()
        ofertas = videojuego.ofertas.select_related("plataforma", "videojuego")
        if not es_administrador(request.user):
            ofertas = ofertas.publicadas().filter(videojuego__activo=True)
        ofertas = ofertas.order_by("precio_vigente")
        pagina = self.paginate_queryset(ofertas)
        if pagina is not None:
            serializer = OfertaVideojuegoSerializer(
                pagina, many=True, context=self.get_serializer_context()
            )
            return self.get_paginated_response(serializer.data)
        serializer = OfertaVideojuegoSerializer(
            ofertas, many=True, context=self.get_serializer_context()
        )
        return respuesta_exitosa(serializer.data)

    @action(
        detail=False,
        methods=["post"],
        url_path="registro-integral",
        permission_classes=[EsAdministrador],
        serializer_class=RegistroIntegralVideojuegoSerializer,
        parser_classes=[JSONParser, MultiPartParser],
    )
    def registro_integral(self, request):
        """Alta atómica de un título con sus ofertas por plataforma."""
        datos = _datos_registro_integral(request.data)
        clave = request.headers.get("Idempotency-Key")
        if clave is not None and not re.fullmatch(_PATRON_CLAVE_REGISTRO, clave):
            raise ValidationError({"Idempotency-Key": ["Usa entre 1 y 128 caracteres ASCII visibles."]})

        portada_guardada = None
        try:
            with transaction.atomic():
                registro = None
                if clave is not None:
                    huella = _huella_registro(datos)
                    registro, creado = ClaveRegistroIntegral.objects.get_or_create(
                        actor=request.user, clave=clave, defaults={"huella": huella}
                    )
                    if not creado:
                        if registro.huella != huella:
                            raise ErrorDeNegocio("La clave ya se usó con otros datos.")
                        if registro.videojuego_id is None:
                            raise ErrorDeNegocio("El videojuego de este registro ya no existe.")
                        datos_existentes = VideojuegoSerializer(
                            registro.videojuego, context=self.get_serializer_context()
                        ).data
                        respuesta = respuesta_exitosa(datos_existentes)
                        respuesta["Idempotent-Replayed"] = "true"
                        return respuesta

                serializer = self.get_serializer(data=datos)
                serializer.is_valid(raise_exception=True)
                portada = serializer.validated_data.get("portada")
                juego = serializer.save(portada=None)
                if registro is not None:
                    registro.videojuego = juego
                    registro.save(update_fields=["videojuego"])
                if portada is not None:
                    # El almacenamiento externo no participa en la transacción de la BD.
                    portada_guardada = juego.portada
                    portada_guardada.save(portada.name, portada, save=False)
                    Videojuego.objects.filter(pk=juego.pk).update(portada=portada_guardada.name)
                datos_creados = VideojuegoSerializer(juego, context=self.get_serializer_context()).data
                return respuesta_exitosa(datos_creados, status_code=201)
        except Exception:
            if portada_guardada and portada_guardada.name:
                try:
                    portada_guardada.storage.delete(portada_guardada.name)
                except Exception:
                    logger.exception("No se pudo limpiar la portada del registro fallido")
            raise


@extend_schema(
    tags=["catálogo"],
    description=(
        "Ofertas publicadas con stock (los administradores ven todas). Filtros: "
        "`videojuego`, `plataforma`, `categoria`, `genero`, "
        "`estado_publicacion` (solo admin) y `disponible`."
    ),
    parameters=[
        OpenApiParameter("videojuego", int, description="ID del videojuego."),
        OpenApiParameter("plataforma", int, description="ID de la plataforma."),
        OpenApiParameter("categoria", int, description="ID de la categoría."),
        OpenApiParameter("genero", int, description="ID del género."),
        OpenApiParameter(
            "estado_publicacion",
            str,
            description="Código de estado (solo administradores).",
        ),
        OpenApiParameter("disponible", bool, description="true si hay stock."),
    ],
    responses={
        200: OfertaVideojuegoSerializer,
        201: OfertaVideojuegoSerializer,
        204: None,
        **errores(400, 401, 403, 404),
    },
)
@extend_schema_view(
    movimientos=extend_schema(
        tags=["inventario"],
        summary="Trazabilidad de una oferta",
        description="Libro mayor paginado de la oferta; exige rol de inventario.",
        responses={200: MovimientoInventarioSerializer, **errores(401, 403, 404)},
    )
)
class OfertaVideojuegoViewSet(_CatalogoBaseViewSet):
    serializer_class = OfertaVideojuegoSerializer
    search_fields = ["sku", "videojuego__titulo", "plataforma__nombre"]
    ordering_fields = ["precio_vigente", "stock", "creado_en", "id"]
    ordering = ["videojuego__titulo", "plataforma__nombre"]

    def get_queryset(self):
        queryset = OfertaVideojuego.objects.select_related(
            "videojuego", "plataforma", "estado_publicacion"
        ).prefetch_related("videojuego__categorias", "videojuego__generos")
        admin = es_administrador(self.request.user)

        if not admin:
            queryset = queryset.publicadas().filter(videojuego__activo=True)

        params = self.request.query_params
        videojuego = params.get("videojuego")
        plataforma = params.get("plataforma")
        categoria = params.get("categoria")
        genero = params.get("genero")
        estado = params.get("estado_publicacion")
        disponible = params.get("disponible")

        if videojuego:
            queryset = queryset.filter(videojuego_id=videojuego)
        if plataforma:
            queryset = queryset.filter(plataforma_id=plataforma)
        if categoria:
            queryset = queryset.filter(videojuego__categorias__id=categoria)
        if genero:
            queryset = queryset.filter(videojuego__generos__id=genero)
        if estado and admin:
            codigos = list(
                EstadoPublicacion.objects.values_list("codigo", flat=True)
            )
            if estado not in codigos:
                raise ValidationError(
                    {
                        "estado_publicacion": (
                            "Valor inválido. Opciones: " + ", ".join(codigos)
                        )
                    }
                )
            queryset = queryset.filter(estado_publicacion_id=estado)
        if disponible is not None:
            if parse_bool(disponible):
                queryset = queryset.filter(stock__gt=0)
            else:
                queryset = queryset.filter(stock=0)
        return queryset.distinct()

    @action(
        detail=True,
        methods=["get"],
        url_path="movimientos",
        permission_classes=[TieneRolInventario],
    )
    def movimientos(self, request, pk=None):
        """Trazabilidad del libro mayor de una oferta (404 si no existe)."""
        oferta = self.get_object()
        queryset = MovimientoInventarioOfertaVideojuego.objects.filter(oferta=oferta)
        return responder_listado_movimientos(
            self, filtrar_movimientos(queryset, request)
        )
