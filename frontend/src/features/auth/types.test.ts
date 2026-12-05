import { describe, expect, it } from "vitest";

import { esAdministrador, type UsuarioSesion } from "./types";

const usuario: UsuarioSesion = {
  id: 7,
  username: "usuario",
  email: "usuario@example.com",
  first_name: "",
  last_name: "",
};

describe("esAdministrador", () => {
  it("reconoce el rol administrativo por su código estable", () => {
    expect(esAdministrador({ ...usuario, roles: ["administrador"] })).toBe(true);
    expect(esAdministrador({ ...usuario, rol_nombre: "administrador" })).toBe(true);
  });

  it("no confunde el ID 1 de otro rol con el rol administrador", () => {
    expect(esAdministrador({ ...usuario, roles: [1] })).toBe(false);
  });

  it("reconoce los indicadores de administración de Django", () => {
    expect(esAdministrador({ ...usuario, is_staff: true })).toBe(true);
    expect(esAdministrador({ ...usuario, is_superuser: true })).toBe(true);
  });

  it("rechaza usuarios anónimos y ausentes", () => {
    expect(esAdministrador(null)).toBe(false);
    expect(esAdministrador(usuario)).toBe(false);
  });
});
