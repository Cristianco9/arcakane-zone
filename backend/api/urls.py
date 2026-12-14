"""Rutas versionadas de la API REST.

Convenciones:
- Sustantivos en plural y en español, alineados con el dominio.
- Barra final en todas las colecciones y detalles.
- Recursos anidados cuando existe una relación clara
  (``/catalogo/videojuegos/{id}/ofertas/``).
"""
from django.urls import include, path
from rest_framework.routers import SimpleRouter

from .views.auth import (
    AdminLoginView,
    CambioPasswordView,
    LoginView,
    LogoutAllView,
    LogoutView,
    MeView,
    RegistroView,
    TokenRefreshView,
)
from .views.auditoria import AuditoriaAdministrativaView
from .views.base import ApiNotFoundView, ApiRootView, HealthReadyView, HealthView
from .views.carrito import CarritoConfirmarView, CarritoItemDetalleView, CarritoItemsView, CarritoView
from .views.documentacion import SchemaView, SwaggerView
from .views.catalogo import (
    CategoriaViewSet,
    EstadoPublicacionViewSet,
    GeneroViewSet,
    OfertaVideojuegoViewSet,
    PlataformaViewSet,
    VideojuegoViewSet,
)
from .views.checkout import CheckoutLocationsView, CheckoutView
from .views.inventario import AjusteInventarioView, MovimientoInventarioViewSet
from .views.invoices import InvoiceDownloadView, InvoiceMetadataView
from .views.merchandising import EscaparateView, MerchandisingView
from .views.analitica import RegistrarEventosNavegacionView, ReporteComportamientoView
from .views.pagos import PagoViewSet, PagoWebhookView, VentaViewSet
from .views.pedidos import PedidoTransicionView, PedidoViewSet
from .views.reportes import (
    DashboardView,
    ReporteComercialView,
    ReporteInventarioView,
    ReporteVentasView,
    ReporteVideojuegosView,
)
from .views.soporte import ContactoViewSet, MayorInformacionView
from .views.usuarios import RolViewSet, UsuarioViewSet

router = SimpleRouter(trailing_slash=True)
router.register("catalogo/categorias", CategoriaViewSet, basename="categoria")
router.register("catalogo/plataformas", PlataformaViewSet, basename="plataforma")
router.register("catalogo/generos", GeneroViewSet, basename="genero")
router.register(
    "catalogo/estados-publicacion",
    EstadoPublicacionViewSet,
    basename="estado-publicacion",
)
router.register("catalogo/videojuegos", VideojuegoViewSet, basename="videojuego")
router.register("catalogo/ofertas", OfertaVideojuegoViewSet, basename="oferta")
router.register(
    "inventario/movimientos",
    MovimientoInventarioViewSet,
    basename="movimiento-inventario",
)
router.register("pedidos", PedidoViewSet, basename="pedido")
router.register("pagos", PagoViewSet, basename="pago")
router.register("ventas", VentaViewSet, basename="venta")
router.register("soporte/contactos", ContactoViewSet, basename="contacto")
router.register("usuarios", UsuarioViewSet, basename="usuario")
router.register("roles", RolViewSet, basename="rol")

urlpatterns = [
    path("", ApiRootView.as_view(), name="api-root"),
    path(
        "auditoria/administrativa/",
        AuditoriaAdministrativaView.as_view(),
        name="auditoria-administrativa",
    ),
    # Motor comercial público: se alimenta de ventas e inventario reales.
    path(
        "catalogo/merchandising/",
        MerchandisingView.as_view(),
        name="catalogo-merchandising",
    ),
    path(
        "catalogo/escaparate/",
        EscaparateView.as_view(),
        name="catalogo-escaparate",
    ),
    path(
        "analitica/eventos/",
        RegistrarEventosNavegacionView.as_view(),
        name="analitica-eventos",
    ),
    # Documentación interactiva (acceso gobernado por API_DOCS_HABILITADA/DEBUG).
    path("schema/", SchemaView.as_view(), name="api-schema"),
    path("docs/", SwaggerView.as_view(), name="api-docs"),
    path("health/", HealthView.as_view(), name="api-health"),
    path("health/ready/", HealthReadyView.as_view(), name="api-health-ready"),
    # Autenticación y perfil
    path("auth/registro/", RegistroView.as_view(), name="auth-registro"),
    path("auth/login/", LoginView.as_view(), name="auth-login"),
    path("auth/admin/login/", AdminLoginView.as_view(), name="auth-admin-login"),
    path("auth/logout/", LogoutView.as_view(), name="auth-logout"),
    path("auth/token/refresh/", TokenRefreshView.as_view(), name="auth-token-refresh"),
    path("auth/logout-all/", LogoutAllView.as_view(), name="auth-logout-all"),
    path("auth/me/", MeView.as_view(), name="auth-me"),
    path(
        "auth/me/password/",
        CambioPasswordView.as_view(),
        name="auth-cambiar-password",
    ),
    # Carrito
    path("carrito/", CarritoView.as_view(), name="carrito"),
    path("carrito/items/", CarritoItemsView.as_view(), name="carrito-items"),
    path(
        "carrito/items/<int:pk>/",
        CarritoItemDetalleView.as_view(),
        name="carrito-item-detalle",
    ),
    path("checkout/", CheckoutView.as_view(), name="checkout"),
    path("checkout/ubicaciones/", CheckoutLocationsView.as_view(), name="checkout-ubicaciones"),
    path("carrito/confirmar/", CarritoConfirmarView.as_view(), name="carrito-confirmar"),
    path("pagos/webhook/", PagoWebhookView.as_view(), name="pago-webhook"),
    # Inventario (solo administración)
    path(
        "inventario/ajustes/",
        AjusteInventarioView.as_view(),
        name="inventario-ajuste",
    ),
    path("pedidos/<int:id>/invoice/", InvoiceDownloadView.as_view(), name="pedido-invoice"),
    path(
        "pedidos/<int:id>/invoice/metadata/",
        InvoiceMetadataView.as_view(),
        name="pedido-invoice-metadata",
    ),
    # Pedidos: transición administrativa (antes del router, con permisos propios).
    path(
        "pedidos/<int:pk>/transicion/",
        PedidoTransicionView.as_view(),
        name="pedido-transicion",
    ),
    # Reportes (solo staff)
    path("reportes/dashboard/", DashboardView.as_view(), name="reporte-dashboard"),
    path("reportes/ventas/", ReporteVentasView.as_view(), name="reporte-ventas"),
    path(
        "reportes/inventario/",
        ReporteInventarioView.as_view(),
        name="reporte-inventario",
    ),
    path(
        "reportes/videojuegos/",
        ReporteVideojuegosView.as_view(),
        name="reporte-videojuegos",
    ),
    path(
        "reportes/comercial/",
        ReporteComercialView.as_view(),
        name="reporte-comercial",
    ),
    path(
        "reportes/comportamiento/",
        ReporteComportamientoView.as_view(),
        name="reporte-comportamiento",
    ),
    # Soporte
    path(
        "soporte/mayor-informacion/",
        MayorInformacionView.as_view(),
        name="soporte-mayor-informacion",
    ),
    path("", include(router.urls)),
    # Cualquier ruta no registrada bajo /api/v1/ responde JSON 404.
    path("<path:ruta>", ApiNotFoundView.as_view(), name="api-not-found"),
]
