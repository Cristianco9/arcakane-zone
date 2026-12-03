"""Vista pública del motor de merchandising dinámico (AZ-S3-BE-01)."""
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView

from catalogo.merchandising import seleccionar_merchandising

from ..exceptions import respuesta_exitosa
from ..schema import errores
from ..serializers import MerchandisingQuerySerializer, MerchandisingSeleccionSerializer


@extend_schema(
    tags=["catálogo"],
    summary="Selección de merchandising dinámico",
    description=(
        "Devuelve los títulos destacados y las ofertas promocionales calculados "
        "con ventas e inventario reales. Los parámetros `rotacion`, "
        "`periodo_dias` y `limite_*` son opcionales y se acotan a la "
        "configuración del servidor. Los productos agotados o inactivos nunca "
        "aparecen y un mismo título no se repite entre secciones."
    ),
    parameters=[MerchandisingQuerySerializer],
    request=None,
    responses={200: MerchandisingSeleccionSerializer, **errores(400)},
)
class MerchandisingView(APIView):
    """Envoltura HTTP del servicio reutilizable ``catalogo.merchandising``."""

    permission_classes = [AllowAny]

    def get(self, request):
        params = MerchandisingQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        datos = params.validated_data

        seleccion = seleccionar_merchandising(
            periodo_dias=datos.get("periodo_dias"),
            limite_destacados=datos.get("limite_destacados"),
            limite_ofertas=datos.get("limite_ofertas"),
            rotacion=datos.get("rotacion"),
        )
        return respuesta_exitosa(seleccion.como_dict())
