<<<<<<< HEAD
export interface DashboardResumen {
  total_ventas: string;
  num_ventas_confirmadas: number;
  total_ventas_periodo: string;
  num_ventas_periodo: number;
  num_pedidos_pagados: number;
  num_pedidos_confirmados: number;
  total_pedidos: number;
  conteo_pendiente: number;
  conteo_pagado: number;
  conteo_confirmado: number;
  conteo_cancelado: number;
  umbral_bajo_stock: number;
  desde: string;
  hasta: string;
  zona_horaria: string;
}

export interface DashboardUsuarios {
  total: number;
  activos: number;
  inactivos: number;
  nuevos_periodo: number;
}

export interface DashboardCatalogo {
  videojuegos_activos: number;
  ofertas_publicadas: number;
  ofertas_disponibles: number;
  ofertas_agotadas: number;
  ofertas_bajo_stock: number;
  umbral_bajo_stock: number;
}

export interface ActividadReciente {
  id: number;
  actor_id: number | null;
  accion: string;
  tipo_recurso: string;
  recurso_id: string;
  fecha_hora: string;
  resultado: "exito" | "fallo";
}

export interface OfertaReporte {
  id: number;
  stock: number;
  precio_vigente?: string | number;
  sku?: string;
  disponible?: boolean;
  videojuego_titulo?: string;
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
  usuarios: DashboardUsuarios;
  catalogo: DashboardCatalogo;
  agotados: OfertaReporte[];
  bajo_stock: OfertaReporte[];
  actividad_reciente: ActividadReciente[];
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
=======
export interface DashboardResumen {
  total_ventas: string;
  num_ventas_confirmadas: number;
  total_ventas_periodo: string;
  num_ventas_periodo: number;
  num_pedidos_pagados: number;
  num_pedidos_confirmados: number;
  total_pedidos: number;
  conteo_pendiente: number;
  conteo_pagado: number;
  conteo_confirmado: number;
  conteo_cancelado: number;
  umbral_bajo_stock: number;
  desde: string;
  hasta: string;
  zona_horaria: string;
}

export interface DashboardUsuarios {
  total: number;
  activos: number;
  inactivos: number;
  nuevos_periodo: number;
}

export interface DashboardCatalogo {
  videojuegos_activos: number;
  ofertas_publicadas: number;
  ofertas_disponibles: number;
  ofertas_agotadas: number;
  ofertas_bajo_stock: number;
  umbral_bajo_stock: number;
}

export interface ActividadReciente {
  id: number;
  actor_id: number | null;
  accion: string;
  tipo_recurso: string;
  recurso_id: string;
  fecha_hora: string;
  resultado: "exito" | "fallo";
}

export interface OfertaReporte {
  id: number;
  stock: number;
  precio_vigente?: string | number;
  sku?: string;
  disponible?: boolean;
  videojuego_titulo?: string;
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
  usuarios: DashboardUsuarios;
  catalogo: DashboardCatalogo;
  agotados: OfertaReporte[];
  bajo_stock: OfertaReporte[];
  actividad_reciente: ActividadReciente[];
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
>>>>>>> AZ-S3-FE-11-ampliar-dashboard-indicadores-globales-119
}