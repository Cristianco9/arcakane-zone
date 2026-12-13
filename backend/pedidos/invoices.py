"""Capture an invoice at confirmation and render it from the frozen snapshot."""
from decimal import Decimal
from io import BytesIO
from xml.sax.saxutils import escape

from django.conf import settings
from django.db import transaction
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import KeepTogether, LongTable, Paragraph, SimpleDocTemplate, Spacer, Table

from .models import CheckoutDetails, Invoice, Pedido
from .payment_options import PAYMENT_METHODS

INK = colors.HexColor("#182B42")
MUTED = colors.HexColor("#435871")
LINE = colors.HexColor("#D7E1EC")
SURFACE = colors.HexColor("#F2F6FA")
PAYMENT_STATUS_LABELS = {"pending": "PAGO PENDIENTE", "paid": "PAGO REGISTRADO"}


@transaction.atomic
def get_or_issue_invoice(order_id):
    """Serialize issuance per order; the database generates the invoice number."""
    order = Pedido.objects.select_for_update().get(pk=order_id)
    existing = Invoice.objects.filter(order=order).first()
    if existing is not None:
        return existing
    checkout = getattr(order, "checkout_details", None)
    card_paid = (
        order.estado_id == "pagado"
        and checkout is not None
        and checkout.payment_method == CheckoutDetails.PaymentMethod.CARD_SIMULATED
    )
    if order.estado_id != "confirmado" and not card_paid:
        return None

    lines = list(order.detalles.order_by("pk"))
    if not lines:
        return None

    if checkout:
        customer = {
            "name": checkout.recipient_name,
            "email": checkout.email,
            "phone": checkout.phone,
            "street_address": checkout.street_address,
            "address_details": checkout.address_details,
            "city": checkout.city,
            "region": checkout.region,
            "country": checkout.country,
            "postal_code": checkout.postal_code,
            "delivery_instructions": checkout.delivery_instructions,
        }
        payment_method = PAYMENT_METHODS[checkout.payment_method]["label"]
        if checkout.payment_brand:
            payment_method += f" ({checkout.get_payment_brand_display()})"
    else:
        customer = {
            "name": order.cliente.get_full_name() or order.cliente.get_username(),
            "email": order.cliente.email,
        }
        payment_method = ""

    subtotal = sum(line.subtotal for line in lines)
    return Invoice.objects.create(
        order=order,
        snapshot={
            "seller": settings.INVOICE_SELLER,
            "customer": customer,
            "items": [
                {
                    "title": line.titulo_snapshot,
                    "platform": line.plataforma_snapshot,
                    "sku": line.sku_snapshot,
                    "quantity": line.cantidad,
                    "unit_price": str(line.precio_unitario),
                    "subtotal": str(line.subtotal),
                }
                for line in lines
            ],
            "currency": "COP",
            "subtotal": str(subtotal),
            "total": str(subtotal),
            "payment_method": payment_method,
            "payment_status": "paid" if card_paid else "pending",
        },
    )


def _money(amount):
    return f"{Decimal(amount):,.2f}".translate(str.maketrans(",.", ".,"))


def _text(value):
    return escape("".join(char for char in str(value) if char.isprintable() or char == "\n")).replace("\n", "<br/>")


