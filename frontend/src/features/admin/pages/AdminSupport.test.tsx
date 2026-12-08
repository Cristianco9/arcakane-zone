import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { server } from "../../../test/server";
import { AuthProvider } from "../../auth/AuthContext";
import { AdminSupportPage } from "./AdminSupportPage";

const contactsURL = "*/api/v1/soporte/contactos/";
const request = {
  id: 7,
  nombre: "Ana Pérez",
  email: "ana@example.com",
  telefono: "3001234567",
  asunto: "Pedido sin confirmar",
  mensaje: "No llega la confirmación de mi pedido.",
  usuario: 2,
  creado_en: "2026-09-15T18:00:00Z",
  atendido: false,
};

function list<T>(data: T[], page = 1, total_pages = 1) {
  return HttpResponse.json({
    success: true,
    data,
    pagination: { count: data.length, page, page_size: 20, total_pages, next: null, previous: null },
  });
}
function success<T>(data: T) { return HttpResponse.json({ success: true, data }); }
function fail(status: number, message: string) {
  return HttpResponse.json({ success: false, error: { message } }, { status });
}

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider><AdminSupportPage /></AuthProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("arkanezone.auth.session", JSON.stringify({
    portal: "admin",
    token: "test",
    usuario: { id: 1, username: "admin", email: "admin@example.com", rol_nombre: "administrador" },
  }));
  vi.restoreAllMocks();
});

it("consulta el detalle y ejecuta la acción de soporte permitida", async () => {
  let atendido = false;
  const patch = vi.fn();
  server.use(
    http.get(contactsURL, () => list([{ ...request, atendido }])),
    http.get(contactsURL + "7/", () => success({ ...request, atendido })),
    http.patch(contactsURL + "7/", async ({ request: patchRequest }) => {
      expect(await patchRequest.json()).toEqual({ atendido: true });
      patch();
      atendido = true;
      return success({ ...request, atendido });
    }),
  );
  const user = open();
  await screen.findByText("Pedido sin confirmar");
  await user.click(screen.getByRole("button", { name: "Ver detalle" }));
  await screen.findByRole("heading", { name: "Solicitud #7" });
  expect(screen.getAllByText(/No llega la confirmación/).length).toBeGreaterThan(0);
  expect(screen.getByText("3001234567")).toBeVisible();
  expect(screen.getByText("Ana Pérez")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Marcar como atendida" }));
  await screen.findByText("Solicitud marcada como atendida.");
  expect(patch).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.getByRole("button", { name: "Reabrir solicitud" })).toBeVisible());
  expect(screen.getAllByText("Atendida").length).toBeGreaterThan(0);
});

it("pagina las solicitudes en el servidor y presenta el estado vacío", async () => {
  server.use(http.get(contactsURL, ({ request: listRequest }) => {
    const page = new URL(listRequest.url).searchParams.get("page");
    return page === "2" ? list([], 2, 2) : list([request], 1, 2);
  }));
  const user = open();
  await screen.findByText("Pedido sin confirmar");
  await user.click(screen.getByRole("button", { name: "Página siguiente" }));
  await screen.findByText("No hay solicitudes");
});

it("maneja errores de autorización sin mostrar solicitudes", async () => {
  server.use(http.get(contactsURL, () => fail(403, "No tienes permiso para consultar soporte.")));
  open();
  expect(await screen.findByText("No tienes permiso para consultar soporte.")).toBeVisible();
  expect(screen.queryByText("Pedido sin confirmar")).toBeNull();
});
