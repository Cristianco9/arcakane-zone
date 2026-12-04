import type {
  ApiEnvelope,
  DashboardResponse,
  InventarioResponse,
  VentasResponse,
  VideojuegosResponse,
} from "../types";

const API_BASE = "/api/v1";
const AUTH_STORAGE_KEY = "arkanezone.auth.session";

function getToken(): string | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token?: unknown };
    return typeof parsed.token === "string" ? parsed.token : null;
  } catch {
    return null;
  }
}

async function fetchAdmin<T>(path: string, params?: Record<string, string | undefined>): Promise<T> {
  const token = getToken();
  const url = new URL(`${API_BASE}${path}`, window.location.origin);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value) url.searchParams.set(key, value);
    }
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Token ${token}`;

  const res = await fetch(url.toString(), { headers, credentials: "include" });
  const body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!res.ok || !body?.success) {
    const message =
      (body && typeof body === "object" && "error" in body
        ? String((body as { error?: { message?: string } }).error?.message ?? "")
        : "") || `Error al cargar ${path} (HTTP ${res.status}).`;
    const error = new Error(message) as Error & { status?: number };
    error.status = res.status;
    throw error;
  }

  if (body.pagination) {
    return { ...body.data, pagination: body.pagination } as T;
  }
  return body.data;
}

export function fetchDashboard(): Promise<DashboardResponse> {
  return fetchAdmin<DashboardResponse>("/reportes/dashboard/");
}

export function fetchVentas(params?: {
  desde?: string;
  hasta?: string;
  page?: string;
  page_size?: string;
}): Promise<VentasResponse> {
  return fetchAdmin<VentasResponse>("/reportes/ventas/", params);
}

export function fetchInventario(params?: {
  filtro?: string;
  page?: string;
  page_size?: string;
}): Promise<InventarioResponse> {
  return fetchAdmin<InventarioResponse>("/reportes/inventario/", params);
}

export function fetchVideojuegos(params?: {
  estado?: string;
  disponibilidad?: string;
  page?: string;
  page_size?: string;
}): Promise<VideojuegosResponse> {
  return fetchAdmin<VideojuegosResponse>("/reportes/videojuegos/", params);
}