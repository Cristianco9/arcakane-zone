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
}
