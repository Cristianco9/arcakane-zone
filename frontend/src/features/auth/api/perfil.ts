import { apiRequest } from "@/lib/http";
import type { UsuarioSesion } from "../types";

export interface PerfilUpdateInput {
  first_name?: string;
  last_name?: string;
  email?: string;
  telefono?: string;
  direccion?: string;
  foto?: File | null;
}

function perfilToFormData(input: PerfilUpdateInput): FormData {
  const formData = new FormData();
  if (input.first_name !== undefined) {
    formData.append("first_name", input.first_name);
  }
  if (input.last_name !== undefined) {
    formData.append("last_name", input.last_name);
  }
  if (input.email !== undefined) {
    formData.append("email", input.email);
  }
  if (input.telefono !== undefined) {
    formData.append("telefono", input.telefono);
  }
  if (input.direccion !== undefined) {
    formData.append("direccion", input.direccion);
  }
  if (input.foto) {
    formData.append("foto", input.foto);
  }
  return formData;
}

export function obtenerPerfil(
  token: string | null,
  signal?: AbortSignal,
): Promise<UsuarioSesion> {
  return apiRequest<UsuarioSesion>("/auth/me/", { token, signal });
}

export function actualizarPerfil(
  token: string | null,
  input: PerfilUpdateInput,
  signal?: AbortSignal,
): Promise<UsuarioSesion> {
  return apiRequest<UsuarioSesion>("/auth/me/", {
    method: "PATCH",
    token,
    body: perfilToFormData(input),
    signal,
  });
}

export function cerrarSesionApi(token: string | null): Promise<void> {
  return apiRequest<void>("/auth/logout/", { method: "POST", token });
}
