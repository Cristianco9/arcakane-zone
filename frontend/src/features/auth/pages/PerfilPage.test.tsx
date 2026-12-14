import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { ApiError } from "@/lib/http";
import type { UsuarioSesion } from "../types";
import { PerfilPage } from "./PerfilPage";

const useAuthMock = vi.fn();
const obtenerPerfilMock = vi.fn();
const actualizarPerfilMock = vi.fn();

vi.mock("../AuthContext", () => ({
  useAuth: () => useAuthMock(),
}));

vi.mock("@/features/preferences", () => ({
  usePreferences: () => ({
    consent: "granted",
    decidirConsentimiento: vi.fn(),
    limpiarContexto: vi.fn(),
  }),
}));

vi.mock("../api/perfil", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/perfil")>();
  return {
    ...actual,
    obtenerPerfil: (...args: unknown[]) => obtenerPerfilMock(...args),
    actualizarPerfil: (...args: unknown[]) => actualizarPerfilMock(...args),
  };
});

const USUARIO: UsuarioSesion = {
  id: 7,
  username: "ana",
  email: "ana@arcakane.test",
  first_name: "Ana",
  last_name: "Torres",
  telefono: "+57 300 123 4567",
  direccion: "Calle 10 # 20-30",
  foto: "http://localhost:8000/media/usuarios/ana.png",
  rol: 1,
  rol_nombre: "cliente",
  date_joined: "2026-01-01T10:00:00Z",
};

interface AuthMock {
  updateUser: ReturnType<typeof vi.fn>;
  logout: ReturnType<typeof vi.fn>;
}

function configurarAuth(usuario: UsuarioSesion | null = USUARIO): AuthMock {
  const updateUser = vi.fn();
  const logout = vi.fn().mockResolvedValue(undefined);
  useAuthMock.mockReturnValue({
    user: usuario,
    token: "tok-1",
    expiresAt: null,
    isAuthenticated: Boolean(usuario),
    isAdmin: false,
    setSession: vi.fn(),
    updateUser,
    logout,
  });
  return { updateUser, logout };
}

async function renderizarConPerfil() {
  obtenerPerfilMock.mockResolvedValue(USUARIO);
  render(<PerfilPage />);
  await screen.findByDisplayValue("Ana");
}

describe("PerfilPage", () => {
  beforeEach(() => {
    obtenerPerfilMock.mockReset();
    actualizarPerfilMock.mockReset();
    useAuthMock.mockReset();
    configurarAuth();
  });

  it("carga el perfil y actualiza la sesión para refrescar el avatar", async () => {
    const { updateUser } = configurarAuth();
    obtenerPerfilMock.mockResolvedValue(USUARIO);

    render(<MemoryRouter><PerfilPage /></MemoryRouter>);

    expect(screen.getByRole("status")).toHaveTextContent("Cargando tu perfil");
    expect(await screen.findByDisplayValue("Ana")).toBeInTheDocument();
    expect(updateUser).toHaveBeenCalledWith(USUARIO);
    expect(screen.getByAltText("Foto de perfil de Ana Torres")).toBeVisible();
  });

  it("renderiza el formulario con los datos actuales del usuario", async () => {
    await renderizarConPerfil();

    expect(screen.getByRole("heading", { name: "Mi perfil" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre/)).toHaveValue("Ana");
    expect(screen.getByLabelText(/Apellido/)).toHaveValue("Torres");
    expect(screen.getByLabelText(/Correo electrónico/)).toHaveValue(
      "ana@arcakane.test",
    );
    expect(screen.getByLabelText("Teléfono")).toHaveValue("+57 300 123 4567");
    expect(screen.getByLabelText("Dirección")).toHaveValue("Calle 10 # 20-30");
    expect(
      screen.getByRole("button", { name: "Guardar cambios" }),
    ).toBeEnabled();
  });

  it("valida el tipo y el tamaño de la imagen en el cliente", async () => {
    const user = userEvent.setup({ applyAccept: false });
    await renderizarConPerfil();

    await user.upload(
      screen.getByLabelText("Cambiar foto"),
      new File(["contenido"], "nota.txt", { type: "text/plain" }),
    );

    expect(await screen.findByText(/Formato no válido/)).toBeInTheDocument();
    expect(actualizarPerfilMock).not.toHaveBeenCalled();
  });

  it("envía el perfil con la foto y muestra el mensaje de éxito", async () => {
    const user = userEvent.setup();
    const actualizado: UsuarioSesion = {
      ...USUARIO,
      first_name: "Ana María",
      foto: "http://localhost:8000/media/usuarios/ana-nueva.png",
    };
    const { updateUser } = configurarAuth();
    actualizarPerfilMock.mockResolvedValue(actualizado);
    await renderizarConPerfil();

    const nombre = screen.getByLabelText(/Nombre/);
    await user.clear(nombre);
    await user.type(nombre, "Ana María");

    const archivo = new File(["imagen"], "ana-nueva.png", {
      type: "image/png",
    });
    await user.upload(screen.getByLabelText("Cambiar foto"), archivo);

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(actualizarPerfilMock).toHaveBeenCalledTimes(1);
    });

    const [token, enviado] = actualizarPerfilMock.mock.calls[0];
    expect(token).toBe("tok-1");
    expect(enviado).toMatchObject({
      first_name: "Ana María",
      last_name: "Torres",
      email: "ana@arcakane.test",
    });
    expect(enviado.foto).toBe(archivo);
    expect(updateUser).toHaveBeenCalledWith(actualizado);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Perfil actualizado correctamente.",
    );
  });

  it("muestra los errores por campo del sobre de error de la API", async () => {
    const user = userEvent.setup();
    actualizarPerfilMock.mockRejectedValue(
      new ApiError("Datos inválidos.", 400, "validacion", {
        email: ["Ya existe una cuenta con ese correo electrónico."],
      }),
    );
    await renderizarConPerfil();

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(
      await screen.findByText(
        "Ya existe una cuenta con ese correo electrónico.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Correo electrónico/)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("bloquea el envío cuando faltan campos obligatorios", async () => {
    const user = userEvent.setup();
    await renderizarConPerfil();

    await user.clear(screen.getByLabelText(/Nombre/));
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(await screen.findByText("Ingresa tu nombre.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Revisa los campos marcados",
    );
    expect(actualizarPerfilMock).not.toHaveBeenCalled();
  });
});
