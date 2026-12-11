"""Authenticated download of a commercial order invoice."""
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from pedidos.invoices import get_or_issue_invoice, render_invoice_pdf
from pedidos.models import Pedido

from ..schema import errores
from ..utils import es_administrador


class InvoiceDownloadView(APIView):
    permission_classes = [IsAuthenticated]

    def perform_content_negotiation(self, request, force=False):
        # Success always streams a PDF. API errors use the standard JSON envelope.
        renderer = self.get_renderers()[0]
        return renderer, renderer.media_type

    @extend_schema(
        tags=["pedidos"],
        summary="Download the order invoice",
        description=(
            "Downloads the commercial invoice for a confirmed order, accessible to its "
            "owner or an administrator. The invoice preserves payment status at issuance."
        ),
        parameters=[
            OpenApiParameter("id", int, OpenApiParameter.PATH),
            OpenApiParameter(
                "Content-Disposition", str, OpenApiParameter.HEADER, response=[200],
                description="Attachment disposition with the invoice filename.",
            ),
        ],
        responses={(200, "application/pdf"): OpenApiTypes.BINARY, **errores(401, 404, 429)},
    )
    def get(self, request, id):
        orders = Pedido.objects.select_related("invoice")
        if not es_administrador(request.user):
            orders = orders.filter(cliente=request.user)
        order = get_object_or_404(orders, pk=id)
        invoice = getattr(order, "invoice", None) or get_or_issue_invoice(order.pk)
        if invoice is None:
            raise NotFound()

        response = FileResponse(
            render_invoice_pdf(invoice),
            as_attachment=True,
            filename=f"factura-{invoice.number}.pdf",
            content_type="application/pdf",
        )
        response["Cache-Control"] = "private, no-store"
        return response
