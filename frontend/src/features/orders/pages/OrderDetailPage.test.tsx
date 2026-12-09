import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import { routes } from "../../../app/routes";
import { pedidoApi, pedidoDetalleHandler } from "../../../test/orderHandlers";
import { renderHome } from "../../../test/renderHome";
import { iniciarSesion } from "../../../test/session";
import { server } from "../../../test/server";
import { OrderDetailPage } from "./OrderDetailPage";

function renderDetalle(
  id = "42",
  state?: Record<string, unknown>,
) {
  const entry = state
    ? { pathname: routes.orderDetail(id), state }
    : routes.orderDetail(id);
  return renderHome(
    <Routes>
      <Route path={`${routes.orders}/:id`} element={<OrderDetailPage />} />
      <Route path={routes.orders} element={<p>Listado destino</p>} />
      <Route path={routes.login} element={<p>Login destino</p>} />
    </Routes>,
    [entry],
  );
}

describe("OrderDetailPage", () => {
  beforeEach(() => {
    localStorage.clear();
    server.use(pedidoDetalleHandler([pedidoApi()]));
  });

  it("sin sesión redirige al inicio de sesión", () => {
    renderDetalle();
    expect(screen.getByText("Login destino")).toBeInTheDocument();
  });

  it("muestra el identificador, estado, líneas y total", async () => {
    iniciarSesion();
    renderDetalle();

    expect(
      await screen.findByRole("heading", { name: "Pedido #42" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Confirmado")).toBeInTheDocument();
    expect(screen.getByText("Neon Drift")).toBeInTheDocument();
    expect(screen.getByText(/Total: \$100\.000/)).toBeInTheDocument();
  });

  it("muestra la confirmación con el identificador tras comprar", async () => {
    iniciarSesion();
    renderDetalle("42", { confirmado: true });

    expect(
      await screen.findByRole("heading", { name: "¡Compra confirmada!" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Tu pedido #42 quedó registrado en tu cuenta."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ver todos mis pedidos" }),
    ).toHaveAttribute("href", routes.orders);
  });

  it("no repite la confirmación si no viene del flujo de compra", async () => {
    iniciarSesion();
    renderDetalle();

    await screen.findByRole("heading", { name: "Pedido #42" });
    expect(
      screen.queryByRole("heading", { name: "¡Compra confirmada!" }),
    ).not.toBeInTheDocument();
  });

  it("muestra pedido no encontrado", async () => {
    iniciarSesion();
    server.use(pedidoDetalleHandler([]));
    renderDetalle("999");

    expect(
      await screen.findByRole("heading", { name: "Pedido no encontrado" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver mis pedidos" })).toHaveAttribute(
      "href",
      routes.orders,
    );
  });
});
