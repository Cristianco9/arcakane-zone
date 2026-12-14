import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { server } from "../../../test/server";
import { AuthProvider } from "../../auth/AuthContext";
import { ThemeProvider } from "../../theme/ThemeContext";
import { AdminLayout } from "../layout/AdminLayout";
import { useVentasReport } from "../hooks/useAdminReports";
import { AdminLoginPage } from "./AdminLoginPage";

const key = "arkanezone.auth.session";
const session = {
  token: "token-prueba", expires_at: new Date(Date.now() + 3600000).toISOString(),
  usuario: { id: 1, username: "ana", email: "", first_name: "", last_name: "", roles: [4] },
};

function Sales() {
  useVentasReport({});
  return <h1>Informe de ventas</h1>;
}

function openPortal(pathname: string, from?: string) {
  const router = createMemoryRouter([
    { path: "/admin/login", element: <AdminLoginPage /> },
    { path: "/admin", element: <AdminLayout />, children: [
      { index: true, element: <h1>Dashboard</h1> },
      { path: "ventas", element: <Sales /> },
      { path: "pedidos", element: <h1>Pedidos</h1> },
    ] },
    { path: "/", element: <h1>Tienda</h1> },
  ], { initialEntries: ["/admin", { pathname, state: { from } }] });
  render(<QueryClientProvider client={new QueryClient()}>
    <AuthProvider><ThemeProvider><RouterProvider router={router} /></ThemeProvider></AuthProvider>
  </QueryClientProvider>);
  return router;
}

beforeEach(() => {
  localStorage.clear();
  server.use(
    http.get("*/api/v1/roles/", ({ request }) => HttpResponse.json(
      { success: true, data: [] }, { status: request.headers.get("Authorization") === "Bearer token-prueba" ? 200 : 401 },
    )),
    http.get("*/api/v1/reportes/ventas/", () => HttpResponse.json({ success: true, data: {} })),
    http.post("*/api/v1/auth/admin/login/", () => HttpResponse.json({ success: true, data: session })),
  );
});

async function fillForm() {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText("Usuario"), "ana");
  await user.type(screen.getByLabelText("Contraseña"), "clave");
  return user;
}

it("retoma pedidos al iniciar sesión desde la ruta protegida", async () => {
  openPortal("/admin/pedidos");
  const user = await fillForm();
  await user.click(screen.getByRole("button", { name: "Entrar al panel" }));
  expect(await screen.findByRole("heading", { name: "Pedidos" })).toBeVisible();
});

it("retoma ventas, revoca el token y bloquea Atrás después del cierre", async () => {
  const logout = vi.fn();
  server.use(http.post("*/api/v1/auth/logout/", ({ request }) => {
    logout(request.headers.get("Authorization"));
    return HttpResponse.json({ success: true });
  }));
  const router = openPortal("/admin/ventas");
  const user = await fillForm();
  expect(router.state.location.pathname).toBe("/admin/login");
  await user.click(screen.getByRole("button", { name: "Entrar al panel" }));
  await screen.findByRole("heading", { name: "Informe de ventas" });
  await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));
  await waitFor(() => expect(logout).toHaveBeenCalledWith("Bearer token-prueba"));
  expect(localStorage.getItem(key)).toBeNull();
  await act(() => router.navigate(-1));
  await screen.findByRole("heading", { name: "Acceso administrativo" });
  expect(screen.queryByText("Dashboard")).toBeNull();
});

it("exige los campos, alterna la contraseña y bloquea envíos simultáneos", async () => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => { finish = resolve; });
  const login = vi.fn();
  server.use(http.post("*/api/v1/auth/admin/login/", async ({ request }) => {
    login(await request.json());
    await pending;
    return HttpResponse.json({ success: true, data: session });
  }));
  openPortal("/admin/login", "//otro.example");
  const button = screen.getByRole("button", { name: "Entrar al panel" });
  await userEvent.click(button);
  expect(screen.getByLabelText("Usuario")).toBeInvalid();
  const user = await fillForm();
  await user.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
  expect(screen.getByLabelText("Contraseña")).toHaveAttribute("type", "text");
  await user.click(button);
  expect(button).toBeDisabled();
  fireEvent.submit(button.closest("form")!);
  finish();
  await screen.findByText("Dashboard");
  expect(login.mock.calls).toEqual([[{ username: "ana", password: "clave" }]]);
});

it.each([401, 403, 429])("muestra un mensaje seguro para login HTTP %i", async (status) => {
  server.use(http.post("*/api/v1/auth/admin/login/", () =>
    HttpResponse.json({ success: false, error: { message: "detalle interno" } }, { status })));
  openPortal("/admin/login");
  const user = await fillForm();
  await user.click(screen.getByRole("button", { name: "Entrar al panel" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(status === 429 ? /Demasiados intentos/ : /credenciales/);
  expect(localStorage.getItem(key)).toBeNull();
});

it.each([401, 403])("respeta HTTP %i aunque el almacenamiento indique administrador", async (status) => {
  localStorage.setItem(key, JSON.stringify({ ...session, portal: "admin", usuario: { ...session.usuario, is_staff: true } }));
  server.use(http.get("*/api/v1/roles/", () => new HttpResponse(null, { status })));
  openPortal("/admin");
  expect(screen.queryByText("Dashboard")).toBeNull();
  await screen.findByText(status === 401 ? "Acceso administrativo" : "Tienda");
  if (status === 401) {
    expect(localStorage.getItem(key)).toBeNull();
  } else {
    const stored = JSON.parse(localStorage.getItem(key)!);
    expect(stored.token).toBe(session.token);
    expect(stored.portal).toBeUndefined();
  }
});

it.each([401, 403])("sale del panel si un informe devuelve HTTP %i", async (status) => {
  localStorage.setItem(key, JSON.stringify({ ...session, portal: "admin" }));
  server.use(http.get("*/api/v1/reportes/ventas/", () => new HttpResponse(null, { status })));
  openPortal("/admin/ventas");
  await screen.findByText(status === 401 ? "Acceso administrativo" : "Tienda");
});

it("retira el panel al vencer el token durante la sesión", async () => {
  localStorage.setItem(key, JSON.stringify({ ...session, portal: "admin", expires_at: new Date(Date.now() + 650).toISOString() }));
  openPortal("/admin");
  await screen.findByText("Dashboard");
  await screen.findByText("Acceso administrativo", {}, { timeout: 2500 });
  expect(localStorage.getItem(key)).toBeNull();
});

it("pide el login dedicado para un administrador con sesión comercial", async () => {
  localStorage.setItem(key, JSON.stringify(session));
  openPortal("/admin");
  await screen.findByText("Acceso administrativo");
});
