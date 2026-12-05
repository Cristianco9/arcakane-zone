/**
 * Cliente HTTP tipado para la API REST de Arcakane Zone.
 *
 * El backend envuelve todas las respuestas en `{ success, data }` y los
 * errores en `{ success: false, error }`. Este módulo normaliza ambos sobres,
 * adjunta el token de DRF cuando existe y mantiene la sesión por cookie como
 * alternativa.
 */

const RAW_API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "/api";
export const API_BASE_URL = RAW_API_BASE_URL.replace(/\/+$/, "");
const API_ROOT = `${API_BASE_URL}/v1`;
const TOKEN_STORAGE_KEY = "arcakane.auth.token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS", "TRACE"]);

export interface Pagination {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  message?: string;
  pagination?: Pagination;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown;

  constructor(
    message: string,
    code: string,
    status: number,
    details: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export interface Usuario {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  telefono: string;
  direccion: string;
  foto: string | null;
  rol: number | null;
  rol_nombre: string | null;
  date_joined: string;
}

export interface LoginResult {
  usuario: Usuario;
  token: string;
}

export interface PerfilUpdateInput {
  first_name?: string;
  last_name?: string;
  email?: string;
  telefono?: string;
  direccion?: string;
  foto?: File | null;
}

export interface CambioPasswordInput {
  old_password: string;
  new_password: string;
  new_password_confirm: string;
}

export interface PedidoResumen {
  id: number;
  estado: "pendiente" | "pagado" | "cancelado";
  total: string;
  creado_en: string;
  detalles: Array<{
    id: number;
    cantidad: number;
    titulo_snapshot: string;
    plataforma_snapshot: string;
    subtotal: string;
  }>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isApiFailure(value: unknown): value is ApiFailure {
  return (
    isRecord(value) &&
    value.success === false &&
    isRecord(value.error) &&
    typeof value.error.code === "string" &&
    typeof value.error.message === "string"
  );
}

function isApiSuccess<T>(value: unknown): value is ApiSuccess<T> {
  return isRecord(value) && value.success === true && "data" in value;
}

function readStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

let authToken: string | null = readStoredToken();

/** Guarda (o elimina) el token de DRF usado por las peticiones posteriores. */
export function setAuthToken(token: string | null): void {
  authToken = token;
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // El almacenamiento puede estar bloqueado; la sesión sigue en memoria.
  }
}

export function getAuthToken(): string | null {
  return authToken;
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined") {
    return null;
  }
  const prefix = `${name}=`;
  const cookie = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : null;
}

async function ensureCsrfCookie(): Promise<void> {
  if (getCookie("csrftoken")) {
    return;
  }
  await fetch(`${API_ROOT}/auth/csrf/`, {
    method: "GET",
    credentials: "same-origin",
  });
}

async function parseResponseBody(response: Response): Promise<unknown> {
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

function buildApiError(body: unknown, status: number): ApiError {
  if (isApiFailure(body)) {
    return new ApiError(
      body.error.message,
      body.error.code,
      status,
      body.error.details ?? null,
    );
  }
  return new ApiError(
    "No se pudo completar la solicitud.",
    "error_api",
    status,
    null,
  );
}

async function requestEnvelope<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiSuccess<T>> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers(options.headers);

  const hasJsonBody =
    options.body !== undefined &&
    options.body !== null &&
    !(options.body instanceof FormData);
  if (hasJsonBody && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (authToken) {
    headers.set("Authorization", `Token ${authToken}`);
  } else if (!SAFE_METHODS.has(method)) {
    // Sesión por cookie: Django exige el token CSRF en métodos de escritura.
    await ensureCsrfCookie();
    const csrfToken = getCookie("csrftoken");
    if (csrfToken) {
      headers.set("X-CSRFToken", csrfToken);
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_ROOT}${path}`, {
      ...options,
      method,
      headers,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError(
      "No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.",
      "error_red",
      0,
      null,
    );
  }

  if (response.status === 204) {
    return { success: true, data: undefined as T };
  }

  const body = await parseResponseBody(response);
  if (!response.ok || isApiFailure(body)) {
    throw buildApiError(body, response.status);
  }
  if (isApiSuccess<T>(body)) {
    return body;
  }
  return { success: true, data: body as T };
}

/** Ejecuta una petición y devuelve únicamente el contenido de `data`. */
export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const envelope = await requestEnvelope<T>(path, options);
  return envelope.data;
}

/** Ejecuta una petición y conserva el sobre completo (incluida paginación). */
export async function apiRequestEnvelope<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiSuccess<T>> {
  return requestEnvelope<T>(path, options);
}

function perfilToFormData(input: PerfilUpdateInput): FormData {
  const formData = new FormData();
  if (input.first_name !== undefined) {
    formData.append("first_name", input.first_name);
  }
  if (input.last_name !== undefined) {
    formData.append("last_name", input.last_name);
  }
  if (input.email !== undefined) {
    formData.append("email", input.email);
  }
  if (input.telefono !== undefined) {
    formData.append("telefono", input.telefono);
  }
  if (input.direccion !== undefined) {
    formData.append("direccion", input.direccion);
  }
  if (input.foto) {
    formData.append("foto", input.foto);
  }
  return formData;
}

export const authApi = {
  me: (): Promise<Usuario> => apiRequest<Usuario>("/auth/me/"),

  login: async (username: string, password: string): Promise<LoginResult> => {
    const result = await apiRequest<LoginResult>("/auth/login/", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    setAuthToken(result.token);
    // El login devuelve el resumen del usuario; se consulta el perfil completo
    // para incluir la foto y el resto de campos editables.
    const usuario = await authApi.me();
    return { ...result, usuario };
  },

  logout: (): Promise<void> =>
    apiRequest<void>("/auth/logout/", { method: "POST" }),

  updatePerfil: (input: PerfilUpdateInput): Promise<Usuario> =>
    apiRequest<Usuario>("/auth/me/", {
      method: "PATCH",
      body: perfilToFormData(input),
    }),

  cambiarPassword: (input: CambioPasswordInput): Promise<void> =>
    apiRequest<void>("/auth/me/password/", {
      method: "POST",
      body: JSON.stringify(input),
    }),
};

export const pedidosApi = {
  listar: (): Promise<PedidoResumen[]> =>
    apiRequest<PedidoResumen[]>("/pedidos/"),
};
