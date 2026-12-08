"""Consulta administrativa de la bitácora transversal."""
from django.utils.dateparse import parse_date
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework import serializers
from rest_framework.views import APIView

from ..models import AuditoriaAdministrativa
from ..pagination import StandardResultsSetPagination
from ..permissions import EsAdministrador


class AuditoriaAdministrativaSerializer(serializers.ModelSerializer):
    actor_username = serializers.CharField(source="actor.username", read_only=True, allow_null=True)

    class Meta:
        model = AuditoriaAdministrativa
        fields = [
            "id", "actor", "actor_username", "accion", "tipo_recurso",
            "recurso_id", "fecha_hora", "resultado", "metadatos",
            "direccion_ip", "request_id", "auditoria_cuenta_ref",
            "historial_pedido_ref", "movimiento_inventario_ref",
        ]
        read_only_fields = fields


_FILTROS = [
    OpenApiParameter("fecha_inicio", str, OpenApiParameter.QUERY, description="Fecha inclusiva YYYY-MM-DD."),
    OpenApiParameter("fecha_fin", str, OpenApiParameter.QUERY, description="Fecha inclusiva YYYY-MM-DD."),
    OpenApiParameter("actor", int, OpenApiParameter.QUERY),
    OpenApiParameter("accion", str, OpenApiParameter.QUERY),
    OpenApiParameter("tipo_recurso", str, OpenApiParameter.QUERY),
    OpenApiParameter("recurso_id", str, OpenApiParameter.QUERY),
    OpenApiParameter("resultado", str, OpenApiParameter.QUERY),
]


@extend_schema(
    tags=["auditoría"],
    summary="Consultar auditoría administrativa",
    description=(
        "Bitácora administrativa transversal, inmutable y paginada. Los metadatos "
        "solo incluyen identificadores y cambios operativos no sensibles. No tiene "
        "una política de borrado automático; la retención queda sujeta a la política "
        "institucional acordada."
    ),
    parameters=_FILTROS,
    responses={200: AuditoriaAdministrativaSerializer(many=True)},
)
class AuditoriaAdministrativaView(APIView):
    permission_classes = [EsAdministrador]
    pagination_class = StandardResultsSetPagination

    def get(self, request):
        queryset = AuditoriaAdministrativa.objects.select_related("actor").all()
        params = request.query_params
        for nombre, operador in (("fecha_inicio", "gte"), ("fecha_fin", "lte")):
            valor = params.get(nombre)
            if valor:
                fecha = parse_date(valor)
                if fecha is None:
                    raise ValidationError({nombre: "Usa el formato YYYY-MM-DD."})
                queryset = queryset.filter(**{f"fecha_hora__date__{operador}": fecha})
        if params.get("fecha_inicio") and params.get("fecha_fin"):
            if parse_date(params["fecha_inicio"]) > parse_date(params["fecha_fin"]):
                raise ValidationError({"fecha_fin": "Debe ser igual o posterior a fecha_inicio."})

        actor = params.get("actor")
        if actor:
            try:
                actor_id = int(actor)
                if actor_id < 1:
                    raise ValueError
            except ValueError as exc:
                raise ValidationError({"actor": "Debe ser un identificador positivo."}) from exc
            queryset = queryset.filter(actor_id=actor_id)

        filtros = {
            "accion": "accion",
            "tipo_recurso": "tipo_recurso",
            "recurso_id": "recurso_id",
            "resultado": "resultado",
        }
        for parametro, campo in filtros.items():
            valor = params.get(parametro)
            if valor:
                if len(valor) > 100:
                    raise ValidationError({parametro: "El valor es demasiado largo."})
                queryset = queryset.filter(**{campo: valor})
        if params.get("resultado") and params["resultado"] not in AuditoriaAdministrativa.Resultado.values:
            raise ValidationError({"resultado": "Usa 'exito' o 'fallo'."})

        paginador = self.pagination_class()
        pagina = paginador.paginate_queryset(queryset, request, view=self)
        datos = AuditoriaAdministrativaSerializer(pagina, many=True).data
        return paginador.get_paginated_response(datos)
