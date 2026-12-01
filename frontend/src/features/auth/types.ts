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
  roles?: string[];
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