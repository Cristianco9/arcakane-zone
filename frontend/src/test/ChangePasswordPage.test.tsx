// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { changePassword } from "../features/account/api/changePassword";
import { ChangePasswordPage } from "../features/account/pages/ChangePasswordPage";
import type { ChangePasswordResult } from "../features/account/types";

vi.mock("../features/account/api/changePassword", () => ({
  changePassword: vi.fn(),
}));

const mockedChange = vi.mocked(changePassword);

async function fill(oldPassword: string, newPassword: string, confirm: string) {
  const user = userEvent.setup();
  if (oldPassword) await user.type(screen.getByLabelText("Contraseña actual"), oldPassword);
  if (newPassword) await user.type(screen.getByLabelText("Nueva contraseña"), newPassword);
  if (confirm) await user.type(screen.getByLabelText("Confirmar nueva contraseña"), confirm);
  await user.click(screen.getByRole("button", { name: "Actualizar contraseña" }));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ChangePasswordPage", () => {
  it("muestra los tres campos y el botón con sus etiquetas", () => {
    render(<ChangePasswordPage />);
    expect(screen.getByRole("heading", { name: "Cambiar contraseña" })).toBeInTheDocument();
    expect(screen.getByText("Por seguridad, confirma tu contraseña actual")).toBeInTheDocument();
    expect(screen.getByLabelText("Contraseña actual")).toBeInTheDocument();
    expect(screen.getByLabelText("Nueva contraseña")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirmar nueva contraseña")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actualizar contraseña" })).toBeInTheDocument();
  });

  it("permite mostrar y ocultar cada contraseña con un botón accesible", async () => {
    render(<ChangePasswordPage />);
    const user = userEvent.setup();
    const input = screen.getByLabelText("Contraseña actual");
    expect(input).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Mostrar contraseña actual" }));
    expect(input).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Ocultar contraseña actual" }));
    expect(input).toHaveAttribute("type", "password");
  });

  it("pide completar los tres campos cuando están vacíos", async () => {
    render(<ChangePasswordPage />);
    await fill("", "", "");
    expect(await screen.findByText("Ingresa tu contraseña actual.")).toBeInTheDocument();
    expect(screen.getByText("Ingresa una contraseña nueva.")).toBeInTheDocument();
    expect(screen.getByText("Confirma tu nueva contraseña.")).toBeInTheDocument();
    expect(mockedChange).not.toHaveBeenCalled();
  });

  it("avisa si la nueva contraseña es muy corta", async () => {
    render(<ChangePasswordPage />);
    await fill("Actual-123", "corta", "corta");
    expect(await screen.findByText(/al menos 8 caracteres/)).toBeInTheDocument();
    expect(mockedChange).not.toHaveBeenCalled();
  });

  it("avisa si las contraseñas nuevas no coinciden", async () => {
    render(<ChangePasswordPage />);
    await fill("Actual-123", "Nueva-clave-1", "Nueva-clave-2");
    expect(await screen.findByText("Las contraseñas no coinciden.")).toBeInTheDocument();
    expect(mockedChange).not.toHaveBeenCalled();
  });

  it("avisa si la nueva contraseña es igual a la actual", async () => {
    render(<ChangePasswordPage />);
    await fill("Actual-123", "Actual-123", "Actual-123");
    expect(
      await screen.findByText("La nueva contraseña debe ser distinta de la actual."),
    ).toBeInTheDocument();
    expect(mockedChange).not.toHaveBeenCalled();
  });

  it("llama a la API, muestra el aviso de éxito, limpia el formulario y no cierra la sesión", async () => {
    mockedChange.mockResolvedValue({ ok: true });
    render(<ChangePasswordPage />);
    await fill("Actual-123", "Nueva-clave-1", "Nueva-clave-1");

    expect(await screen.findByText("Contraseña actualizada. Tu sesión sigue activa.")).toBeInTheDocument();
    expect(mockedChange).toHaveBeenCalledWith({
      oldPassword: "Actual-123",
      newPassword: "Nueva-clave-1",
      newPasswordConfirm: "Nueva-clave-1",
    });
    expect(screen.getByLabelText("Contraseña actual")).toHaveValue("");
    expect(screen.getByLabelText("Nueva contraseña")).toHaveValue("");
    expect(screen.getByLabelText("Confirmar nueva contraseña")).toHaveValue("");
    // sigue en la misma pantalla (sin redirección)
    expect(screen.getByRole("heading", { name: "Cambiar contraseña" })).toBeInTheDocument();
  });

  it("muestra el estado de carga mientras espera al servidor", async () => {
    let resolve: (result: ChangePasswordResult) => void = () => {};
    mockedChange.mockReturnValue(
      new Promise<ChangePasswordResult>((res) => {
        resolve = res;
      }),
    );
    render(<ChangePasswordPage />);
    await fill("Actual-123", "Nueva-clave-1", "Nueva-clave-1");

    const button = await screen.findByRole("button", { name: "Actualizando…" });
    expect(button).toBeDisabled();

    await act(async () => {
      resolve({ ok: true });
    });
    expect(await screen.findByText(/Contraseña actualizada/)).toBeInTheDocument();
  });

  it("muestra junto al campo que la contraseña actual es incorrecta", async () => {
    mockedChange.mockResolvedValue({
      ok: false,
      kind: "validation",
      fieldErrors: { oldPassword: ["La contraseña actual es incorrecta."] },
      general: [],
    });
    render(<ChangePasswordPage />);
    await fill("Equivocada-1", "Nueva-clave-1", "Nueva-clave-1");

    expect(await screen.findByText("La contraseña actual es incorrecta.")).toBeInTheDocument();
    expect(screen.getByLabelText("Contraseña actual")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Nueva contraseña")).toHaveAttribute("aria-invalid", "false");
  });

  it("muestra junto al campo las reglas de contraseña que devuelve el backend", async () => {
    mockedChange.mockResolvedValue({
      ok: false,
      kind: "validation",
      fieldErrors: { newPassword: ["La contraseña es demasiado común."] },
      general: [],
    });
    render(<ChangePasswordPage />);
    await fill("Actual-123", "12345678", "12345678");

    expect(await screen.findByText("La contraseña es demasiado común.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nueva contraseña")).toHaveAttribute("aria-invalid", "true");
  });

  it("muestra un mensaje general si falla la red y deja reintentar", async () => {
    mockedChange.mockResolvedValue({ ok: false, kind: "network", message: "Sin conexión." });
    render(<ChangePasswordPage />);
    await fill("Actual-123", "Nueva-clave-1", "Nueva-clave-1");

    expect(await screen.findByText("Sin conexión.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Actualizar contraseña" })).toBeEnabled();
  });

  it("avisa si la sesión expiró", async () => {
    mockedChange.mockResolvedValue({ ok: false, kind: "unauthorized" });
    render(<ChangePasswordPage />);
    await fill("Actual-123", "Nueva-clave-1", "Nueva-clave-1");

    expect(await screen.findByText(/Tu sesión expiró/)).toBeInTheDocument();
  });
});