def render_invoice_pdf(invoice):
    """Render a paginated PDF with repeated table headings and an issuance status."""
    data = invoice.snapshot
    seller = data["seller"]
    customer = data["customer"]
    payment_status = PAYMENT_STATUS_LABELS[data["payment_status"]]
    payment_method = data["payment_method"]
    if payment_method.startswith("Tarjeta de prueba"):
        label = PAYMENT_METHODS[CheckoutDetails.PaymentMethod.CARD_SIMULATED]["label"]
        payment_method = label + payment_method.removeprefix("Tarjeta de prueba")
    body = ParagraphStyle("InvoiceBody", fontName="Helvetica", fontSize=10, leading=15, textColor=INK)
    small = ParagraphStyle("InvoiceSmall", parent=body, fontSize=9, leading=13, textColor=MUTED)
    heading = ParagraphStyle("InvoiceTitle", parent=body, fontName="Helvetica-Bold", fontSize=27, leading=33)
    numeric = ParagraphStyle("InvoiceNumber", parent=body, alignment=2)
    numeric_header = ParagraphStyle("InvoiceNumberHeading", parent=small, alignment=2)

    def paragraph(value, style=body):
        return Paragraph(_text(value), style)

    def field(label, value):
        return Paragraph(f"<b>{label}</b> {_text(value)}", body)

    buffer = BytesIO()
    document = SimpleDocTemplate(
        buffer, pagesize=A4, leftMargin=44, rightMargin=44, topMargin=44, bottomMargin=54,
        title=f"Factura {invoice.number}", author=seller["name"],
    )
    width = document.width - 12
    seller_lines = [
        paragraph(seller["name"], heading),
        *(field(label, seller[key]) for key, label in (
            ("tax_id", "NIT"), ("address", "Dirección"),
            ("email", "Correo"), ("phone", "Teléfono"),
        ) if seller.get(key)),
    ]
    order_lines = [
        Paragraph("<b>FACTURA DE PEDIDO</b>", small),
        field("Número", invoice.number),
        field("Emisión", invoice.issued_on.strftime("%d/%m/%Y")),
        field("Pedido", f"#{invoice.order_id}"),
    ]
    header = Table([[seller_lines, order_lines]], colWidths=[width * 0.58, width * 0.42])
    header.setStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (-1, -1), 12),
    ])
    notice = Table([[
        Paragraph(
            f"<b>{payment_status}</b><br/>Estado al emitir. Este documento no acredita un pago.",
            body,
        ),
    ]], colWidths=[width])
    notice.setStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#FFF1D5")),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
    ])
    story = [header, Spacer(1, 18), notice, Spacer(1, 18), Paragraph("<b>DESTINATARIO</b>", small)]
    story.append(paragraph(customer["name"]))
    for key in ("email", "phone", "street_address", "address_details"):
        if customer.get(key):
            story.append(paragraph(customer[key]))
    locality = ", ".join(
        customer[key] for key in ("city", "region", "postal_code", "country") if customer.get(key)
    )
    if locality:
        story.append(paragraph(locality))
    if customer.get("delivery_instructions"):
        story.append(field("Indicaciones de entrega", customer["delivery_instructions"]))
    story.extend([Spacer(1, 8), field("Método de pago", payment_method or "Sin registrar"), Spacer(1, 18)])

    rows = [[
        paragraph("PRODUCTO", small),
        *(paragraph(text, numeric_header) for text in ("CANT.", "PRECIO UNIT.", "IMPORTE")),
    ]]
    for line in data["items"]:
        description = " · ".join(part for part in (line["platform"], line["sku"]) if part)
        product = Paragraph(
            f'<b>{_text(line["title"])}</b>' + (f"<br/>{_text(description)}" if description else ""),
            body,
        )
        rows.append([
            product, paragraph(line["quantity"], numeric),
            paragraph(_money(line["unit_price"]), numeric), paragraph(_money(line["subtotal"]), numeric),
        ])
    table = LongTable(
        rows, colWidths=[width - 246, 49, 98, 99], repeatRows=1,
        style=[
            ("BACKGROUND", (0, 0), (-1, 0), SURFACE),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
            ("LINEBELOW", (0, 0), (-1, 0), 0.6, LINE),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("TOPPADDING", (0, 0), (-1, -1), 7),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
        ],
    )
    totals = Table([
        [paragraph("Subtotal"), paragraph(_money(data["subtotal"]), numeric)],
        [Paragraph(f'<b>Total ({_text(data["currency"])})</b>', body),
         Paragraph(f'<b>{_money(data["total"])}</b>', numeric)],
    ], colWidths=[101, 110], hAlign="RIGHT")
    totals.setStyle([
        ("LINEABOVE", (0, 1), (-1, 1), 0.6, LINE),
        ("BACKGROUND", (0, 1), (-1, 1), SURFACE),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ])
    story.extend([table, KeepTogether([Spacer(1, 12), totals])])

    def footer(canvas, doc):
        canvas.setStrokeColor(LINE)
        canvas.line(doc.leftMargin, 43, A4[0] - doc.rightMargin, 43)
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(MUTED)
        canvas.drawString(doc.leftMargin, 29, f"{invoice.number}  /  Pedido #{invoice.order_id}")
        canvas.drawCentredString(A4[0] / 2, 29, payment_status)
        canvas.drawRightString(A4[0] - doc.rightMargin, 29, f"Página {doc.page}")

    document.build(story, onFirstPage=footer, onLaterPages=footer, canvasmaker=_invoice_canvas)
    buffer.seek(0)
    return buffer


def _invoice_canvas(*args, **kwargs):
    kwargs["invariant"] = True
    return Canvas(*args, **kwargs)
