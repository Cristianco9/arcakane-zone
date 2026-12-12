import { useEffect, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/features/auth/AuthContext";
import { formatDate } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { downloadInvoice, fetchInvoice } from "../invoices";

type DownloadStatus = "idle" | "downloading" | "started" | "unavailable" | "denied" | "failed";

function classifyError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 404) return "unavailable";
    if (error.status === 401 || error.status === 403) return "denied";
  }
  return "failed";
}

function saveInvoice(pdf: Blob, filename: string) {
  const url = URL.createObjectURL(pdf);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Let the browser consume the object URL before revoking it.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function InvoiceDetails({ orderId, userId, token }: { orderId: number; userId: number; token: string }) {
  const titleId = useId();
  const activeDownload = useRef<AbortController | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<DownloadStatus>("idle");
  const invoiceQuery = useQuery({
    queryKey: ["order-invoice", userId, orderId],
    queryFn: ({ signal }) => fetchInvoice(orderId, token, signal),
    retry: false,
    refetchOnWindowFocus: false,
  });

  useEffect(() => () => activeDownload.current?.abort(), [token]);

  const invoice = invoiceQuery.data;
  const issue = invoiceQuery.isError ? classifyError(invoiceQuery.error) : downloadStatus;
  const canDownload = invoice && !invoiceQuery.isFetching && !invoiceQuery.isError
    && issue !== "unavailable" && issue !== "denied";

  async function download() {
    if (!invoice || !canDownload || activeDownload.current) return;
    const controller = new AbortController();
    activeDownload.current = controller;
    setDownloadStatus("downloading");
    try {
      const pdf = await downloadInvoice(orderId, token, controller.signal);
      if (!controller.signal.aborted) {
        saveInvoice(pdf, `factura-${invoice.number}.pdf`);
        setDownloadStatus("started");
      }
    } catch (error) {
      setDownloadStatus(controller.signal.aborted ? "idle" : classifyError(error));
    } finally {
      activeDownload.current = null;
    }
  }

  return (
    <section aria-labelledby={titleId}
      className="min-w-0 space-y-3 rounded-xl border border-divider bg-surface p-4 text-sm">
      <h2 id={titleId} className="font-semibold text-content">Factura del pedido</h2>
      {invoiceQuery.isFetching && <p role="status" className="text-secondary-content">Consultando factura…</p>}
      {issue === "unavailable" && (
        <p role="status" className="text-secondary-content">La factura aún no está disponible para este pedido.</p>
      )}
      {issue === "denied" && (
        <p role="alert" className="text-secondary-content">No tienes permiso para acceder a esta factura.</p>
      )}
      {invoiceQuery.isError && issue === "failed" && (
        <div className="space-y-2">
          <p role="alert" className="text-secondary-content">No pudimos consultar la factura.</p>
          <Button variant="secondary" size="sm" onClick={() => void invoiceQuery.refetch()}>Reintentar consulta</Button>
        </div>
      )}
      {canDownload && (
        <>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-secondary-content">Número de factura</dt>
              <dd className="wrap-anywhere font-semibold text-content">{invoice.number}</dd>
            </div>
            <div>
              <dt className="text-secondary-content">Fecha de emisión</dt>
              <dd className="text-content"><time dateTime={invoice.issued_on}>{formatDate(invoice.issued_on)}</time></dd>
            </div>
            <div>
              <dt className="text-secondary-content">Referencia</dt>
              <dd className="text-content">Pedido #{invoice.order_id}</dd>
            </div>
            <div>
              <dt className="text-secondary-content">Estado al emitir</dt>
              <dd className="font-semibold text-content">
                {invoice.payment_status === "pending" ? "Pago pendiente" : "Pago registrado"}
              </dd>
            </div>
          </dl>
          {invoice.payment_status === "pending" && (
            <p className="text-secondary-content">Esta factura no acredita un pago.</p>
          )}
          <Button
            variant="secondary" size="sm" className="w-full sm:w-auto"
            aria-disabled={downloadStatus === "downloading"}
            onClick={() => void download()}
          >
            Descargar PDF
          </Button>
          <div role="status" className="text-secondary-content">
            {downloadStatus === "downloading" && "Descargando factura…"}
            {downloadStatus === "started" && "Se inició la descarga de la factura."}
          </div>
          {downloadStatus === "failed" && (
            <p role="alert" className="text-secondary-content">No pudimos descargar el PDF. Inténtalo de nuevo.</p>
          )}
        </>
      )}
    </section>
  );
}

export function OrderInvoice({ orderId }: { orderId: number }) {
  const { user, token } = useAuth();
  if (!user || !token) return null;
  return <InvoiceDetails key={`${user.id}:${orderId}`} orderId={orderId} userId={user.id} token={token} />;
}

export function OrderInvoiceDisclosure({ orderId }: { orderId: number }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="mt-4" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary
        className="w-fit cursor-pointer rounded py-2 text-sm font-semibold text-secondary-content underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        aria-label={`Consultar factura del pedido #${orderId}`}
      >
        Consultar factura
      </summary>
      {open && <OrderInvoice orderId={orderId} />}
    </details>
  );
}
