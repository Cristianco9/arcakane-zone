"""Vistas de documentación interactiva (OpenAPI YAML y Swagger UI).

El acceso se resuelve en ``initial()`` (dentro del ``try`` de ``APIView``) para
que un ``PermissionDenied`` pase por el exception handler y devuelva el sobre
JSON habitual. En DEBUG es público; fuera de DEBUG exige administrador (401 para
anónimos, 403 para usuarios sin ese rol) y ``API_DOCS_HABILITADA=False`` lo cierra
con 403 en cualquier entorno.
"""
from django.conf import settings
from drf_spectacular.utils import extend_schema
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import NotAuthenticated, PermissionDenied
from rest_framework.permissions import AllowAny
from rest_framework.renderers import JSONRenderer

from ..authentication import ApiTokenAuthentication
from ..utils import es_administrador


class _DocumentacionAccesoMixin:
    permission_classes = [AllowAny]
    # Let a signed-in Django admin open Swagger and its schema with browser navigation.
    authentication_classes = [ApiTokenAuthentication, SessionAuthentication]

    def handle_exception(self, exc):
        """Los errores de acceso usan el mismo sobre JSON que el resto de la API."""
        response = super().handle_exception(exc)
        if response is not None and response.status_code >= 400:
            # /schema/ y /docs/ tienen renderizadores YAML/HTML para el éxito;
            # sus errores deben ser JSON para coincidir con la API.
            renderer = JSONRenderer()
            self.request.accepted_renderer = renderer
            self.request.accepted_media_type = renderer.media_type
        return response

    def initial(self, request, *args, **kwargs):
        if not getattr(settings, "API_DOCS_HABILITADA", settings.DEBUG):
            raise PermissionDenied("La documentación de la API está desactivada.")
        if not settings.DEBUG and not es_administrador(request.user):
            if not request.user.is_authenticated:
                raise NotAuthenticated(
                    "La documentación de la API exige autenticación."
                )
            raise PermissionDenied(
                "La documentación de la API solo está disponible para administradores."
            )
        super().initial(request, *args, **kwargs)


class SchemaView(_DocumentacionAccesoMixin, SpectacularAPIView):
    """Esquema OpenAPI 3 servido en `/api/v1/schema/` (YAML o JSON)."""


class SwaggerView(_DocumentacionAccesoMixin, SpectacularSwaggerView):
    """Swagger UI servido en `/api/v1/docs/`."""

    url_name = "api-schema"

    @extend_schema(exclude=True)
    def get(self, request, *args, **kwargs):
        response = super().get(request, *args, **kwargs)
        # Swagger authenticates API writes with Bearer; its template needs no CSRF token.
        response.data["csrf_token"] = ""
        return response


__all__ = ["SchemaView", "SwaggerView"]
