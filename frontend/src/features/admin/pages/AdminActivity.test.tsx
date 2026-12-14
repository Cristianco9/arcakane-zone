import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { server } from "../../../test/server";
import { AuthProvider } from "../../auth/AuthContext";
import { AdminActivityPage } from "./AdminActivityPage";

const auditURL = "*/api/v1/auditoria/administrativa/";
const event = {
  id: 3,
  actor: 1,
  actor_username: "admin",
  accion: "cuentas.rol_creado",
  tipo_recurso: "cuentas.rol",
  recurso_id: "soporte",
  fecha_hora: "2026-09-15T18:00:00Z",
  resultado: "exito" as const,
  metadatos: {
    codigo: "soporte",
    status_code: 201,
    detalle: { cantidad: 2 },
    email: "privado@example.com",
    password: "oculto",
    token: "secreto",
  },
  direccion_ip: "10.0.0.1",
  request_id: "req-1",
  auditoria_cuenta_ref: "9",
  historial_pedido_ref: "",
  movimiento_inventario_ref: "",
};

function list<T>(data: T[], page = 1, total_pages = 1) {
  return HttpResponse.json({
    success: true,
    data,
    pagination: { count: data.length, page, page_size: 20, total_pages, next: null, previous: null },
  });
}

function fail(status: number, message: string) {
  return HttpResponse.json({ success: false, error: { message } }, { status });
}

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider><AdminActivityPage /></AuthProvider>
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

it("muestra eventos reales y limita el detalle a metadatos seguros", async () => {
  server.use(http.get(auditURL, () => list([event])));
  const user = open();
  await screen.findByText("cuentas.rol_creado");
  const table = screen.getByRole("table", { name: "Bitácora administrativa" });
  expect(within(table).getByRole("cell", { name: /admin/ })).toBeVisible();
  expect(within(table).getByText("cuentas.rol")).toBeVisible();
  expect(within(table).getByText("#soporte")).toBeVisible();
  expect(within(table).getByText("Éxito")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Ver detalle" }));
  expect(screen.getByText("Detalle del evento #3")).toBeVisible();
  expect(screen.getByText("codigo")).toBeVisible();
  expect(screen.getByText("status_code")).toBeVisible();
  expect(screen.getByText("detalle.cantidad")).toBeVisible();
  expect(screen.queryByText(/privado@example|oculto|secreto|10\.0\.0\.1|req-1/)).toBeNull();
});

it("envía los filtros del contrato, pagina en el servidor y muestra el vacío", async () => {
  const queries: URLSearchParams[] = [];
  server.use(http.get(auditURL, ({ request }) => {
    const params = new URL(request.url).searchParams;
    queries.push(params);
    return params.get("page") === "2" ? list([], 2, 2) : list([event], 1, 2);
  }));
  const user = open();
  await screen.findByText("cuentas.rol_creado");
  await user.type(screen.getByLabelText("Acción"), "cuentas.rol_creado");
  await user.type(screen.getByLabelText("Actor (ID)"), "1");
  await user.type(screen.getByLabelText("Tipo de recurso"), "cuentas.rol");
  await user.type(screen.getByLabelText("ID del recurso"), "soporte");
  await user.selectOptions(screen.getByLabelText("Resultado"), "exito");
  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-09-01" } });
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-09-30" } });
  await user.click(screen.getByRole("button", { name: "Aplicar filtros" }));

  await waitFor(() => expect(queries.at(-1)?.get("accion")).toBe("cuentas.rol_creado"));
  expect(Object.fromEntries(queries.at(-1)!)).toMatchObject({
    accion: "cuentas.rol_creado", actor: "1", tipo_recurso: "cuentas.rol", recurso_id: "soporte",
    resultado: "exito", fecha_inicio: "2026-09-01", fecha_fin: "2026-09-30", page: "1", page_size: "20",
  });

  await user.click(await screen.findByRole("button", { name: "Página siguiente" }));
  await screen.findByText("No hay eventos");
  expect(queries.at(-1)?.get("page")).toBe("2");
  expect(queries.at(-1)?.get("accion")).toBe("cuentas.rol_creado");
});

it("valida el periodo antes de consultar y presenta errores de autorización", async () => {
  const queries: URLSearchParams[] = [];
  server.use(http.get(auditURL, ({ request }) => {
    queries.push(new URL(request.url).searchParams);
    return fail(403, "No tienes permiso para consultar la actividad.");
  }));
  const user = open();
  await screen.findByText("No tienes permiso para consultar la actividad.");
  const before = queries.length;

  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-09-30" } });
  fireEvent.change(screen.getByLabelText("Hasta"), { target: { value: "2026-09-01" } });
  await user.click(screen.getByRole("button", { name: "Aplicar filtros" }));
  expect(screen.getByText(/La fecha final debe ser igual o posterior/)).toBeVisible();
  expect(queries).toHaveLength(before);
});
