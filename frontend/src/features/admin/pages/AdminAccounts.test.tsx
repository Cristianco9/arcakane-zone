import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, expect, it, vi } from "vitest";
import { server } from "../../../test/server";
import { AuthProvider } from "../../auth/AuthContext";
import { AdminUsersPage } from "./AdminUsersPage";
import { AdminRolesPage } from "./AdminRolesPage";

const ana = { id: 2, username: "ana", email: "ana@example.com", first_name: "Ana", last_name: "Pérez",
  roles: [1], is_active: true, telefono: "", direccion: "" };
const customer = { id: 1, nombre: "cliente", etiqueta: "Cliente", codigo: "cliente", activo: true, descripcion: "", es_base: true, tiene_usuarios: true };
const support = { ...customer, id: 2, nombre: "soporte", codigo: "soporte", etiqueta: "Soporte técnico", es_base: false, tiene_usuarios: false };
const rolesURL = "*/api/v1/roles/";
const usersURL = "*/api/v1/usuarios/";
function list<T>(data: T[], page = 1, total_pages = 1) {
  return HttpResponse.json({ success: true, data, pagination: { count: data.length, page, total_pages } });
}
function success<T>(data: T) { return HttpResponse.json({ success: true, data }); }
function fail(status: number, message: string, details?: Record<string, string[]>) {
  return HttpResponse.json({ success: false, error: { message, details } }, { status });
}
function open(page: "users" | "roles" = "users") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><AuthProvider>
    {page === "users" ? <AdminUsersPage /> : <AdminRolesPage />}
  </AuthProvider></QueryClientProvider>);
  return userEvent.setup();
}
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("arkanezone.auth.session", JSON.stringify({ portal: "admin", token: "test", usuario: { ...ana, id: 1 } }));
  vi.spyOn(window, "confirm").mockReturnValue(true);
  server.use(
    http.get(rolesURL, () => list([customer, support])),
    http.get(usersURL, ({ request }) => request.headers.get("Authorization") === "Bearer test" ? list([ana]) : fail(401, "Sesión inválida")),
    http.get(usersURL + "2/", () => success(ana)),
  );
});

it("combina búsqueda y filtros, pagina en el servidor y muestra el resultado vacío", async () => {
  const queries: URLSearchParams[] = [];
  server.use(http.get(usersURL, ({ request }) => {
    const params = new URL(request.url).searchParams;
    queries.push(params);
    return params.get("page") === "2" ? list([], 2, 2) : list([ana], 1, 2);
  }));
  const user = open();
  await screen.findByText("Ana Pérez");
  await user.type(screen.getByLabelText(/Buscar por/), "ana");
  await user.click(screen.getByRole("button", { name: "Buscar" }));
  await user.selectOptions(screen.getByLabelText("Filtrar por rol"), "2");
  await user.selectOptions(screen.getByLabelText("Filtrar por estado"), "false");
  await user.click(await screen.findByRole("button", { name: "Página siguiente" }));
  await screen.findByText("No se encontraron usuarios.");
  expect(Object.fromEntries(queries.at(-1)!)).toMatchObject({ q: "ana", rol: "2", activo: "false", page: "2" });
});

