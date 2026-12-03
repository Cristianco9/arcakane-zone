import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../api/login";
import { LoginPage } from "./LoginPage";

const setSessionMock = vi.fn();
let authUser: unknown = null;

vi.mock("../AuthContext", () => ({
  useAuth: () => ({
    user: authUser,
    setSession: setSessionMock,
  }),
}));

const iniciarSesionMock = vi.fn();
vi.mock("../api/login", async () => {
  const actual = await vi.importActual<typeof import("../api/login")>("../api/login");
  return {
    ...actual,
    iniciarSesion: (...args: unknown[]) => iniciarSesionMock(...args),
  };
});

function renderPagina(state?: { from?: string; notice?: string }) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/iniciar-sesion", state }]}>
      <Routes>
        <Route path="/iniciar-sesion" element={<LoginPage />} />
        <Route path="/catalogo" element={<div>Catalogo destino</div>} />
        <Route path="/carrito" element={<div>Carrito destino</div>} />
        <Route path="/perfil" element={<div>Perfil destino</div>} />
        <Route path="/recuperar-contrasena" element={<div>Recuperar destino</div>} />
        <Route path="/registro" element={<div>Registro destino</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  setSessionMock.mockReset();
  iniciarSesionMock.mockReset();
  authUser = null;
});

describe("LoginPage (WF-05)", () => {
  it("renderiza los campos y enlaces del wireframe", () => {
    renderPagina();

    expect(screen.getByRole("heading", { name: /Iniciar sesión/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Usuario o correo/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Contraseña$/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /¿Olvidaste tu contraseña\?/i })).toHaveAttribute(
      "href",
      "/recuperar-contrasena",
    );
    expect(screen.getByRole("button", { name: /^Entrar$/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Regístrate/i })).toHaveAttribute("href", "/registro");
  });

  it("valida campos obligatorios y no llama a la API", async () => {
    const user = userEvent.setup();
    renderPagina();

    await user.click(screen.getByRole("button", { name: /^Entrar$/i }));

    expect(screen.getByText("Ingresa tu usuario o correo.")).toBeInTheDocument();
    expect(screen.getByText("Ingresa tu contraseña.")).toBeInTheDocument();
    expect(iniciarSesionMock).not.toHaveBeenCalled();
  });

  it("envía credenciales, guarda sesión y redirige al catálogo por defecto", async () => {
    const user = userEvent.setup();
    iniciarSesionMock.mockResolvedValue({
      token: "tok-1",
      expires_at: "2026-12-06T12:00:00Z",
      usuario: { id: 1, username: "ana", email: "ana@example.com", first_name: "Ana", last_name: "G" },
    });
    renderPagina();

    await user.type(screen.getByLabelText(/Usuario o correo/i), "ana");
    await user.type(screen.getByLabelText(/^Contraseña$/i), "ClaveSegura123!");
    await user.click(screen.getByRole("button", { name: /^Entrar$/i }));

    await waitFor(() =>
      expect(iniciarSesionMock).toHaveBeenCalledWith({
        username: "ana",
        password: "ClaveSegura123!",
      }),
    );
    await waitFor(() => expect(setSessionMock).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Catalogo destino")).toBeInTheDocument();
  });

  it("redirige a la ruta protegida solicitada cuando el login es exitoso", async () => {
    const user = userEvent.setup();
    iniciarSesionMock.mockResolvedValue({
      token: "tok-1",
      expires_at: "2026-12-06T12:00:00Z",
      usuario: { id: 1, username: "ana", email: "ana@example.com", first_name: "Ana", last_name: "G" },
    });
    renderPagina({ from: "/carrito" });

    await user.type(screen.getByLabelText(/Usuario o correo/i), "ana");
    await user.type(screen.getByLabelText(/^Contraseña$/i), "ClaveSegura123!");
    await user.click(screen.getByRole("button", { name: /^Entrar$/i }));

    expect(await screen.findByText("Carrito destino")).toBeInTheDocument();
  });

  it("muestra mensaje claro ante credenciales inválidas (401)", async () => {
    const user = userEvent.setup();
    iniciarSesionMock.mockRejectedValue(new ApiError("Usuario o contraseña incorrectos.", 401));
    renderPagina();

    await user.type(screen.getByLabelText(/Usuario o correo/i), "ana");
    await user.type(screen.getByLabelText(/^Contraseña$/i), "mala");
    await user.click(screen.getByRole("button", { name: /^Entrar$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Usuario o contraseña incorrectos.");
    expect(setSessionMock).not.toHaveBeenCalled();
  });

  it("muestra mensaje claro ante demasiados intentos (429)", async () => {
    const user = userEvent.setup();
    iniciarSesionMock.mockRejectedValue(
      new ApiError("Demasiados intentos. Espera un momento antes de volver a intentarlo.", 429),
    );
    renderPagina();

    await user.type(screen.getByLabelText(/Usuario o correo/i), "ana");
    await user.type(screen.getByLabelText(/^Contraseña$/i), "ClaveSegura123!");
    await user.click(screen.getByRole("button", { name: /^Entrar$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Demasiados intentos/i);
    expect(setSessionMock).not.toHaveBeenCalled();
  });

  it("deshabilita el botón mientras la petición está en curso", async () => {
    const user = userEvent.setup();
    let resolver!: (v: unknown) => void;
    iniciarSesionMock.mockReturnValue(new Promise((r) => { resolver = r; }));
    renderPagina();

    await user.type(screen.getByLabelText(/Usuario o correo/i), "ana");
    await user.type(screen.getByLabelText(/^Contraseña$/i), "ClaveSegura123!");
    await user.click(screen.getByRole("button", { name: /^Entrar$/i }));

    expect(screen.getByRole("button", { name: /Entrando/i })).toBeDisabled();

    resolver({
      token: "tok-1",
      expires_at: "2026-12-06T12:00:00Z",
      usuario: { id: 1, username: "ana", email: "ana@example.com", first_name: "Ana", last_name: "G" },
    });
    await waitFor(() => expect(setSessionMock).toHaveBeenCalled());
  });

  it("si ya hay sesión redirige sin mostrar el formulario", () => {
    authUser = { id: 1, username: "ana", email: "a@b.c", first_name: "Ana", last_name: "G" };
    renderPagina();

    expect(screen.getByText("Catalogo destino")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Usuario o correo/i)).not.toBeInTheDocument();
  });
});
