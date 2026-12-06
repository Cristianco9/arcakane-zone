<<<<<<< HEAD
import { z } from "zod";
import type {
  ApiEnvelope,
  DashboardResponse,
  InventarioResponse,
  VentasResponse,
  VideojuegosResponse,
} from "../types";

import { requestAdmin, type AdminRequest } from "./client";

export type ReportRequest = AdminRequest;

const ofertaDashboard = z.object({
  id: z.number().int(),
  stock: z.number().int(),
  precio_vigente: z.union([z.string(), z.number()]),
  sku: z.string(),
  disponible: z.boolean(),
  videojuego_titulo: z.string().nullish().transform((value) => value ?? undefined),
  plataforma_nombre: z.string().nullish().transform((value) => value ?? undefined),
});

const dashboardResponse = z.object({
  resumen: z.object({
    total_ventas: z.string(),
    num_ventas_confirmadas: z.number().int(),
    total_ventas_periodo: z.string(),
    num_ventas_periodo: z.number().int(),
    num_pedidos_pagados: z.number().int(),
    num_pedidos_confirmados: z.number().int(),
    total_pedidos: z.number().int(),
    conteo_pendiente: z.number().int(),
    conteo_pagado: z.number().int(),
    conteo_confirmado: z.number().int(),
    conteo_cancelado: z.number().int(),
    umbral_bajo_stock: z.number().int(),
    desde: z.iso.date(),
    hasta: z.iso.date(),
    zona_horaria: z.string(),
  }),
  usuarios: z.object({
    total: z.number().int(),
    activos: z.number().int(),
    inactivos: z.number().int(),
    nuevos_periodo: z.number().int(),
  }),
  catalogo: z.object({
    videojuegos_activos: z.number().int(),
    ofertas_publicadas: z.number().int(),
    ofertas_disponibles: z.number().int(),
    ofertas_agotadas: z.number().int(),
    ofertas_bajo_stock: z.number().int(),
    umbral_bajo_stock: z.number().int(),
  }),
  agotados: z.array(ofertaDashboard),
  bajo_stock: z.array(ofertaDashboard),
  actividad_reciente: z.array(
    z.object({
      id: z.number().int(),
      actor_id: z.number().int().nullable(),
      accion: z.string(),
      tipo_recurso: z.string(),
      recurso_id: z.string(),
      fecha_hora: z.iso.datetime({ offset: true }),
      resultado: z.enum(["exito", "fallo"]),
    }),
  ),
});

const dashboardEnvelope = z.object({
  success: z.literal(true),
  data: dashboardResponse,
});

async function fetchAdmin<T>(
  request: ReportRequest,
  path: string,
  params?: Record<string, string | undefined>,
): Promise<T> {
  const body = (await requestAdmin(request, path, { params })) as ApiEnvelope<T>;

  if (body.pagination) {
    return { ...body.data, pagination: body.pagination } as T;
  }
  return body.data;
}

export async function fetchDashboard(
  request: ReportRequest,
  params?: { desde?: string; hasta?: string; limite_actividad?: string },
): Promise<DashboardResponse> {
  const body = await requestAdmin(request, "/reportes/dashboard/", { params });
  return dashboardEnvelope.parse(body).data;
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
=======
import { z } from "zod";
import type {
  ApiEnvelope,
  DashboardResponse,
  InventarioResponse,
  VentasResponse,
  VideojuegosResponse,
} from "../types";

import { requestAdmin, type AdminRequest } from "./client";

export type ReportRequest = AdminRequest;

const ofertaDashboard = z.object({
  id: z.number().int(),
  stock: z.number().int(),
  precio_vigente: z.union([z.string(), z.number()]),
  sku: z.string(),
  disponible: z.boolean(),
  videojuego_titulo: z.string().nullish().transform((value) => value ?? undefined),
  plataforma_nombre: z.string().nullish().transform((value) => value ?? undefined),
});

const dashboardResponse = z.object({
  resumen: z.object({
    total_ventas: z.string(),
    num_ventas_confirmadas: z.number().int(),
    total_ventas_periodo: z.string(),
    num_ventas_periodo: z.number().int(),
    num_pedidos_pagados: z.number().int(),
    num_pedidos_confirmados: z.number().int(),
    total_pedidos: z.number().int(),
    conteo_pendiente: z.number().int(),
    conteo_pagado: z.number().int(),
    conteo_confirmado: z.number().int(),
    conteo_cancelado: z.number().int(),
    umbral_bajo_stock: z.number().int(),
    desde: z.iso.date(),
    hasta: z.iso.date(),
    zona_horaria: z.string(),
  }),
  usuarios: z.object({
    total: z.number().int(),
    activos: z.number().int(),
    inactivos: z.number().int(),
    nuevos_periodo: z.number().int(),
  }),
  catalogo: z.object({
    videojuegos_activos: z.number().int(),
    ofertas_publicadas: z.number().int(),
    ofertas_disponibles: z.number().int(),
    ofertas_agotadas: z.number().int(),
    ofertas_bajo_stock: z.number().int(),
    umbral_bajo_stock: z.number().int(),
  }),
  agotados: z.array(ofertaDashboard),
  bajo_stock: z.array(ofertaDashboard),
  actividad_reciente: z.array(
    z.object({
      id: z.number().int(),
      actor_id: z.number().int().nullable(),
      accion: z.string(),
      tipo_recurso: z.string(),
      recurso_id: z.string(),
      fecha_hora: z.iso.datetime({ offset: true }),
      resultado: z.enum(["exito", "fallo"]),
    }),
  ),
});

const dashboardEnvelope = z.object({
  success: z.literal(true),
  data: dashboardResponse,
});

async function fetchAdmin<T>(
  request: ReportRequest,
  path: string,
  params?: Record<string, string | undefined>,
): Promise<T> {
  const body = (await requestAdmin(request, path, { params })) as ApiEnvelope<T>;

  if (body.pagination) {
    return { ...body.data, pagination: body.pagination } as T;
  }
  return body.data;
}

export async function fetchDashboard(
  request: ReportRequest,
  params?: { desde?: string; hasta?: string; limite_actividad?: string },
): Promise<DashboardResponse> {
  const body = await requestAdmin(request, "/reportes/dashboard/", { params });
  return dashboardEnvelope.parse(body).data;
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
>>>>>>> AZ-S3-FE-11-ampliar-dashboard-indicadores-globales-119
