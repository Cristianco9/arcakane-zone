import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import type { UsuarioSesion } from "../types";
import { useAuth } from "../AuthContext";
import { CuentaLayout } from "./CuentaLayout";

vi.mock("../AuthContext", () => ({
  useAuth: vi.fn(),
}));

const USUARIO: UsuarioSesion = {
  id: 2,
  username: "lucia",
  email: "lucia@arcakane.test",
  first_name: "Lucía",
  last_name: "Gómez",
  telefono: "",
  direccion: "",
  foto: null,
  rol: 1,
  rol_nombre: "cliente",
  date_joined: "2026-01-01T10:00:00Z",
};

function configurarAuth(logout: () => Promise<void>) {
  vi.mocked(useAuth).mockReturnValue({
    user: USUARIO,
    token: "tok-1",
    expiresAt: null,
    isAuthenticated: true,
    isAdmin: false,
    adminSession: false,
    leaveAdminSession: vi.fn(),
    clearSession: vi.fn(),
    setSession: vi.fn(),
    updateUser: vi.fn(),
    logout,
  });
}

function renderLayout(logout: () => Promise<void>) {
  configurarAuth(logout);

  render(
    <MemoryRouter initialEntries={["/perfil"]}>
      <Routes>
        <Route path="/iniciar-sesion" element={<p>Pantalla de inicio de sesión</p>} />
        <Route element={<CuentaLayout />}>
          <Route path="/perfil" element={<p>Contenido del perfil</p>} />
          <Route path="/pedidos" element={<p>Contenido de pedidos</p>} />
          <Route path="/cambiar-contrasena" element={<p>Contenido de contraseña</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("CuentaLayout", () => {
  it("muestra el menú lateral y el contenido de la ruta activa", () => {
    renderLayout(vi.fn().mockResolvedValue(undefined));

    expect(
      screen.getByRole("navigation", { name: "Menú de cuenta" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Mi perfil" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Mis pedidos" })).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Cambiar contraseña" }),
    ).toBeVisible();
    expect(screen.getByText("Contenido del perfil")).toBeInTheDocument();
  });

  it("navigates to login without waiting for token revocation", async () => {
    const user = userEvent.setup();
    const logout = vi.fn(() => new Promise<void>(() => {}));
    renderLayout(logout);

    await user.click(screen.getByRole("button", { name: "Cerrar sesión" }));

    await waitFor(() => {
      expect(logout).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByText("Pantalla de inicio de sesión"),
    ).toBeInTheDocument();
  });
});
