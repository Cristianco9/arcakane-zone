export interface PedidoDetalle {
  id: number;
  cantidad: number;
  titulo_snapshot: string;
  plataforma_snapshot: string;
  precio_unitario?: string;
  subtotal: string;
}

export interface PedidoResumen {
  id: number;
  estado: string;
  total: string;
  creado_en: string;
  actualizado_en?: string;
  puede_cancelar?: boolean;
  detalles: PedidoDetalle[];
}
