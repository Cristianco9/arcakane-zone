export interface DashboardResumen {
  total_ventas: string;
  num_pedidos_pagados: number;
  conteo_pendiente: number;
  conteo_pagado: number;
  conteo_cancelado: number;
  umbral_bajo_stock: number;
}

export interface OfertaReporte {
  id: number;
  stock: number;
  precio_vigente?: string | number;
  videojuego?: {
    id?: number;
    titulo?: string;
    categorias?: Array<{ id: number; nombre: string } | number>;
    activo?: boolean;
  };
  plataforma?: { id?: number; nombre?: string } | number;
  plataforma_nombre?: string;
  estado_publicacion?: string;
}

export interface DashboardResponse {
  resumen: DashboardResumen;
  agotados: OfertaReporte[];
  bajo_stock: OfertaReporte[];
}

export interface VentaDetalleReporte {
  id?: number;
  cantidad?: number;
  precio_unitario?: string | number;
  subtotal?: string | number;
  oferta?: {
    id?: number;
    videojuego?: { id?: number; titulo?: string; categorias?: Array<{ id: number; nombre: string }> };
    plataforma?: { id?: number; nombre?: string };
  };
  oferta_detalle?: {
    videojuego?: { id?: number; titulo?: string; categorias?: Array<{ id: number; nombre: string }> };
  };
}

export interface VentaReporte {
  id: number;
  total: string | number;
  registrada_en?: string;
  fecha?: string;
  pedido?: {
    id?: number;
    estado?: string;
    cliente?: { id?: number; username?: string } | number;
    detalles?: VentaDetalleReporte[];
  };
  detalles?: VentaDetalleReporte[];
}

export interface VentasResumen {
  total_periodo: string;
  cantidad_ventas: number;
  desde?: string | null;
  hasta?: string | null;
}

export interface ReportePagination {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
}

export interface VentasResponse {
  resultados: VentaReporte[];
  resumen: VentasResumen;
  pagination?: ReportePagination;
}

export interface InventarioResumen {
  filtro: string;
  umbral_bajo_stock: number;
  total_agotados: number;
  total_bajo_stock: number;
}

export interface InventarioResponse {
  resultados: OfertaReporte[];
  resumen: InventarioResumen;
  pagination?: ReportePagination;
}

export interface VideojuegosResumen {
  filtros: Record<string, unknown>;
  categorias: number;
  generos: number;
  plataformas: number;
}

export interface VideojuegosResponse {
  resultados: OfertaReporte[];
  resumen: VideojuegosResumen;
  pagination?: ReportePagination;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
  pagination?: {
    count: number;
    page: number;
    page_size: number;
    total_pages: number;
    next: string | null;
    previous: string | null;
  };
}