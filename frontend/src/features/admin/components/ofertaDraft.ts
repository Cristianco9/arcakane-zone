export interface OfertaDraft {
  key: string;
  plataforma: number;
  sku: string;
  precio_vigente: string;
  stock: string;
  estado_publicacion: string;
}

export function emptyOferta(estadoPredeterminado: string): OfertaDraft {
  return {
    key: "nueva",
    plataforma: 0,
    sku: "",
    precio_vigente: "",
    stock: "0",
    estado_publicacion: estadoPredeterminado,
  };
}
