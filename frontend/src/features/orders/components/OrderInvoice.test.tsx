import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, expect, it, vi } from "vitest";
import { renderHome } from "@/test/renderHome";
import { server } from "@/test/server";
import { useAuth } from "@/features/auth/AuthContext";
import { PedidosPage } from "../pages/PedidosPage";
import { OrderInvoice } from "./OrderInvoice";

const orderId = 36;
const metadataEndpoint = `*/api/v1/pedidos/${orderId}/invoice/metadata/`;
const downloadEndpoint = `*/api/v1/pedidos/${orderId}/invoice/`;
const invoice = {
  number: "AZ-00000036", issued_on: "2026-12-11", order_id: orderId, payment_status: "pending",
};
const session = {
  token: "customer-token",
  usuario: { id: 3, username: "customer", email: "customer@example.com" },
};

function renderInvoice() {
  localStorage.setItem("arkanezone.auth.session", JSON.stringify(session));
  return renderHome(<OrderInvoice orderId={orderId} />);
}

function respondWithInvoice() {
  return HttpResponse.json({ success: true, data: invoice });
}

afterEach(() => vi.restoreAllMocks());

it("shows metadata and payment status before downloading the authenticated PDF", async () => {
  const user = userEvent.setup();
  let releaseMetadata = () => {};
  let releasePdf = () => {};
  const metadataReady = new Promise<void>((resolve) => { releaseMetadata = resolve; });
  const pdfReady = new Promise<void>((resolve) => { releasePdf = resolve; });
  const save = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  let downloads = 0;
  const writeCookies = vi.spyOn(document, "cookie", "set");
  const fetchRequests = vi.spyOn(globalThis, "fetch");
  server.use(
    http.get(metadataEndpoint, async ({ request }) => {
      expect(request.headers.get("Authorization")).toBe("Bearer customer-token");
      await metadataReady;
      return respondWithInvoice();
    }),
    http.get(downloadEndpoint, async ({ request }) => {
      downloads++;
      expect(request.headers.get("Authorization")).toBe("Bearer customer-token");
      expect(request.headers.get("Accept")).toBe("application/pdf");
      await pdfReady;
      return new HttpResponse("%PDF-1.4", { headers: { "Content-Type": "application/pdf" } });
    }),
  );
  renderInvoice();
  expect(await screen.findByRole("status")).toHaveTextContent("Consultando factura");
  expect(screen.queryByRole("button", { name: "Descargar PDF" })).toBeNull();
  releaseMetadata();

  const button = await screen.findByRole("button", { name: "Descargar PDF" });
  expect(screen.getByText(invoice.number)).toBeVisible();
  expect(screen.getByText(`Pedido #${orderId}`)).toBeVisible();
  expect(screen.getByText("11 de diciembre de 2026")).toHaveAttribute("datetime", invoice.issued_on);
  expect(screen.getByText("Pago pendiente")).toBeVisible();
  expect(screen.getByText("Esta factura no acredita un pago.")).toBeVisible();
  await user.dblClick(button);
  expect(button).toHaveAttribute("aria-disabled", "true");
  expect(button).toHaveFocus();
  expect(screen.getByRole("status")).toHaveTextContent("Descargando factura");
  releasePdf();
  await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Se inició la descarga"));
  expect(downloads).toBe(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.instances[0]).toHaveAttribute("download", "factura-AZ-00000036.pdf");
  const path = `/api/v1/pedidos/${orderId}/invoice/`;
  for (const endpoint of [path, `${path}metadata/`]) {
    expect(fetchRequests).toHaveBeenCalledWith(endpoint, expect.objectContaining({
      method: "GET", credentials: "omit",
    }));
  }
  expect(writeCookies).not.toHaveBeenCalled();
});

it.each([
  [404, "La factura aún no está disponible para este pedido."],
  [403, "No tienes permiso para acceder a esta factura."],
  [401, "No tienes permiso para acceder a esta factura."],
])("handles an unavailable or unauthorized invoice (HTTP %s)", async (status, message) => {
  server.use(http.get(metadataEndpoint, () => new HttpResponse(null, { status })));
  renderInvoice();
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Descargar PDF" })).toBeNull();
});

