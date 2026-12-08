import { apiRequest } from "@/lib/http";
import type { PedidoResumen } from "./types";

export function listarPedidos(
  token: string | null,
  signal?: AbortSignal,
): Promise<PedidoResumen[]> {
  return apiRequest<PedidoResumen[]>("/pedidos/", { token, signal });
}
