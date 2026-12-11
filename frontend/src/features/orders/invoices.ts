import { z } from "zod";
import { apiDownload, apiRequest } from "@/lib/http";

const invoiceSchema = z.object({
  number: z.string().regex(/^AZ-\d{8,}$/),
  order_id: z.number().int().positive(),
  issued_on: z.iso.date(),
  payment_status: z.enum(["pending", "paid"]),
});

function invoicePath(orderId: number) {
  return `/pedidos/${encodeURIComponent(orderId)}/invoice/`;
}

export async function fetchInvoice(orderId: number, token: string, signal: AbortSignal) {
  const response = await apiRequest<unknown>(`${invoicePath(orderId)}metadata/`, { token, signal });
  const invoice = invoiceSchema.parse(response);
  if (invoice.order_id !== orderId) {
    throw new Error("La factura no corresponde a este pedido.");
  }
  return invoice;
}

export async function downloadInvoice(orderId: number, token: string, signal: AbortSignal) {
  const pdf = await apiDownload(invoicePath(orderId), "application/pdf", { token, signal });
  if (await pdf.slice(0, 5).text() !== "%PDF-") {
    throw new Error("El servidor devolvió un PDF inválido.");
  }
  return pdf;
}
