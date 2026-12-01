export type FieldName = "oldPassword" | "newPassword" | "newPasswordConfirm";

export type FieldErrors = Partial<Record<FieldName, string[]>>;

export type ChangeStatus = "idle" | "loading" | "success";

export interface ChangePasswordInput {
  oldPassword: string;
  newPassword: string;
  newPasswordConfirm: string;
}

/** Sobre de error del backend: { success: false, error } */
export interface ApiErrorEnvelope {
  success: false;
  error: string | string[] | Record<string, string[]>;
}

export type ChangePasswordResult =
  | { ok: true }
  | { ok: false; kind: "validation"; fieldErrors: FieldErrors; general: string[] }
  | { ok: false; kind: "unauthorized" }
  | { ok: false; kind: "network"; message: string };
