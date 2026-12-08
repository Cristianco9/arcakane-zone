import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { server } from "../../../test/server";
import { AuthProvider } from "../../auth/AuthContext";
import { AdminPedidosPage } from "./AdminPedidosPage";

const url = "*/api/v1/pedidos/";
const pedido = {
  id: 42, cliente_username: "ana", creado_en: "2026-12-01T14:00:00Z", total: "2000.00", estado: "confirmado",
  detalles: [{ id: 1, titulo_snapshot: "Aventura", plataforma_snapshot: "PC", cantidad: 2, precio_unitario: "1000.00", subtotal: "2000.00" }],
};
const success = (data: unknown) => HttpResponse.json({ success: true, data });
const list = (data: unknown[], page = 1) => HttpResponse.json({
  success: true, data, pagination: { page, count: data.length, total_pages: 2 },
});

function abrir() {
  render(<QueryClientProvider client={new QueryClient()}><AuthProvider><AdminPedidosPage /></AuthProvider></QueryClientProvider>);
  return userEvent.setup();
}

beforeEach(() => {
  localStorage.setItem("arkanezone.auth.session", JSON.stringify({
    portal: "admin", token: "test",
    usuario: { id: 1, username: "admin", email: "admin@example.com", rol_nombre: "administrador" },
  }));
});

it("consulta líneas e historial, confirma la cancelación y refresca el listado", async () => {
  let estado = "confirmado";
  const post = vi.fn();
  server.use(
    http.get(url, () => list([{ ...pedido, estado }])),
    http.get(url + "42/", () => success({ ...pedido, estado })),
    http.get(url + "42/historial/", () => success(estado === "confirmado" ? [] : [{
      desde: "confirmado", hacia: estado, fecha: pedido.creado_en, actor: { tipo: "administracion", usuario: "admin" }, observacion: "Duplicado",
    }])),
    http.post(url + "42/transicion/", async ({ request }) => {
      post(await request.json());
      estado = "cancelado";
      return success({ ...pedido, estado });
    }),
  );
  const user = abrir();
  await user.click(await screen.findByRole("button", { name: "Ver pedido #42" }));
  expect(await screen.findByText("Aventura")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Cancelar pedido" }));
  await user.click(screen.getByRole("button", { name: "Conservar pedido" }));
  expect(post).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Cancelar pedido" }));
  await user.type(screen.getByLabelText("Observación (opcional)"), "Duplicado");
  await user.click(screen.getByRole("button", { name: "Confirmar cancelación" }));
  expect(await screen.findByText("confirmado → cancelado")).toBeVisible();
  expect(post).toHaveBeenCalledExactlyOnceWith({ estado: "cancelado", observacion: "Duplicado" });
  expect(screen.queryByRole("button", { name: "Cancelar pedido" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Volver a pedidos" }));
  expect(await screen.findByRole("cell", { name: "cancelado" })).toBeVisible();
});

it("combina filtros antes de paginar y vuelve a la primera página", async () => {
  const consultas: URLSearchParams[] = [];
  server.use(http.get(url, ({ request }) => {
    const params = new URL(request.url).searchParams;
    consultas.push(params);
    return list(params.has("q") ? [] : [pedido], Number(params.get("page")));
  }));
  const user = abrir();
  await user.click(await screen.findByRole("button", { name: "Página siguiente" }));
  await waitFor(() => expect(consultas.at(-1)?.get("page")).toBe("2"));
  await user.type(screen.getByLabelText("Identificador o cliente"), "ana");
  fireEvent.change(screen.getByLabelText("Fecha de creación"), { target: { value: "2026-12-02" } });
  await user.selectOptions(screen.getByLabelText("Estado"), "pagado");
  await user.click(screen.getByRole("button", { name: "Aplicar filtros" }));
  expect(await screen.findByText("No se encontraron pedidos")).toBeVisible();
  expect(Object.fromEntries(consultas.at(-1)!)).toMatchObject({ page: "1", q: "ana", estado: "pagado", fecha: "2026-12-02" });
});

it.each([400, 403, 409])("muestra el rechazo HTTP %i de una transición", async status => {
  server.use(
    http.get(url, () => list([pedido])),
    http.get(url + "42/", () => success(pedido)),
    http.get(url + "42/historial/", () => success([])),
    http.post(url + "42/transicion/", () => HttpResponse.json({
      success: false, error: { message: "Cambio rechazado" },
    }, { status })),
  );
  const user = abrir();
  await user.click(await screen.findByRole("button", { name: "Ver pedido #42" }));
  await user.click(await screen.findByRole("button", { name: "Cancelar pedido" }));
  await user.click(screen.getByRole("button", { name: "Confirmar cancelación" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Cambio rechazado");
  expect(screen.queryByText("Pedido #42 cancelado.")).toBeNull();
});
