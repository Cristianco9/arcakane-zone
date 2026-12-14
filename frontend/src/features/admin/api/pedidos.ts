import { z } from "zod";
import { requestAdmin, type AdminRequest } from "./client";

const resumen = z.object({
  id: z.number().int(),
  cliente_username: z.string(),
  creado_en: z.iso.datetime({ offset: true }),
  total: z.string(),
  estado: z.string(),
});

const pedido = resumen.extend({
  detalles: z.array(z.object({
    id: z.number().int(),
    titulo_snapshot: z.string(),
    plataforma_snapshot: z.string(),
    cantidad: z.number().int(),
    precio_unitario: z.string(),
    subtotal: z.string(),
  })),
});

const historial = z.array(z.object({
  desde: z.string().nullable(),
  hacia: z.string(),
  fecha: z.iso.datetime({ offset: true }),
  actor: z.object({ tipo: z.string(), usuario: z.string().nullable() }),
  observacion: z.string(),
}));

export type FiltrosPedidos = { q: string; fecha: string; estado: string };

export async function listarPedidos(req: AdminRequest, filtros: FiltrosPedidos, pagina: number) {
  return z.object({
    data: z.array(resumen),
    pagination: z.object({ page: z.number(), total_pages: z.number(), count: z.number() }),
  }).parse(await requestAdmin(req, "/pedidos/", {
    params: { ...filtros, page: String(pagina), page_size: "20" },
  }));
}

export async function consultarPedido(req: AdminRequest, id: number) {
  return z.object({ data: pedido }).parse(await requestAdmin(req, `/pedidos/${id}/`)).data;
}

export async function consultarHistorial(req: AdminRequest, id: number) {
  return z.object({ data: historial }).parse(await requestAdmin(req, `/pedidos/${id}/historial/`)).data;
}

export async function cancelarPedido(req: AdminRequest, id: number, observacion: string) {
  return z.object({ data: pedido }).parse(await requestAdmin(req, `/pedidos/${id}/transicion/`, {
    method: "POST", body: { estado: "cancelado", observacion },
  })).data;
}
