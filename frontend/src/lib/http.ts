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
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);
  const body = options.body ?? null;

  headers.set("Accept", "application/json");
  if (body !== null && !(body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_ROOT}${path}`, {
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

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = await parseBody(response);
  if (!response.ok || isFailure(payload)) {
    const error = isFailure(payload) ? extraerError(payload.error) : {};
    throw new ApiError(
      error.message ?? "No se pudo completar la solicitud.",
      response.status,
      error.code,
      error.details,
    );
  }

  if (isSuccess<T>(payload)) {
    return payload.data;
  }

  return payload as T;
}
