import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { renderHome } from "@/test/renderHome";
import { server } from "@/test/server";
import { CarritoPage } from "./CarritoPage";
import { CheckoutPage } from "./CheckoutPage";

afterEach(() => vi.restoreAllMocks());

const revision = "a".repeat(64);
const paymentOption = {
  code: "cash_on_delivery",
  label: "Pago contra entrega",
  instructions: "Paga al recibir el pedido.",
};

function cartResponse(quantity = 2, available = true) {
  return {
    id: 16,
    total: `${2000 * quantity}.00`,
    total_items: quantity,
    detalles: quantity === 0 ? [] : [{
      id: 9, oferta: 2, cantidad: quantity, titulo_snapshot: "Aventura",
      precio_unitario: "2000.00", disponible: available,
      motivo_no_disponible: available ? null : "sin_stock",
    }],
    advertencias: available ? [] : [{ mensaje: "Aventura: quedan 1 unidades." }],
  };
}

function reviewResponse(quantity = 2, available = true) {
  return HttpResponse.json({
    success: true,
    data: { revision, cart: cartResponse(quantity, available), payment_methods: [paymentOption] },
  });
}

function startAt(path = "/checkout") {
  localStorage.setItem("arkanezone.auth.session", JSON.stringify({
    token: "customer-token", usuario: { id: 3, username: "customer", email: "customer@example.com" },
  }));
  return renderHome(
    <Routes>
      <Route path="/carrito" element={<CarritoPage />} />
      <Route path="/checkout" element={<CheckoutPage />} />
    </Routes>,
    [path],
  );
}

async function enterShipping(user: ReturnType<typeof userEvent.setup>) {
  for (const [label, value] of [
    ["Nombre completo del destinatario", "Avery Rivera"],
    ["Teléfono de contacto", "+57 300 555 0123"],
    ["País", "Colombia"],
    ["Departamento o estado", "Bogotá"],
    ["Ciudad", "Bogotá"],
    ["Dirección completa", "Calle 10 # 12-34"],
    ["Código postal", "110111"],
  ]) {
    await user.type(await screen.findByRole("textbox", { name: new RegExp(label) }), value);
  }
  await user.click(screen.getByRole("radio", { name: /pago contra entrega/i }));
}

it("allows cart corrections and shows the reviewed items, quantity, and total", async () => {
  const user = userEvent.setup();
  let quantity = 2;
  server.use(
    http.get("*/api/v1/carrito/", () => HttpResponse.json({ success: true, data: cartResponse(quantity) })),
    http.patch("*/api/v1/carrito/items/9/", async ({ request }) => {
      expect(await request.json()).toEqual({ cantidad: 1 });
      quantity = 1;
      return HttpResponse.json({ success: true });
    }),
    http.get("*/api/v1/checkout/", () => reviewResponse(quantity)),
  );
  startAt("/carrito");
  expect(screen.queryByRole("button", { name: "Confirmar pedido" })).toBeNull();
  await user.click(await screen.findByRole("button", { name: "Reducir cantidad de Aventura" }));
  await user.click(await screen.findByRole("link", { name: "Continuar al checkout" }));
  const summary = await screen.findByRole("region", { name: "Resumen del pedido" });
  expect(within(summary).getByText(/1 ×/)).toBeVisible();
  expect(within(summary).getByText("Subtotal")).toBeVisible();
  expect(within(summary).getByText("Total")).toBeVisible();
  await user.click(screen.getByRole("link", { name: "Volver al carrito" }));
  expect(await screen.findByRole("heading", { name: "Tu carrito" })).toBeVisible();
});

it("validates required fields and formats and moves focus to the first field", async () => {
  const user = userEvent.setup();
  let submissions = 0;
  server.use(
    http.get("*/api/v1/checkout/", () => reviewResponse()),
    http.post("*/api/v1/checkout/", () => {
      submissions++;
      return HttpResponse.error();
    }),
  );
  startAt();
  const email = await screen.findByRole("textbox", { name: "Correo electrónico" });
  await user.clear(email);
  await user.type(email, "invalid-address");
  await user.click(screen.getByRole("button", { name: "Confirmar pedido" }));
  expect(await screen.findByText("Introduce un correo electrónico válido.")).toBeVisible();
  expect(screen.getByText("Selecciona un método de pago.")).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Nombre completo del destinatario" })).toHaveFocus();
  expect(email).toHaveAttribute("aria-invalid", "true");
  expect(submissions).toBe(0);
});

