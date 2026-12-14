import { http, HttpResponse } from "msw";
import { paginado } from "./handlers";

const API = "*/api/v1";

export interface PedidoApi {
  id: number;
  estado: string;
  total: string;
  puede_cancelar?: boolean;
  detalles?: unknown[];
  creado_en?: string;
}

export function pedidoApi(overrides: Partial<PedidoApi> = {}): PedidoApi {
  return {
    id: 42,
    estado: "confirmado",
    total: "100000.00",
    puede_cancelar: false,
    creado_en: "2026-12-06T10:00:00Z",
    detalles: [
      {
        id: 1,
        oferta: 10,
        titulo_snapshot: "Neon Drift",
        plataforma_snapshot: "PC",
        precio_unitario: "50000.00",
        cantidad: 2,
        subtotal: "100000.00",
        oferta_detalle: {
          videojuego: { id: 1, titulo: "Neon Drift" },
          plataforma_nombre: "PC",
        },
      },
    ],
    ...overrides,
  };
}

export function pedidosHandler(pedidos: PedidoApi[] = [pedidoApi()]) {
  return http.get(`${API}/pedidos/`, ({ request }) =>
    HttpResponse.json(paginado(pedidos, request)),
  );
}

export function pedidoDetalleHandler(pedidos: PedidoApi[] = [pedidoApi()]) {
  return http.get(`${API}/pedidos/:id/`, ({ params }) => {
    const pedido = pedidos.find((item) => String(item.id) === String(params.id));
    if (!pedido) {
      return HttpResponse.json(
        {
          success: false,
          error: { code: "no_encontrado", message: "El pedido no existe." },
        },
        { status: 404 },
      );
    }
    return HttpResponse.json({ success: true, data: pedido });
  });
}
