import { screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { routes } from "../../../app/routes";
import { pedidoApi, pedidosHandler } from "../../../test/orderHandlers";
import { renderHome } from "../../../test/renderHome";
import { iniciarSesion } from "../../../test/session";
import { server } from "../../../test/server";
import { OrdersPage } from "./OrdersPage";

function renderPedidos() {
  return renderHome(
    <Routes>
      <Route path={routes.orders} element={<OrdersPage />} />
      <Route path={routes.login} element={<p>Login destino</p>} />
      <Route path={`${routes.orders}/:id`} element={<p>Detalle destino</p>} />
    </Routes>,
    [routes.orders],
  );
}

describe("OrdersPage", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("sin sesión redirige al inicio de sesión", () => {
    renderPedidos();
    expect(screen.getByText("Login destino")).toBeInTheDocument();
  });

  it("muestra los pedidos con su estado", async () => {
    iniciarSesion();
    server.use(
      pedidosHandler([
        pedidoApi({ id: 42, estado: "confirmado" }),
        pedidoApi({ id: 43, estado: "enviado", total: "50000.00" }),
      ]),
    );
    renderPedidos();

    expect(await screen.findByText("Pedido #42")).toBeInTheDocument();
    expect(screen.getByText("Pedido #43")).toBeInTheDocument();
    expect(screen.getByText("Confirmado")).toBeInTheDocument();
    expect(screen.getByText("Enviado")).toBeInTheDocument();
    expect(screen.getByText("$50.000")).toBeInTheDocument();
  });

  it("excluye el carrito pendiente del historial", async () => {
    iniciarSesion();
    server.use(pedidosHandler([pedidoApi({ id: 7, estado: "pendiente" })]));
    renderPedidos();

    expect(
      await screen.findByRole("heading", { name: "Aún no tienes pedidos" }),
    ).toBeInTheDocument();
  });

  it("muestra la vista vacía con acceso al catálogo", async () => {
    iniciarSesion();
    server.use(pedidosHandler([]));
    renderPedidos();

    expect(
      await screen.findByRole("heading", { name: "Aún no tienes pedidos" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Explorar el catálogo" })).toHaveAttribute(
      "href",
      routes.catalog,
    );
  });

  it("muestra el error y permite reintentar", async () => {
    iniciarSesion();
    server.use(
      http.get("*/api/v1/pedidos/", () =>
        HttpResponse.json({ success: false }, { status: 500 }),
      ),
    );
    renderPedidos();

    expect(
      await screen.findByRole("heading", {
        name: "No se pudieron cargar tus pedidos",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });
});
