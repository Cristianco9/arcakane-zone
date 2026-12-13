import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { renderHome } from "@/test/renderHome";
import { server } from "@/test/server";
import { COVER_FALLBACK } from "@/features/catalog/cover";
import { CarritoPage } from "./CarritoPage";
import { CheckoutPage } from "./CheckoutPage";

afterEach(() => vi.restoreAllMocks());

const revision = "a".repeat(64);
const paymentOption = {
  code: "cash_on_delivery",
  label: "Pago contra entrega",
  instructions: "Paga al recibir el pedido.",
};
const cardOption = {
  code: "card_simulated", label: "Tarjeta de crédito o débito", instructions: "Visa y Mastercard.",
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
      oferta_detalle: {
        plataforma_nombre: "PC",
        videojuego: { id: 7, imagen_url: "", portada: "/media/portadas/aventura.jpg" },
      },
    }],
    advertencias: available ? [] : [{ mensaje: "Aventura: quedan 1 unidades." }],
  };
}

function reviewResponse(quantity = 2, available = true, paymentMethods = [paymentOption]) {
  return HttpResponse.json({
    success: true,
    data: { revision, cart: cartResponse(quantity, available), payment_methods: paymentMethods },
  });
}

function startAt(path = "/checkout", queryClient?: QueryClient) {
  server.use(http.get("*/api/v1/checkout/ubicaciones/", () => HttpResponse.json({
    success: true, data: { departamentos: [
      { codigo: "11", nombre: "Bogotá", municipios: [{ codigo: "11001", nombre: "Bogotá" }] },
      { codigo: "05", nombre: "Antioquia", municipios: [{ codigo: "05001", nombre: "Medellín" }] },
    ] },
  })));
  localStorage.setItem("arkanezone.auth.session", JSON.stringify({
    token: "customer-token", usuario: { id: 3, username: "customer", email: "customer@example.com" },
  }));
  return renderHome(
    <Routes>
      <Route path="/carrito" element={<CarritoPage />} />
      <Route path="/checkout" element={<CheckoutPage />} />
    </Routes>,
    [path],
    queryClient,
  );
}

async function enterShipping(user: ReturnType<typeof userEvent.setup>) {
  for (const [label, value] of [
    ["Nombre completo del destinatario", "Avery Rivera"],
    ["Teléfono de contacto", "+57 300 555 0123"],
    ["Dirección completa", "Calle 10 # 12-34"],
    ["Código postal", "110111"],
  ]) {
    await user.type(await screen.findByRole("textbox", { name: new RegExp(label) }), value);
  }
  await user.selectOptions(screen.getByRole("combobox", { name: "Departamento" }), "Bogotá");
  await user.selectOptions(screen.getByRole("combobox", { name: "Ciudad o municipio" }), "Bogotá");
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
  const games = await screen.findByRole("list", { name: "Juegos en el carrito" });
  const cover = within(games).getByRole("img", { name: "Portada de Aventura" });
  expect(cover).toHaveAttribute("src", "/media/portadas/aventura.jpg");
  fireEvent.error(cover);
  expect(cover).toHaveAttribute("src", COVER_FALLBACK);
  expect(within(games).getByRole("link", { name: "Aventura" })).toHaveAttribute("href", "/productos/7");
  expect(within(games).getByText("PC")).toBeVisible();
  await user.click(await screen.findByRole("button", { name: "Reducir cantidad de Aventura" }));
  await user.click(await screen.findByRole("link", { name: "Continuar al checkout" }));
  const summary = await screen.findByRole("region", { name: "Resumen del pedido" });
  expect(within(summary).getByRole("img", { name: "Portada de Aventura" })).toHaveAttribute("src", "/media/portadas/aventura.jpg");
  expect(within(summary).queryByRole("button", { name: "Aumentar cantidad de Aventura" })).toBeNull();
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
  expect(screen.getByRole("combobox", { name: "Ciudad o municipio" })).toHaveValue("Bogotá");
  expect(screen.getByRole("button", { name: "Confirmar pedido" })).toBeDisabled();
});

it("offers Colombia only and clears the municipality when the department changes", async () => {
  const user = userEvent.setup();
  server.use(http.get("*/api/v1/checkout/", () => reviewResponse()));
  startAt();
  const country = await screen.findByRole("combobox", { name: "País" });
  const department = screen.getByRole("combobox", { name: "Departamento" });
  const municipality = screen.getByRole("combobox", { name: "Ciudad o municipio" });
  expect(within(country).getAllByRole("option")).toHaveLength(1);
  expect(country).toHaveValue("Colombia");
  expect(municipality).toBeDisabled();
  await user.selectOptions(department, await within(department).findByRole("option", { name: "Bogotá" }));
  await user.selectOptions(municipality, "Bogotá");
  await user.selectOptions(department, "Antioquia");
  expect(municipality).toHaveValue("");
  expect(within(municipality).queryByRole("option", { name: "Bogotá" })).toBeNull();
  await user.selectOptions(municipality, "Medellín");
  expect(municipality).toHaveValue("Medellín");
});

