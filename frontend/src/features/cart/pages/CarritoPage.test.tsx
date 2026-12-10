import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { expect, it } from "vitest";
import { renderHome } from "../../../test/renderHome";
import { server } from "../../../test/server";
import { CarritoPage } from "./CarritoPage";

it.each([201, 409])("confirma con el token y actualiza el carrito después de HTTP %i", async status => {
  localStorage.setItem("arkanezone.auth.session", JSON.stringify({
    token: "cliente-token", usuario: { id: 3, username: "cliente", email: "cliente@example.com" },
  }));
  let confirmado = false;
  server.use(
    http.get("*/api/v1/carrito/", () => HttpResponse.json({ success: true, data: {
      detalles: confirmado ? [] : [{ id: 9, oferta: 2, cantidad: 1, titulo_snapshot: "Aventura", precio_unitario: "2000.00" }],
    } })),
    http.post("*/api/v1/carrito/confirmar/", ({ request }) => {
      expect(request.headers.get("Authorization")).toBe("Token cliente-token");
      confirmado = status === 201;
      return HttpResponse.json(confirmado
        ? { success: true, data: { id: 16, estado: "confirmado", total: "2000.00" } }
        : { success: false, error: { message: "Stock insuficiente" } }, { status });
    }),
  );
  renderHome(
    <Routes>
      <Route path="/carrito" element={<CarritoPage />} />
      <Route path="/checkout" element={<CarritoPage checkout />} />
    </Routes>,
    ["/carrito"],
  );
  expect(screen.queryByRole("button", { name: "Confirmar pedido" })).toBeNull();
  await userEvent.click(await screen.findByRole("link", { name: "Continuar al checkout" }));
  expect(await screen.findByRole("heading", { name: "Revisar pedido" })).toBeVisible();
  await userEvent.click(await screen.findByRole("button", { name: "Confirmar pedido" }));
  if (status === 201) {
    expect(await screen.findByRole("status")).toHaveTextContent("Pedido #16 confirmado");
    expect(screen.queryByRole("button", { name: "Confirmar pedido" })).toBeNull();
  } else {
    expect(await screen.findByRole("alert")).toHaveTextContent("Stock insuficiente");
    expect(screen.getByText("Aventura")).toBeVisible();
  }
});