it("crea una cuenta con varios roles, valida contraseñas y refresca usuarios", async () => {
  const created = { ...ana, id: 3, username: "rosa", roles: [1, 2] };
  let saved = false;
  const submitted = vi.fn();
  server.use(http.get(usersURL, () => list(saved ? [created] : [])),
    http.post(usersURL, async ({ request }) => {
      submitted(await request.json()); saved = true; return success(created);
    }));
  const user = open();
  await screen.findByText("No se encontraron usuarios.");
  await user.click(screen.getByRole("button", { name: "Crear usuario" }));
  await user.type(screen.getByLabelText("Nombre de usuario"), "rosa");
  await user.click(screen.getByLabelText("Cliente"));
  await user.click(screen.getByLabelText("Soporte técnico"));
  await user.type(screen.getByLabelText("Contraseña", { exact: true }), "Primera123!");
  const confirm = screen.getByLabelText("Confirmar contraseña");
  await user.type(confirm, "Segunda123!");
  await user.click(screen.getByRole("button", { name: "Guardar usuario" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("no coinciden");
  expect(submitted).not.toHaveBeenCalled();
  await user.clear(confirm);
  await user.type(confirm, "Primera123!");
  await user.click(screen.getByRole("button", { name: "Guardar usuario" }));
  await screen.findByText(/@rosa/);
  expect(submitted.mock.calls[0]?.[0]).toMatchObject({ username: "rosa", roles: [1, 2], password_confirm: "Primera123!" });
});

it("edita únicamente los campos modificados y muestra errores de campo y de permiso", async () => {
  let calls = 0;
  server.use(http.patch(usersURL + "2/", async ({ request }) => {
    expect(await request.json()).toEqual({ email: "nuevo@example.com" });
    calls++;
    if (calls === 1) return fail(400, "Datos inválidos", { email: ["Correo ya registrado."] });
    if (calls === 2) return fail(403, "Operación no permitida.");
    return success(ana);
  }));
  const user = open();
  await user.click(await screen.findByRole("button", { name: "Editar" }));
  const email = await screen.findByLabelText("Correo electrónico");
  await user.clear(email);
  await user.type(email, "nuevo@example.com");
  const save = screen.getByRole("button", { name: "Guardar usuario" });
  await user.click(save);
  expect(await screen.findByText("Correo ya registrado.")).toBeVisible();
  expect(email).toHaveAttribute("aria-invalid", "true");
  await user.click(save);
  await screen.findByText("Operación no permitida.");
  await user.click(save);
  await screen.findByText("Cuenta guardada.");
});

it("impide autodesactivarse, respeta la confirmación y presenta el conflicto del último administrador", async () => {
  const post = vi.fn();
  let active = true;
  server.use(http.get(usersURL, () => list([{ ...ana, id: 1, username: "yo" }, { ...ana, is_active: active }])),
    http.post(usersURL + "2/desactivar/", () => {
      post(); if (post.mock.calls.length === 1) return fail(409, "Último administrador activo.");
      active = false; return success({ ...ana, is_active: false });
    }), http.post(usersURL + "2/activar/", () => { active = true; return success(ana); }));
  const user = open();
  const buttons = await screen.findAllByRole("button", { name: "Desactivar" });
  expect(buttons[0]).toBeDisabled();
  vi.mocked(window.confirm).mockReturnValueOnce(false);
  await user.click(buttons[1]); expect(post).not.toHaveBeenCalled();
  await user.click(buttons[1]); await screen.findByText("Último administrador activo.");
  await user.click(buttons[1]);
  await user.click(await screen.findByRole("button", { name: "Activar" }));
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Desactivar" })).toHaveLength(2));
});

it("consulta el historial y limita los detalles visibles a campos permitidos", async () => {
  server.use(http.get(usersURL + "2/auditoria/", () => list([{ id: 9, actor_username: "operador", accion_nombre: "Roles actualizados",
    fecha_hora: "2026-09-15T18:00:00Z", detalles: { roles: { antes: ["cliente"], despues: ["soporte"] },
      datos: { first_name: { antes: "Ana", despues: "Beatriz" }, email: { antes: "privado@example.com", despues: "otro@example.com" } },
      token: "secreto", password: "oculto" } }])));
  const user = open();
  await user.click(await screen.findByRole("button", { name: "Historial" }));
  await screen.findByText("Roles actualizados");
  expect(screen.getByText(/cliente → soporte/)).toBeVisible();
  expect(screen.getByText(/Nombre · Ana → Beatriz/)).toBeVisible();
  expect(screen.getByText(/operador/)).toBeVisible();
  expect(screen.queryByText(/privado@example|secreto|oculto/)).toBeNull();
});

it("actualiza los permisos de eliminación si otra sesión asigna el rol", async () => {
  let assigned = false;
  server.use(http.get(rolesURL, ({ request }) => {
    const page = new URL(request.url).searchParams.get("page");
    return page === "2" ? list([{ ...support, tiene_usuarios: assigned }], 2, 2) : list([customer], 1, 2);
  }), http.delete(rolesURL + "2/", () => {
    assigned = true;
    return fail(409, "El rol tiene usuarios asignados.");
  }));
  const user = open("roles");
  const card = (await screen.findByText("Soporte técnico")).closest("li")!;
  await user.click(within(card).getByRole("button", { name: "Eliminar" }));
  await screen.findByText("El rol tiene usuarios asignados.");
  expect(within(card).getByRole("button", { name: "Eliminar" })).toBeDisabled();
});

it("rechaza una respuesta de cuentas incompatible con el contrato", async () => {
  server.use(http.get(usersURL, () => list([{ username: "incompleto" }])));
  open();
  expect(await screen.findByRole("alert")).toHaveTextContent("formato inesperado");
  expect(screen.queryByText(/@incompleto/)).toBeNull();
});

it("crea, edita y elimina roles libres e impide eliminar roles base o asignados", async () => {
  let data = [customer, { ...support, tiene_usuarios: true }];
  const label = "Auditoría";
  const added = { ...support, id: 3, codigo: "auditor", nombre: "auditor", etiqueta: label };
  server.use(http.get(rolesURL, () => list(data)),
    http.post(rolesURL, async ({ request }) => {
      expect(await request.json()).toMatchObject({ nombre: label, codigo: "auditor", activo: true });
      data = [...data, added]; return success({ ...added, nombre: label });
    }), http.patch(rolesURL + "3/", async ({ request }) => {
      expect(await request.json()).toEqual({ descripcion: "Revisa cambios" });
      data = data.map(item => item.id === 3 ? { ...item, descripcion: "Revisa cambios" } : item);
      return success({ ...added, nombre: label });
    }), http.delete(rolesURL + "3/", () => { data = data.filter(item => item.id !== 3); return new HttpResponse(null, { status: 204 }); }));
  const user = open("roles");
  await screen.findByText("Soporte técnico");
  for (const button of screen.getAllByRole("button", { name: "Eliminar" })) expect(button).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Crear rol" }));
  await user.type(screen.getByLabelText("Nombre del rol"), label);
  await user.type(screen.getByLabelText("Código"), "auditor");
  await user.click(screen.getByRole("button", { name: "Guardar rol" }));
  const card = (await screen.findByRole("heading", { name: label })).closest("li")!;
  await user.click(within(card).getByRole("button", { name: "Editar" }));
  await user.type(screen.getByLabelText("Descripción"), "Revisa cambios");
  await user.click(screen.getByRole("button", { name: "Guardar rol" }));
  const updated = (await screen.findByText("Revisa cambios")).closest("li")!;
  await user.click(within(updated).getByRole("button", { name: "Eliminar" }));
  await screen.findByText("Rol eliminado.");
  expect(screen.queryByText(label)).toBeNull();
});
