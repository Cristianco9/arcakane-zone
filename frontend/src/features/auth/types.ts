export type ResetStatus = "idle" | "loading" | "invalid-link" | "network-error";

export interface ConfirmPasswordResetInput {
  uid: string;
  token: string;
  newPassword: string;
}

/** Sobre de error del backend: { success: false, error } */
export interface ApiErrorEnvelope {
  success: false;
  error: string | string[] | Record<string, string[]>;
}

export type ConfirmPasswordResetResult =
  | { ok: true }
  | { ok: false; kind: "invalid-link" }
  | { ok: false; kind: "validation"; errors: string[] }
  | { ok: false; kind: "network"; message: string };

export interface UsuarioSesion {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  telefono?: string;
  direccion?: string;
  /** URL de la foto de perfil devuelta por el backend. */
  foto?: string | null;
  /** Datos completos que expone `GET /auth/me/`. */
  rol?: number | null;
  date_joined?: string;
  /** IDs de roles (contrato API) o códigos según origen. */
  roles?: Array<number | string>;
  rol_nombre?: string | null;
  is_staff?: boolean;
  is_superuser?: boolean;
}

export function esAdministrador(user: UsuarioSesion | null | undefined): boolean {
  if (!user) return false;
  if (user.is_superuser || user.is_staff) return true;
  if (user.rol_nombre === "administrador") return true;
  return (user.roles ?? []).some(
    (rol) => rol === "administrador" || rol === 1,
  );
}

export interface SesionAuth {
  token: string;
  usuario: UsuarioSesion;
}

export interface RegistroPayload {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  telefono: string;
  password: string;
  password_confirm: string;
}

/** Mapa de errores por campo que llega en `error.details` del sobre. */
export type RegistroFieldErrors = Partial<
  Record<keyof RegistroPayload, string[]>
>;