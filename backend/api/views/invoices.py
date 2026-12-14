"""Authenticated download of a commercial order invoice."""
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import NotFound
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from pedidos.invoices import get_or_issue_invoice, render_invoice_pdf
from pedidos.models import Pedido

from ..exceptions import respuesta_exitosa
from ..schema import errores
from ..utils import es_administrador


def _visible_invoice(user, order_id):
    orders = Pedido.objects.select_related("invoice")
    if not es_administrador(user):
        orders = orders.filter(cliente=user)
    order = get_object_or_404(orders, pk=order_id)
    invoice = getattr(order, "invoice", None) or get_or_issue_invoice(order.pk)
    if invoice is None:
        raise NotFound()
    return invoice


class InvoiceMetadataSerializer(serializers.Serializer):
    number = serializers.CharField()
    issued_on = serializers.DateField()
    order_id = serializers.IntegerField()
    payment_status = serializers.CharField()


class InvoiceMetadataView(APIView):
    permission_classes = [IsAuthenticated]

    @extend_schema(
        tags=["pedidos"],
        summary="Get order invoice metadata",
        description=(
            "Returns the stored invoice number, issue date, order reference, and payment "
            "status at issuance for the owner or an administrator. Previously confirmed "
            "orders with items receive their invoice on the first authorized invoice request."
        ),
        parameters=[OpenApiParameter("id", int, OpenApiParameter.PATH)],
        responses={200: InvoiceMetadataSerializer, **errores(401, 404, 429)},
    )
    def get(self, request, id):
        invoice = _visible_invoice(request.user, id)
        metadata = InvoiceMetadataSerializer(instance={
            "number": invoice.number,
            "issued_on": invoice.issued_on,
            "order_id": invoice.order_id,
            "payment_status": invoice.snapshot["payment_status"],
        })
        response = respuesta_exitosa(metadata.data)
        response["Cache-Control"] = "private, no-store"
        return response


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
        invoice = _visible_invoice(request.user, id)

        response = FileResponse(
            render_invoice_pdf(invoice),
            as_attachment=True,
            filename=f"factura-{invoice.number}.pdf",
            content_type="application/pdf",
        )
        response["Cache-Control"] = "private, no-store"
        return response
