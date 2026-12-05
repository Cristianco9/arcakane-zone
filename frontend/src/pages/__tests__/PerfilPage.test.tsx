import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ApiError, authApi, type Usuario } from "../../api/client";
import { useAuth } from "../../auth/AuthContext";
import { TAMANO_MAXIMO_FOTO, validarFoto } from "../../utils/imagen";
import { PerfilPage } from "../PerfilPage";

vi.mock("../../auth/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../../api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api/client")>();
  return {
    ...actual,
    authApi: {
      ...actual.authApi,
      updatePerfil: vi.fn(),
    },
  };
});

const USUARIO: Usuario = {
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

function configurarAuth(usuario: Usuario | null = USUARIO) {
  const updateUser = vi.fn();
  const logout = vi.fn().mockResolvedValue(undefined);
  vi.mocked(useAuth).mockReturnValue({
    user: usuario,
    status: usuario ? "authenticated" : "anonymous",
    login: vi.fn(),
    logout,
    refreshUser: vi.fn(),
    updateUser,
  });
  return { updateUser, logout };
}

describe("PerfilPage", () => {
  beforeEach(() => {
    vi.mocked(authApi.updatePerfil).mockReset();
    configurarAuth();
  });

  it("renderiza el formulario con los datos actuales del usuario", () => {
    render(<PerfilPage />);

    expect(
      screen.getByRole("heading", { name: "Mi perfil" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre/)).toHaveValue("Ana");
    expect(screen.getByLabelText(/Apellido/)).toHaveValue("Torres");
    expect(screen.getByLabelText(/Correo electrónico/)).toHaveValue(
      "ana@arcakane.test",
    );
    expect(screen.getByLabelText("Teléfono")).toHaveValue("+57 300 123 4567");
    expect(screen.getByLabelText("Dirección")).toHaveValue("Calle 10 # 20-30");
    expect(screen.getByAltText("Foto de perfil de Ana Torres")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Guardar cambios" }),
    ).toBeEnabled();
  });

  it("valida el tipo y el tamaño de la imagen en el cliente", async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<PerfilPage />);

    await user.upload(
      screen.getByLabelText("Cambiar foto"),
      new File(["contenido"], "nota.txt", { type: "text/plain" }),
    );

    expect(await screen.findByText(/Formato no válido/)).toBeInTheDocument();

    const demasiadoGrande = new File(
      [new Uint8Array(TAMANO_MAXIMO_FOTO + 1)],
      "grande.png",
      { type: "image/png" },
    );
    expect(validarFoto(demasiadoGrande)).toBe(
      "La imagen supera el tamaño máximo de 2 MB.",
    );
    expect(
      validarFoto(new File(["ok"], "foto.webp", { type: "image/webp" })),
    ).toBeNull();
  });

  it("envía el perfil con la foto y muestra el mensaje de éxito", async () => {
    const user = userEvent.setup();
    const actualizado: Usuario = {
      ...USUARIO,
      first_name: "Ana María",
      foto: "http://localhost:8000/media/usuarios/ana-nueva.png",
    };
    vi.mocked(authApi.updatePerfil).mockResolvedValue(actualizado);
    const { updateUser } = configurarAuth();

    render(<PerfilPage />);

    const nombre = screen.getByLabelText(/Nombre/);
    await user.clear(nombre);
    await user.type(nombre, "Ana María");

    const archivo = new File(["imagen"], "ana-nueva.png", {
      type: "image/png",
    });
    await user.upload(screen.getByLabelText("Cambiar foto"), archivo);

    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(authApi.updatePerfil).toHaveBeenCalledTimes(1);
    });

    const enviado = vi.mocked(authApi.updatePerfil).mock.calls[0][0];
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
    vi.mocked(authApi.updatePerfil).mockRejectedValue(
      new ApiError("Datos inválidos.", "validacion", 400, {
        email: ["Ya existe una cuenta con ese correo electrónico."],
      }),
    );

    render(<PerfilPage />);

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
    render(<PerfilPage />);

    await user.clear(screen.getByLabelText(/Nombre/));
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(await screen.findByText("Ingresa tu nombre.")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Revisa los campos marcados",
    );
    expect(authApi.updatePerfil).not.toHaveBeenCalled();
  });
});
