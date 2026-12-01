import type {
  ApiErrorEnvelope,
  ChangePasswordInput,
  ChangePasswordResult,
  FieldErrors,
  FieldName,
} from "../types";

// Mientras el backend no esté disponible se usa el mock.
// Para usar el backend real: VITE_USE_MOCK_AUTH=false en el .env
const USE_MOCK = import.meta.env.VITE_USE_MOCK_AUTH !== "false";
const API_URL: string = import.meta.env.VITE_API_URL ?? "/api";

const NETWORK_MESSAGE = "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";
const WEAK_PASSWORDS = ["12345678", "password", "contraseña"];

// Nombres de campo del backend -> nombres del formulario
const FIELD_KEYS: Partial<Record<string, FieldName>> = {
  old_password: "oldPassword",
  new_password: "newPassword",
  new_password_confirm: "newPasswordConfirm",
};

// Estado del mock: contraseña actual de la cuenta de prueba (cambia al actualizarla).
let mockCurrentPassword = "Arkane2026";

function isEnvelope(value: unknown): value is ApiErrorEnvelope {
  return typeof value === "object" && value !== null && "success" in value && "error" in value;
}

function parseErrors(error: ApiErrorEnvelope["error"] | undefined): {
  fieldErrors: FieldErrors;
  general: string[];
} {
  const fieldErrors: FieldErrors = {};
  if (!error) return { fieldErrors, general: ["No se pudo actualizar la contraseña."] };
  if (typeof error === "string") return { fieldErrors, general: [error] };
  if (Array.isArray(error)) return { fieldErrors, general: error };

  const general: string[] = [];
  for (const [key, messages] of Object.entries(error)) {
    const field = FIELD_KEYS[key];
    if (field) fieldErrors[field] = messages;
    else general.push(...messages);
  }
  return { fieldErrors, general };
}

async function changeMock(input: ChangePasswordInput): Promise<ChangePasswordResult> {
  await new Promise((resolve) => setTimeout(resolve, 400));

  // Contraseña actual "error-red" => simula un error de red
  if (input.oldPassword === "error-red") return { ok: false, kind: "network", message: NETWORK_MESSAGE };

  if (input.oldPassword !== mockCurrentPassword) {
    return {
      ok: false,
      kind: "validation",
      fieldErrors: { oldPassword: ["La contraseña actual es incorrecta."] },
      general: [],
    };
  }
  if (input.newPassword === input.oldPassword) {
    return {
      ok: false,
      kind: "validation",
      fieldErrors: { newPassword: ["La nueva contraseña debe ser distinta de la actual."] },
      general: [],
    };
  }
  if (WEAK_PASSWORDS.includes(input.newPassword.toLowerCase())) {
    return {
      ok: false,
      kind: "validation",
      fieldErrors: { newPassword: ["La contraseña es demasiado común."] },
      general: [],
    };
  }

  mockCurrentPassword = input.newPassword;
  return { ok: true };
}

async function changeReal(input: ChangePasswordInput): Promise<ChangePasswordResult> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/auth/me/password/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include", // la sesión sigue activa: se envía la cookie de sesión
      body: JSON.stringify({
        old_password: input.oldPassword,
        new_password: input.newPassword,
        new_password_confirm: input.newPasswordConfirm,
      }),
    });
  } catch {
    return { ok: false, kind: "network", message: NETWORK_MESSAGE };
  }

  if (response.ok) return { ok: true };
  if (response.status === 401) return { ok: false, kind: "unauthorized" };

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { ok: false, kind: "network", message: NETWORK_MESSAGE };
  }

  const { fieldErrors, general } = parseErrors(isEnvelope(body) ? body.error : undefined);
  return { ok: false, kind: "validation", fieldErrors, general };
}

export function changePassword(input: ChangePasswordInput): Promise<ChangePasswordResult> {
  return USE_MOCK ? changeMock(input) : changeReal(input);
}
