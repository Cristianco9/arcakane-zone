"""Vista p�blica del motor de merchandising din�mico (AZ-S3-BE-01)."""
from django.core.cache import cache
from django.db.models import Prefetch
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from catalogo.merchandising import seleccionar_merchandising
from catalogo.models import OfertaVideojuego, Videojuego

from ..exceptions import respuesta_exitosa
from ..schema import errores
from ..serializers import (
    EscaparateQuerySerializer,
    EscaparateRespuestaSerializer,
    MerchandisingQuerySerializer,
    MerchandisingSeleccionSerializer,
    VideojuegoSerializer,
)

_CLAVE_ESCAPARATE = "merchandising:escaparate:v1"


def _prefetch_videojuegos():
    ofertas_publicadas = OfertaVideojuego.objects.select_related(
        "plataforma", "estado_publicacion"
    ).filter(estado_publicacion_id="publicado", stock__gt=0)
    return (
        Videojuego.objects.filter(activo=True)
        .prefetch_related(
            "categorias",
            "generos",
            Prefetch("ofertas", queryset=ofertas_publicadas),
        )
        .order_by("titulo")
    )


def _serializar_videojuegos(ids, promocion_por_videojuego=None):
    """Serializa videojuegos en el orden de ``ids`` sin duplicados."""
    if not ids:
        return []
    promocion_por_videojuego = promocion_por_videojuego or {}
    videojuegos = {vj.id: vj for vj in _prefetch_videojuegos().filter(id__in=ids)}
    items = []
    vistos = set()
    for videojuego_id in ids:
        if videojuego_id in vistos:
            continue
        videojuego = videojuegos.get(videojuego_id)
        if videojuego is None:
            continue
        vistos.add(videojuego_id)
        data = VideojuegoSerializer(videojuego).data
        promocion = promocion_por_videojuego.get(videojuego_id)
        if promocion is not None:
            data["promocion"] = promocion
            data["motivo_merchandising"] = promocion.get("motivo")
        items.append(data)
    return items


def _ids_sin_duplicados(items):
    vistos = set()
    ids = []
    for item in items:
        videojuego_id = item.metricas.videojuego.pk
        if videojuego_id in vistos:
            continue
        vistos.add(videojuego_id)
        ids.append(videojuego_id)
    return ids


def _novedades_ids(excluir_ids, limite):
    if limite <= 0:
        return []
    return list(
        _prefetch_videojuegos()
        .filter(ofertas__estado_publicacion_id="publicado", ofertas__stock__gt=0)
        .exclude(id__in=excluir_ids)
        .distinct()
        .order_by("-creado_en", "-fecha_lanzamiento", "-id")
        .values_list("id", flat=True)[:limite]
    )


@extend_schema(
    tags=["cat�logo"],
    summary="Selecci�n de merchandising din�mico",
    description=(
        "Devuelve los t�tulos destacados y las ofertas promocionales calculados "
        "con ventas e inventario reales. Los par�metros `rotacion`, "
        "`periodo_dias` y `limite_*` son opcionales y se acotan a la "
        "configuraci�n del servidor. Los productos agotados o inactivos nunca "
        "aparecen y un mismo t�tulo no se repite entre secciones."
    ),
    parameters=[MerchandisingQuerySerializer],
    request=None,
    responses={200: MerchandisingSeleccionSerializer, **errores(400)},
)
class MerchandisingView(APIView):
    """Envoltura HTTP del servicio reutilizable ``catalogo.merchandising``."""

    permission_classes = [AllowAny]

    def get(self, request):
        query = MerchandisingQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        seleccion = seleccionar_merchandising(**query.validated_data)
        return respuesta_exitosa(seleccion.como_dict())


