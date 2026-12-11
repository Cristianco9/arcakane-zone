/** Shared HTTP client for the token-authenticated API. */
const API_ROOT = "/api/v1";

export interface ApiEnvelopeError {
  code?: string;
  message?: string;
  details?: unknown;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
  pagination?: unknown;
}

interface ApiFailure {
  success: false;
  error?: unknown;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface RequestOptions {
  method?: string;
  body?: BodyInit | null;
  token?: string | null;
  signal?: AbortSignal;
  headers?: HeadersInit;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFailure(value: unknown): value is ApiFailure {
  return isRecord(value) && value.success === false;
}

function isSuccess<T>(value: unknown): value is ApiSuccess<T> {
  return isRecord(value) && value.success === true && "data" in value;
}

function extraerError(error: unknown): ApiEnvelopeError {
  if (!isRecord(error)) {
    return typeof error === "string" ? { message: error } : {};
  }
  return {
    code: typeof error.code === "string" ? error.code : undefined,
    message: typeof error.message === "string" ? error.message : undefined,
    details: error.details,
  };
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** Unwraps a JSON response from the API. */
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
async function request(path: string, options: RequestOptions, accept: string): Promise<Response> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);
  const body = options.body ?? null;

  headers.set("Accept", accept);
  if (body !== null && !(body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }

  try {
    return await fetch(`${API_ROOT}${path}`, {
      method,
      headers,
      body: body ?? undefined,
      credentials: "omit",
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(
      "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
      0,
    );
  }
}

function requestError(response: Response, payload: unknown): ApiError {
  const error = isFailure(payload) ? extraerError(payload.error) : {};
  return new ApiError(
    error.message ?? "No se pudo completar la solicitud.",
    response.status,
    error.code,
    error.details,
  );
}

/**
 * Ejecuta una petición contra `/api/v1` y devuelve el contenido de `data`.
 *
 * - `path` debe comenzar por `/` (por ejemplo `/auth/me/`).
 * - `token` es el token de DRF guardado en la sesión; si no se envía, se
 *   intenta la autenticación por cookie y se añade el token CSRF.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const response = await request(path, options, "application/json");
  if (response.status === 204) {
    return undefined as T;
  }

  const payload = await parseBody(response);
  if (!response.ok || isFailure(payload)) {
    throw requestError(response, payload);
  }

  if (isSuccess<T>(payload)) {
    return payload.data;
  }

  return payload as T;
}

export async function apiDownload(
  path: string,
  mediaType: string,
  options: Pick<RequestOptions, "token" | "signal"> = {},
): Promise<Blob> {
  const response = await request(path, options, mediaType);
  if (!response.ok) {
    throw requestError(response, await parseBody(response));
  }
  if (response.headers.get("Content-Type")?.split(";")[0]?.trim() !== mediaType) {
    throw new Error("El servidor devolvió un formato de archivo inesperado.");
  }
  return response.blob();
}
