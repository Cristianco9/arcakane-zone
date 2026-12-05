import type {
  ApiEnvelope,
  DashboardResponse,
  InventarioResponse,
  VentasResponse,
  VideojuegosResponse,
} from "../types";

const API_BASE = "/api/v1";
export interface ReportRequest {
  token: string;
  signal: AbortSignal;
}

async function fetchAdmin<T>({ token, signal }: ReportRequest, path: string, params?: Record<string, string | undefined>): Promise<T> {
  const url = new URL(`${API_BASE}${path}`, window.location.origin);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value) url.searchParams.set(key, value);
    }
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  headers.Authorization = `Token ${token}`;

  const res = await fetch(url.toString(), { headers, credentials: "omit", cache: "no-store", signal });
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

export function fetchDashboard(request: ReportRequest): Promise<DashboardResponse> {
  return fetchAdmin<DashboardResponse>(request, "/reportes/dashboard/");
}

export function fetchVentas(request: ReportRequest, params?: {
  desde?: string;
  hasta?: string;
  page?: string;
  page_size?: string;
}): Promise<VentasResponse> {
  return fetchAdmin<VentasResponse>(request, "/reportes/ventas/", params);
}

export function fetchInventario(request: ReportRequest, params?: {
  filtro?: string;
  page?: string;
  page_size?: string;
}): Promise<InventarioResponse> {
  return fetchAdmin<InventarioResponse>(request, "/reportes/inventario/", params);
}

export function fetchVideojuegos(request: ReportRequest, params?: {
  estado?: string;
  disponibilidad?: string;
  page?: string;
  page_size?: string;
}): Promise<VideojuegosResponse> {
  return fetchAdmin<VideojuegosResponse>(request, "/reportes/videojuegos/", params);
}
