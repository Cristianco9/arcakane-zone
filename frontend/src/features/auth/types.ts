import { z } from "zod";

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

const usuarioSesionSchema = z.object({
  id: z.number(),
  username: z.string(),
  email: z.string(),
  first_name: z.string().default(""),
  last_name: z.string().default(""),
  telefono: z.string().optional(),
  direccion: z.string().optional(),
  foto: z.string().nullable().optional(),
  rol: z.number().nullable().optional(),
  date_joined: z.string().optional(),
  roles: z.array(z.union([z.number(), z.string()])).optional(),
  rol_nombre: z.string().nullable().optional(),
  is_staff: z.boolean().optional(),
  is_superuser: z.boolean().optional(),
});

export type UsuarioSesion = z.infer<typeof usuarioSesionSchema>;

export const sessionSchema = z.object({
  token: z.string().min(1),
  usuario: usuarioSesionSchema,
  expires_at: z.iso.datetime({ offset: true }).optional(),
  portal: z.literal("admin").optional(),
});

export function esAdministrador(user: UsuarioSesion | null | undefined): boolean {
  if (!user) return false;
  if (user.is_superuser || user.is_staff) return true;
  if (user.rol_nombre === "administrador") return true;
  return (user.roles ?? []).some((rol) => rol === "administrador");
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
