import { describe, expect, it } from "vitest";
import { changePassword } from "../features/account/api/changePassword";

describe("mock de changePassword", () => {
  it("rechaza una contraseña actual incorrecta con error en ese campo", async () => {
    const result = await changePassword({
      oldPassword: "equivocada",
      newPassword: "Nueva-clave-1",
      newPasswordConfirm: "Nueva-clave-1",
    });
    expect(result).toMatchObject({
      ok: false,
      kind: "validation",
      fieldErrors: { oldPassword: ["La contraseña actual es incorrecta."] },
    });
  });

  it("rechaza contraseñas comunes con error en la nueva contraseña", async () => {
    const result = await changePassword({
      oldPassword: "Arkane2026",
      newPassword: "12345678",
      newPasswordConfirm: "12345678",
    });
    expect(result).toMatchObject({ ok: false, kind: "validation" });
    if (!result.ok && result.kind === "validation") {
      expect(result.fieldErrors.newPassword).toBeDefined();
    }
  });

  it("simula un error de red con la contraseña actual de prueba", async () => {
    const result = await changePassword({
      oldPassword: "error-red",
      newPassword: "Nueva-clave-1",
      newPasswordConfirm: "Nueva-clave-1",
    });
    expect(result).toMatchObject({ ok: false, kind: "network" });
  });

  it("tras cambiarla, la contraseña anterior deja de servir y la nueva pasa a ser la actual", async () => {
    const first = await changePassword({
      oldPassword: "Arkane2026",
      newPassword: "Segunda-clave-9",
      newPasswordConfirm: "Segunda-clave-9",
    });
    expect(first).toEqual({ ok: true });

    const withOld = await changePassword({
      oldPassword: "Arkane2026",
      newPassword: "Tercera-clave-9",
      newPasswordConfirm: "Tercera-clave-9",
    });
    expect(withOld).toMatchObject({ ok: false, kind: "validation" });

    const withNew = await changePassword({
      oldPassword: "Segunda-clave-9",
      newPassword: "Tercera-clave-9",
      newPasswordConfirm: "Tercera-clave-9",
    });
    expect(withNew).toEqual({ ok: true });
  });
});