it("submits the reviewed cart once and focuses the pending payment confirmation", async () => {
  const user = userEvent.setup();
  let release = () => {};
  const responseReady = new Promise<void>((resolve) => { release = resolve; });
  let submissions = 0;
  const writeCookies = vi.spyOn(document, "cookie", "set");
  const fetchRequests = vi.spyOn(globalThis, "fetch");
  server.use(
    http.get("*/api/v1/checkout/", () => reviewResponse()),
    http.get("*/api/v1/pedidos/16/invoice/metadata/", () => HttpResponse.json({
      success: true,
      data: { number: "AZ-00000073", issued_on: "2026-12-11", order_id: 16, payment_status: "pending" },
    })),
    http.post("*/api/v1/checkout/", async ({ request }) => {
      submissions++;
      expect(request.headers.get("Authorization")).toBe("Bearer customer-token");
      expect(await request.json()).toEqual({
        cart_id: 16, revision,
        recipient_name: "Avery Rivera", email: "customer@example.com", phone: "+57 300 555 0123",
        country: "Colombia", region: "Bogotá", city: "Bogotá", street_address: "Calle 10 # 12-34",
        address_details: "", delivery_instructions: "", postal_code: "110111",
        payment_method: "cash_on_delivery",
      });
      await responseReady;
      return HttpResponse.json({ success: true, data: {
        order_id: 16, total: "4000.00", payment_status: "pending", payment_method: paymentOption,
      } }, { status: 201 });
    }),
  );
  startAt();
  await enterShipping(user);
  expect(screen.getAllByRole("radio")).toHaveLength(1);
  await user.dblClick(screen.getByRole("button", { name: "Confirmar pedido" }));
  expect(screen.getByRole("button", { name: "Confirmando…" })).toBeDisabled();
  release();
  expect(await screen.findByRole("heading", { name: "Pedido confirmado" })).toHaveFocus();
  expect(screen.getByText(/Pedido #16/)).toBeVisible();
  expect(screen.getByText(/Pago pendiente mediante/)).toBeVisible();
  expect(screen.getByRole("link", { name: "Ver mis pedidos" })).toBeVisible();
  expect(await screen.findByRole("button", { name: "Descargar PDF" })).toBeVisible();
  expect(screen.getByText("AZ-00000073")).toBeVisible();
  expect(submissions).toBe(1);
  expect(fetchRequests).toHaveBeenCalledWith("/api/v1/checkout/", expect.objectContaining({
    method: "POST", credentials: "omit",
  }));
  expect(writeCookies).not.toHaveBeenCalled();
});

it("preserves shipping on stock conflicts and blocks confirmation after refreshing", async () => {
  const user = userEvent.setup();
  let available = true;
  server.use(
    http.get("*/api/v1/checkout/", () => reviewResponse(2, available)),
    http.post("*/api/v1/checkout/", () => {
      available = false;
      return HttpResponse.json({ success: false, error: {
        message: "Tu carrito cambió.",
        details: { ajustes: [{ mensaje: "Aventura: stock insuficiente." }] },
      } }, { status: 409 });
    }),
  );
  startAt();
  await enterShipping(user);
  await user.click(screen.getByRole("button", { name: "Confirmar pedido" }));
  expect(await screen.findByText("Aventura: stock insuficiente.")).toBeVisible();
  expect(await screen.findByText("Stock insuficiente para la cantidad solicitada.")).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Ciudad" })).toHaveValue("Bogotá");
  expect(screen.getByRole("button", { name: "Confirmar pedido" })).toBeDisabled();
});

it("retries the same cart following a network error and maps field errors returned by the server", async () => {
  const user = userEvent.setup();
  const payloads: unknown[] = [];
  server.use(
    http.get("*/api/v1/checkout/", () => reviewResponse()),
    http.post("*/api/v1/checkout/", async ({ request }) => {
      payloads.push(await request.json());
      if (payloads.length === 1) return HttpResponse.error();
      return HttpResponse.json({ success: false, error: {
        message: "Datos de entrada inválidos.",
        details: { postal_code: ["Verifica tu código postal."] },
      } }, { status: 400 });
    }),
  );
  startAt();
  await enterShipping(user);
  await user.click(screen.getByRole("button", { name: "Confirmar pedido" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo conectar");
  await user.click(await screen.findByRole("button", { name: "Confirmar pedido" }));
  const postalCode = screen.getByRole("textbox", { name: /código postal/i });
  expect(await screen.findByText("Verifica tu código postal.")).toBeVisible();
  expect(postalCode).toHaveAccessibleDescription("Verifica tu código postal.");
  expect(payloads).toHaveLength(2);
  expect(payloads[0]).toEqual(payloads[1]);
});
