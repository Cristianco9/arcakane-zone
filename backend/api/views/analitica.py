"""Endpoints de analítica de navegación (AZ-S3-BE-05)."""
from __future__ import annotations

from django.conf import settings
from django.db.models import Count
from django.db.models.functions import TruncDate
from django.utils import timezone
from datetime import timedelta
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from analitica.models import EventoNavegacion, TipoEventoNavegacion, anonimizar_ip

from ..exceptions import respuesta_exitosa
from ..schema import errores
from ..throttling import AnaliticaEventosRateThrottle

from .reportes import ReporteBaseView


ALLOWED_METADATA_KEYS = {
    "videojuego_id",
    "oferta_id",
    "pedido_id",
    "categoria_id",
    "plataforma_id",
    "genero_id",
    "pagina",
    "orden",
    "resultados",
    "tiene_filtros",
    "origen",
}

MAX_RUTA = 255
MAX_SESION = 64


class EventoNavegacionItemSerializer(serializers.Serializer):
    tipo = serializers.ChoiceField(choices=TipoEventoNavegacion.values)
    ruta = serializers.CharField(required=False, allow_blank=True, max_length=MAX_RUTA, default="")
    metadata = serializers.DictField(required=False, default=dict)

    def validate_ruta(self, value):
        value = (value or "").strip()
        if not value:
            return ""
        # solo ruta interna relativa; evita almacenar URLs absolutas externas
        if value.startswith("http://") or value.startswith("https://") or value.startswith("//"):
            raise serializers.ValidationError("La ruta debe ser relativa.")
        return value[:MAX_RUTA]

    def validate_metadata(self, value):
        limpia = {}
        for clave, dato in (value or {}).items():
            if clave not in ALLOWED_METADATA_KEYS:
                continue
            if isinstance(dato, bool):
                limpia[clave] = dato
            elif isinstance(dato, int) and not isinstance(dato, bool):
                if -2_147_483_648 <= dato <= 2_147_483_647:
                    limpia[clave] = dato
            elif isinstance(dato, str):
                dato = dato.strip()[:50]
                if dato:
                    limpia[clave] = dato
        return limpia


class RegistrarEventosSerializer(serializers.Serializer):
    consentimiento = serializers.BooleanField()
    sesion_anonima = serializers.CharField(max_length=MAX_SESION)
    eventos = EventoNavegacionItemSerializer(many=True)

    def validate_sesion_anonima(self, value):
        value = (value or "").strip()
        if len(value) < 8:
            raise serializers.ValidationError("La sesión anónima es inválida.")
        return value[:MAX_SESION]

    def validate_eventos(self, value):
        max_lote = getattr(settings, "ANALITICA_MAX_EVENTOS_LOTE", 20)
        if not value:
            raise serializers.ValidationError("Debe enviar al menos un evento.")
        if len(value) > max_lote:
            raise serializers.ValidationError(
                f"Máximo {max_lote} eventos por solicitud."
            )
        return value


class ResumenComportamientoQuerySerializer(serializers.Serializer):
    dias = serializers.IntegerField(required=False, min_value=1, max_value=365, default=30)
    tipo = serializers.ChoiceField(
        choices=TipoEventoNavegacion.values, required=False
    )


class _EventoTipoResumenSerializer(serializers.Serializer):
    tipo = serializers.CharField()
    total = serializers.IntegerField()


class _EventoDiaResumenSerializer(serializers.Serializer):
    fecha = serializers.DateField()
    total = serializers.IntegerField()


class ResumenComportamientoSerializer(serializers.Serializer):
    periodo_dias = serializers.IntegerField()
    desde = serializers.DateField()
    hasta = serializers.DateField()
    total_eventos = serializers.IntegerField()
    sesiones_unicas = serializers.IntegerField()
    usuarios_autenticados = serializers.IntegerField()
    por_tipo = _EventoTipoResumenSerializer(many=True)
    por_dia = _EventoDiaResumenSerializer(many=True)


@extend_schema(
    tags=["analítica"],
    summary="Registrar eventos de navegación",
    description=(
        "Registra eventos anónimos de comportamiento para métricas internas. "
        "Requiere `consentimiento=true`; sin consentimiento no se persiste nada. "
        "No acepta datos sensibles (contraseñas, tokens, datos financieros). "
        "La IP no se almacena completa: solo se guarda un hash truncado."
    ),
    request=RegistrarEventosSerializer,
    responses={201: None, **errores(400, 429)},
)
class RegistrarEventosNavegacionView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [AnaliticaEventosRateThrottle]

    def post(self, request):
        serializer = RegistrarEventosSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        datos = serializer.validated_data

        if not datos["consentimiento"]:
            return respuesta_exitosa(
                {"registrados": 0},
                "No se registraron eventos porque no hay consentimiento de medición.",
                status_code=200,
            )

        usuario = request.user if getattr(request.user, "is_authenticated", False) else None
        ip_anon = anonimizar_ip(_ip_cliente(request))
        ahora = timezone.now()

        registros = [
            EventoNavegacion(
                tipo=evento["tipo"],
                sesion_anonima=datos["sesion_anonima"],
                usuario=usuario,
                ruta=evento.get("ruta", ""),
                metadata=evento.get("metadata", {}),
                ip_anonimizada=ip_anon,
                creado_en=ahora,
            )
            for evento in datos["eventos"]
        ]
        EventoNavegacion.objects.bulk_create(registros)
        return respuesta_exitosa({"registrados": len(registros)}, status_code=201)


def _ip_cliente(request) -> str | None:
    from api.throttling import ip_del_cliente

    return ip_del_cliente(request)


@extend_schema(
    tags=["reportes"],
    summary="Resumen de comportamiento de navegación",
    description=(
        "Agregaciones administrativas de eventos de navegación anónimos. "
        "Solo administradores. No expone IP completa ni datos sensibles."
    ),
    parameters=[ResumenComportamientoQuerySerializer],
    request=None,
    responses={200: ResumenComportamientoSerializer, **errores(400, 401, 403)},
)
class ReporteComportamientoView(ReporteBaseView):
    def get(self, request):
        query = ResumenComportamientoQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        dias = query.validated_data["dias"]
        tipo = query.validated_data.get("tipo")

        hasta = timezone.localdate()
        desde = hasta - timedelta(days=dias - 1)
        qs = EventoNavegacion.objects.filter(creado_en__date__gte=desde, creado_en__date__lte=hasta)
        if tipo:
            qs = qs.filter(tipo=tipo)

        total_eventos = qs.count()
        sesiones_unicas = qs.values("sesion_anonima").distinct().count()
        usuarios_autenticados = (
            qs.exclude(usuario__isnull=True).values("usuario_id").distinct().count()
        )
        por_tipo = list(
            qs.values("tipo").annotate(total=Count("id")).order_by("-total", "tipo")
        )
        por_dia = list(
            qs.annotate(fecha=TruncDate("creado_en"))
            .values("fecha")
            .annotate(total=Count("id"))
            .order_by("fecha")
        )

        return respuesta_exitosa(
            {
                "periodo_dias": dias,
                "desde": desde,
                "hasta": hasta,
                "total_eventos": total_eventos,
                "sesiones_unicas": sesiones_unicas,
                "usuarios_autenticados": usuarios_autenticados,
                "por_tipo": por_tipo,
                "por_dia": por_dia,
            }
        )
