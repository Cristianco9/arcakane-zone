export interface OrderLine {
  id: string;
  title: string;
  platform: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface Order {
  id: number;
  estado: string;
  total: number;
  puedeCancelar: boolean;
  lines: OrderLine[];
  creadoEn: string | null;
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