it("only shows a recorded payment when the invoice reports it", async () => {
  server.use(http.get(metadataEndpoint, () => HttpResponse.json({
    success: true, data: { ...invoice, payment_status: "paid" },
  })));
  renderInvoice();
  expect(await screen.findByText("Pago registrado")).toBeVisible();
  expect(screen.queryByText(/Esta factura no acredita/)).toBeNull();
});

it("can retry the metadata request after a server error", async () => {
  const user = userEvent.setup();
  let attempts = 0;
  server.use(http.get(metadataEndpoint, () => {
    return ++attempts === 1 ? new HttpResponse(null, { status: 503 }) : respondWithInvoice();
  }));
  renderInvoice();
  expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos consultar la factura.");
  expect(screen.queryByRole("button", { name: "Descargar PDF" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Reintentar consulta" }));
  expect(await screen.findByText(invoice.number)).toBeVisible();
});

it("keeps an available invoice visible after a transient download failure and allows retry", async () => {
  const user = userEvent.setup();
  let attempts = 0;
  const save = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  server.use(
    http.get(metadataEndpoint, respondWithInvoice),
    http.get(downloadEndpoint, () => {
      if (++attempts === 1) return HttpResponse.error();
      if (attempts === 2) {
        return new HttpResponse("invalid PDF", { headers: { "Content-Type": "application/pdf" } });
      }
      return new HttpResponse("%PDF-1.4", { headers: { "Content-Type": "application/pdf" } });
    }),
  );
  renderInvoice();
  const button = await screen.findByRole("button", { name: "Descargar PDF" });
  for (let i = 0; i < 2; i++) {
    await user.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos descargar el PDF");
    expect(save).not.toHaveBeenCalled();
  }
  await user.click(button);
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
});

it("consults the invoice from the purchase history without querying pending orders", async () => {
  const user = userEvent.setup();
  let requests = 0;
  const order = { total: "4000.00", creado_en: "2026-12-11T14:00:00Z", detalles: [] };
  server.use(
    http.get("*/api/v1/pedidos/", () => HttpResponse.json({ success: true, data: [
      { ...order, id: orderId, estado: "confirmado" },
      { ...order, id: 37, estado: "pendiente" },
    ] })),
    http.get(metadataEndpoint, () => {
      requests++;
      return respondWithInvoice();
    }),
  );
  localStorage.setItem("arkanezone.auth.session", JSON.stringify(session));
  renderHome(<PedidosPage />);
  const summary = await screen.findByLabelText(`Consultar factura del pedido #${orderId}`);
  expect(screen.queryByLabelText("Consultar factura del pedido #37")).toBeNull();
  expect(requests).toBe(0);
  await user.click(summary);
  const region = await screen.findByRole("region", { name: "Factura del pedido" });
  expect(await within(region).findByRole("button", { name: "Descargar PDF" })).toBeVisible();
  expect(requests).toBe(1);
});

function InvoiceWithAccountSwitch() {
  const { setSession } = useAuth();
  return (
    <>
      <button onClick={() => setSession({
        token: "another-token", usuario: { id: 99, username: "other", email: "other@example.com", first_name: "", last_name: "" },
      })}>Cambiar cuenta</button>
      <OrderInvoice orderId={orderId} />
    </>
  );
}

it("does not expose cached invoice data when changing accounts", async () => {
  const user = userEvent.setup();
  server.use(http.get(metadataEndpoint, ({ request }) => (
    request.headers.get("Authorization") === "Bearer customer-token"
      ? respondWithInvoice()
      : new HttpResponse(null, { status: 404 })
  )));
  localStorage.setItem("arkanezone.auth.session", JSON.stringify(session));
  renderHome(<InvoiceWithAccountSwitch />);
  expect(await screen.findByText(invoice.number)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Cambiar cuenta" }));
  expect(screen.queryByText(invoice.number)).toBeNull();
  expect(await screen.findByText(/La factura aún no está disponible/)).toBeVisible();
  expect(screen.queryByRole("button", { name: "Descargar PDF" })).toBeNull();
});
