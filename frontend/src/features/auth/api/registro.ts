import type { RegistroPayload, SesionAuth } from '../types';

const API_BASE = '/api/v1';

export interface ApiEnvelopeError {
  code?: string;
  message?: string;
  details?: Record<string, unknown>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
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
    typeof body === 'object' &&
    body !== null &&
    'success' in body &&
    (body as { success: unknown }).success === false
  );
}

export async function registrarUsuario(
  payload: RegistroPayload,
  signal?: AbortSignal,
): Promise<SesionAuth> {
  const res = await fetch(`${API_BASE}/auth/registro/`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal,
  });

  let body: EnvelopeSuccess<SesionAuth> | EnvelopeFailure | null = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok || isFailure(body)) {
    const err = body && isFailure(body) ? body.error : undefined;
    throw new ApiError(
      err?.message ?? 'No se pudo completar el registro',
      res.status,
      err?.code,
      err?.details,
    );
  }

  return (body as EnvelopeSuccess<SesionAuth>).data;
}