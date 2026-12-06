import { z } from "zod";
import { requestAdmin, type AdminRequest } from "./client";

const activityEvent = z.object({
  id: z.number().int(),
  actor: z.number().int().nullable(),
  actor_username: z.string().nullish(),
  accion: z.string(),
  tipo_recurso: z.string(),
  recurso_id: z.string(),
  fecha_hora: z.iso.datetime({ offset: true }),
  resultado: z.enum(["exito", "fallo"]),
  metadatos: z.record(z.string(), z.unknown()).nullish().transform(value => value ?? {}),
  direccion_ip: z.string().nullish(),
  request_id: z.string().nullish(),
  auditoria_cuenta_ref: z.string().nullish(),
  historial_pedido_ref: z.string().nullish(),
  movimiento_inventario_ref: z.string().nullish(),
});

export const activityPage = z.object({
  data: z.array(activityEvent),
  pagination: z.object({
    count: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    page_size: z.number().int().positive(),
    total_pages: z.number().int().nonnegative(),
    next: z.string().nullable(),
    previous: z.string().nullable(),
  }),
});

export type ActivityEvent = z.infer<typeof activityEvent>;

export interface ActivityFilters {
  fecha_inicio?: string;
  fecha_fin?: string;
  actor?: string;
  accion?: string;
  tipo_recurso?: string;
  recurso_id?: string;
  resultado?: "" | "exito" | "fallo";
  page?: string;
  page_size?: string;
}

export async function getActivity(request: AdminRequest, filters: ActivityFilters) {
  return activityPage.parse(await requestAdmin(request, "/auditoria/administrativa/", {
    params: { ...filters, page_size: filters.page_size ?? "20" },
  }));
}
