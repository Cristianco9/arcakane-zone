import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import type { UsuarioSesion } from "./types";
import { useAuth } from "./AuthContext";
import { RequireAuth } from "./RequireAuth";

vi.mock("./AuthContext", () => ({
  useAuth: vi.fn(),
}));

const USUARIO: UsuarioSesion = {
  id: 1,
  username: "cliente",
  email: "cliente@arcakane.test",
  first_name: "Cliente",
  last_name: "Demo",
  telefono: "",
  direccion: "",
  foto: null,
  rol: 1,
  rol_nombre: "cliente",
  date_joined: "2026-01-01T10:00:00Z",
};

function configurarAuth(user: UsuarioSesion | null) {
  vi.mocked(useAuth).mockReturnValue({
    user,
    token: user ? "tok-1" : null,
    expiresAt: null,
    isAuthenticated: Boolean(user),
    isAdmin: false,
    adminSession: false,
    leaveAdminSession: vi.fn(),
    clearSession: vi.fn(),
    setSession: vi.fn(),
    updateUser: vi.fn(),
    logout: vi.fn(),
  });
}

function renderRutaProtegida() {
  render(
    <MemoryRouter initialEntries={["/perfil"]}>
      <Routes>
        <Route path="/iniciar-sesion" element={<p>Pantalla de inicio de sesión</p>} />
        <Route element={<RequireAuth />}>
          <Route path="/perfil" element={<p>Contenido privado</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("RequireAuth", () => {
  it("redirige a iniciar sesión cuando no hay sesión", async () => {
    configurarAuth(null);

    renderRutaProtegida();

    expect(
      await screen.findByText("Pantalla de inicio de sesión"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Contenido privado")).not.toBeInTheDocument();
  });

  it("muestra el contenido cuando el usuario está autenticado", async () => {
    configurarAuth(USUARIO);

    renderRutaProtegida();

    expect(await screen.findByText("Contenido privado")).toBeInTheDocument();
    expect(
      screen.queryByText("Pantalla de inicio de sesión"),
    ).not.toBeInTheDocument();
  });
});
