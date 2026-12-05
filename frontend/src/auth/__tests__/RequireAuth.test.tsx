import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import type { Usuario } from "../../api/client";
import { useAuth } from "../AuthContext";
import { RequireAuth } from "../RequireAuth";

vi.mock("../AuthContext", () => ({
  useAuth: vi.fn(),
}));

const USUARIO: Usuario = {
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

function renderRutaProtegida() {
  render(
    <MemoryRouter initialEntries={["/cuenta/perfil"]}>
      <Routes>
        <Route path="/login" element={<p>Pantalla de inicio de sesión</p>} />
        <Route element={<RequireAuth />}>
          <Route path="/cuenta/perfil" element={<p>Contenido privado</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("RequireAuth", () => {
  it("redirige a iniciar sesión cuando no hay sesión", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: null,
      status: "anonymous",
      login: vi.fn(),
      logout: vi.fn(),
      refreshUser: vi.fn(),
      updateUser: vi.fn(),
    });

    renderRutaProtegida();

    expect(
      await screen.findByText("Pantalla de inicio de sesión"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Contenido privado")).not.toBeInTheDocument();
  });

  it("muestra el contenido cuando el usuario está autenticado", async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: USUARIO,
      status: "authenticated",
      login: vi.fn(),
      logout: vi.fn(),
      refreshUser: vi.fn(),
      updateUser: vi.fn(),
    });

    renderRutaProtegida();

    expect(await screen.findByText("Contenido privado")).toBeInTheDocument();
    expect(
      screen.queryByText("Pantalla de inicio de sesión"),
    ).not.toBeInTheDocument();
  });
});