it("validates different card numbers in the browser and sends only the selected brand", async () => {
  const user = userEvent.setup();
  const payloads: unknown[] = [];
  server.use(
    http.get("*/api/v1/checkout/", () => reviewResponse(2, true, [paymentOption, cardOption])),
    http.get("*/api/v1/pedidos/16/invoice/metadata/", () => HttpResponse.json({
      success: true,
      data: { number: "AZ-00000073", issued_on: "2026-12-11", order_id: 16, payment_status: "paid" },
    })),
    http.post("*/api/v1/checkout/", async ({ request }) => {
      payloads.push(await request.json());
      return HttpResponse.json({ success: true, data: {
        order_id: 16, total: "4000.00", payment_status: "paid", payment_method: cardOption,
      } }, { status: 201 });
    }),
  );
  startAt();
  await enterShipping(user);
  expect(screen.queryByLabelText(/número de tarjeta/i)).toBeNull();
  await user.click(screen.getByRole("radio", { name: /tarjeta de crédito o débito/i }));
  const visa = screen.getByRole("radio", { name: "Visa" });
  const mastercard = screen.getByRole("radio", { name: "Mastercard" });
  expect(screen.queryByRole("button", { name: "Usar datos de prueba" })).toBeNull();
  expect(screen.queryByText(/modo de prueba|simulación/i)).toBeNull();
  await user.click(visa);
  expect(visa).toBeChecked();
  await user.type(screen.getByLabelText(/nombre del titular/i), "Carlos");
  const number = screen.getByLabelText(/número de tarjeta/i);
  await user.type(number, "4000000000000000006");
  expect(number).toHaveValue("4000 0000 0000 0000 006");
  await user.type(screen.getByLabelText(/vencimiento/i), `12${String(new Date().getFullYear() + 1).slice(-2)}`);
  await user.type(screen.getByLabelText(/código de seguridad/i), "123");
  await user.click(mastercard);
  expect(mastercard).toBeChecked();
  expect(visa).not.toBeChecked();
  const confirm = screen.getByRole("button", { name: /^Pagar .*4[.,]000/ });
  await user.click(confirm);
  expect(await screen.findByText("Revisa la longitud y la marca del número de tarjeta.")).toBeVisible();
  expect(payloads).toHaveLength(0);
  const securityCode = screen.getByLabelText(/código de seguridad/i);
  expect(securityCode).toHaveValue("123");
  await user.clear(number);
  await user.type(number, "2223520043560015");
  await user.clear(securityCode);
  await user.type(securityCode, "998");
  await user.click(confirm);
  expect(await screen.findByText("Revisa los dígitos del número de tarjeta.")).toBeVisible();
  expect(payloads).toHaveLength(0);
  await user.clear(number);
  await user.type(number, "2223520043560014");
  await user.click(confirm);
  expect(await screen.findByText("Pago aprobado.")).toBeVisible();
  expect(payloads).toHaveLength(1);
  expect(payloads[0]).toMatchObject({ payment_method: "card_simulated", card_brand: "mastercard" });
  for (const field of ["card_number", "card_cvc", "card_expiry", "cardholder"]) {
    expect(payloads[0]).not.toHaveProperty(field);
  }
});

it("starts a new checkout for the same product and shows the new invoice", async () => {
  const user = userEvent.setup();
  const submissions: number[] = [];
  let currentCart = 16;
  const invoices: Record<number, string> = { 16: "AZ-00000073", 17: "AZ-00000074" };
  const cart = () => ({ ...cartResponse(), id: currentCart });
  server.use(
    http.get("*/api/v1/carrito/", () => HttpResponse.json({ success: true, data: cart() })),
    http.get("*/api/v1/checkout/", () => HttpResponse.json({
      success: true, data: { cart: cart(), revision, payment_methods: [paymentOption] },
    })),
    http.post("*/api/v1/checkout/", async ({ request }) => {
      const { cart_id } = await request.json() as { cart_id: number };
      submissions.push(cart_id);
      return HttpResponse.json({ success: true, data: {
        order_id: cart_id, total: "4000.00", payment_status: "pending", payment_method: paymentOption,
      } });
    }),
    http.get("*/api/v1/pedidos/:id/invoice/metadata/", ({ params }) => {
      const id = Number(params.id);
      return HttpResponse.json({ success: true, data: {
        number: invoices[id], issued_on: "2026-12-11", order_id: id, payment_status: "pending",
      } });
    }),
  );
  startAt("/checkout", new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } }));
  await enterShipping(user);
  await user.click(screen.getByRole("button", { name: "Confirmar pedido" }));
  expect(await screen.findByText(invoices[16])).toBeVisible();

  // The same product has since been added to a new cart.
  currentCart = 17;
  await user.click(screen.getByRole("link", { name: "Volver al carrito" }));
  await user.click(await screen.findByRole("link", { name: "Continuar al checkout" }));
  await enterShipping(user);
  await user.click(screen.getByRole("button", { name: "Confirmar pedido" }));
  expect(await screen.findByText(invoices[17])).toBeVisible();
  expect(submissions).toEqual([16, 17]);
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
