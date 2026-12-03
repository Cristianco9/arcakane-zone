import type { SesionAuth } from "../types";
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
  const res = await fetch(`${API_BASE}/auth/login/`, {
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
      err?.message ?? "No se pudo iniciar sesión",
      res.status,
      err?.code,
      err?.details,
    );
  }

  return (body as EnvelopeSuccess<SesionAuth>).data;
}

export { ApiError };
