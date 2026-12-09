import { z } from "zod";
import { sessionSchema, type SesionAuth } from "../types";
import { ApiError, type ApiEnvelopeError } from "./registro";

const API_BASE = "/api/v1";

export interface LoginPayload {
  username: string;
  password: string;
}

interface EnvelopeSuccess<T> {
  success: true;
  data: T;
}

interface EnvelopeFailure {
  success: false;
  error?: ApiEnvelopeError;
}

function isFailure(body: unknown): body is EnvelopeFailure {
  return (
    typeof body === "object" &&
    body !== null &&
    "success" in body &&
    (body as { success: unknown }).success === false
  );
}

export async function iniciarSesion(
  payload: LoginPayload,
  signal?: AbortSignal,
): Promise<SesionAuth> {
  return login("login", payload, signal);
}

export async function iniciarSesionAdmin(payload: LoginPayload, signal?: AbortSignal) {
  const session = await login("admin/login", payload, signal);
  return sessionSchema.extend({ expires_at: z.iso.datetime({ offset: true }) }).parse(session);
}

async function login(endpoint: "login" | "admin/login", payload: LoginPayload, signal?: AbortSignal) {
  const res = await fetch(`${API_BASE}/auth/${endpoint}/`, {
    // El portal administrativo utiliza el token, incluso si hay una cookie comercial.
    credentials: endpoint === "admin/login" ? "omit" : "same-origin",
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal,
  });

  let body: EnvelopeSuccess<SesionAuth> | EnvelopeFailure | null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok || isFailure(body)) {
    const err = body && isFailure(body) ? body.error : undefined;
    throw new ApiError(
      err?.message ?? "No se pudo iniciar sesi??n",
      res.status,
      err?.code,
      err?.details,
    );
  }

  return (body as EnvelopeSuccess<SesionAuth>).data;
}

export { ApiError };