@extend_schema(
    tags=["cat�logo"],
    summary="Escaparate din�mico de la p�gina principal",
    description=(
        "Compone el escaparate comercial de la portada usando el motor de "
        "merchandising. Devuelve secciones diferenciadas: `destacados` y "
        "`ofertas` (calculadas por ventas/inventario con rotaci�n controlada) "
        "y `novedades` (t�tulos activos con oferta publicada y stock, "
        "ordenados por publicaci�n/creaci�n reciente). "
        "No incluye productos inactivos, no publicados ni sin stock, y no "
        "repite un mismo t�tulo entre secciones.\n\n"
        "Cach�/actualizaci�n: la rotaci�n de destacados/ofertas usa un contador "
        "at�mico en la cach� de Django (`merchandising:rotacion`); cuando no "
        "hay cach� disponible cae a una ventana temporal (`MERCHANDISING_ROTACION_SEGUNDOS`). "
        "La respuesta del escaparate se cachea por ventana de rotaci�n y "
        "par�metros (`merchandising:escaparate:v1:*`) durante esa misma ventana, "
        "de modo que la selecci�n var�a por ventana controlada y no se recalcula "
        "en cada petici�n dentro de la ventana. Cambios de cat�logo/stock se "
        "reflejan al expirar la ventana o al invalidarse la cach�."
    ),
    parameters=[EscaparateQuerySerializer],
    request=None,
    responses={200: EscaparateRespuestaSerializer, **errores(400)},
)
class EscaparateView(APIView):
    """Endpoint de escaparate para la portada (AZ-S3-BE-04)."""

    permission_classes = [AllowAny]

    def get(self, request):
        query = EscaparateQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        params = query.validated_data
        limite_novedades = params.pop("limite_novedades", 8)

        config_key = (
            f"{_CLAVE_ESCAPARATE}:{params.get('rotacion', '')}:"
            f"{params.get('periodo_dias', '')}:{params.get('limite_destacados', '')}:"
            f"{params.get('limite_ofertas', '')}:{limite_novedades}"
        )
        cached = cache.get(config_key)
        if cached is not None:
            return respuesta_exitosa(cached)

        # registrar_decisiones=False evita duplicar auditor�a cuando se consulta
        # el escaparate; la selecci�n comercial base ya queda registrada por el
        # endpoint de merchandising cuando se usa expl�citamente.
        seleccion = seleccionar_merchandising(**params, registrar_decisiones=False)

        destacados_ids = _ids_sin_duplicados(seleccion.destacados)
        ofertas_ids = []
        vistos = set(destacados_ids)
        for item in seleccion.ofertas:
            vid = item.metricas.videojuego.pk
            if vid in vistos:
                continue
            vistos.add(vid)
            ofertas_ids.append(vid)

        promociones = {}
        for item in list(seleccion.destacados) + list(seleccion.ofertas):
            vid = item.metricas.videojuego.pk
            if vid in promociones:
                continue
            promo = None
            if item.promocion:
                promo = {
                    "precio_base": str(item.promocion.precio_base),
                    "descuento_porcentaje": str(item.promocion.descuento_porcentaje),
                    "precio_promocional": str(item.promocion.precio_promocional),
                    "motivo": item.motivo,
                }
            else:
                promo = {"motivo": item.motivo}
            promociones[vid] = promo

        novedades_ids = _novedades_ids(vistos, limite_novedades)

        payload = {
            "destacados": _serializar_videojuegos(destacados_ids, promociones),
            "ofertas": _serializar_videojuegos(ofertas_ids, promociones),
            "novedades": _serializar_videojuegos(novedades_ids),
            "meta": {
                "periodo": {
                    "dias": seleccion.periodo_dias,
                    "desde": seleccion.desde.isoformat(),
                    "hasta": seleccion.hasta.isoformat(),
                },
                "rotacion": {
                    "semilla": seleccion.semilla,
                    "ventana_segundos": seleccion.rotacion_segundos,
                },
                "total_candidatos": seleccion.total_candidatos,
                "criterios_novedades": {
                    "orden": ["-creado_en", "-fecha_lanzamiento", "-id"],
                    "filtros": [
                        "videojuego.activo=true",
                        "oferta.estado_publicacion=publicado",
                        "oferta.stock>0",
                    ],
                },
                "cache": {
                    "clave": config_key,
                    "ttl_segundos": seleccion.rotacion_segundos,
                    "estrategia": "ventana-rotacion",
                },
            },
        }

        cache.set(config_key, payload, timeout=max(seleccion.rotacion_segundos, 1))
        return respuesta_exitosa(payload)
