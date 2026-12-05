import type {
  ApiEnvelope,
  DashboardResponse,
  InventarioResponse,
  VentasResponse,
  VideojuegosResponse,
} from "../types";

import { requestAdmin, type AdminRequest } from "./client";

export type ReportRequest = AdminRequest;

async function fetchAdmin<T>(request: ReportRequest, path: string, params?: Record<string, string | undefined>): Promise<T> {
  const body = await requestAdmin(request, path, { params }) as ApiEnvelope<T>;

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
