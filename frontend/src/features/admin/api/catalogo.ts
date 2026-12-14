import { z } from "zod";
import { requestAdmin, type AdminRequest } from "./client";

/** Opción de catálogo maestro (categoría, género o plataforma). */
export const catalogOption = z.object({
  id: z.number().int(),
  nombre: z.string(),
  descripcion: z.string().optional().default(""),
  activo: z.boolean().optional().default(true),
});

/** Estado editorial de una oferta; el backend es la fuente de verdad. */
export const estadoPublicacion = z.object({
  codigo: z.string(),
  nombre: z.string(),
  descripcion: z.string().optional().default(""),
});

export const ofertaAdmin = z.object({
  id: z.number().int(),
  plataforma: z.number().int(),
  plataforma_nombre: z.string().nullish().transform((value) => value ?? ""),
  sku: z.string(),
  precio_vigente: z
    .union([z.string(), z.number()])
    .transform((value) => String(value)),
  stock: z.number().int().nonnegative(),
  estado_publicacion: z.string(),
  disponible: z.boolean().optional().default(false),
});

export const videojuegoAdmin = z.object({
  id: z.number().int(),
  titulo: z.string(),
  desarrollador: z.string().optional().default(""),
  descripcion: z.string().optional().default(""),
  portada: z.string().nullish().transform((value) => value ?? ""),
  imagen_url: z.string().optional().default(""),
  fecha_lanzamiento: z.string().nullish().transform((value) => value ?? ""),
  categorias: z.array(z.number().int()).optional().default([]),
  generos: z.array(z.number().int()).optional().default([]),
  categoria_nombre: z.string().nullish().transform((value) => value ?? ""),
  genero_nombre: z.string().nullish().transform((value) => value ?? ""),
  activo: z.boolean(),
  ofertas: z.array(ofertaAdmin).optional().default([]),
});

export type CatalogOption = z.infer<typeof catalogOption>;
export type EstadoPublicacion = z.infer<typeof estadoPublicacion>;
export type OfertaAdmin = z.infer<typeof ofertaAdmin>;
export type VideojuegoAdmin = z.infer<typeof videojuegoAdmin>;

export interface OfertaInput {
  plataforma: number;
  sku: string;
  precio_vigente: string;
  stock: number;
  estado_publicacion: string;
}

export interface RegistroIntegralInput {
  titulo: string;
  desarrollador: string;
  descripcion: string;
  imagen_url: string;
  fecha_lanzamiento: string | null;
  categorias: number[];
  generos: number[];
  activo: boolean;
  ofertas: OfertaInput[];
}

export type VideojuegoPatch = Omit<RegistroIntegralInput, "ofertas">;
export type OfertaPatch = Partial<OfertaInput>;

export interface CatalogoAdmin {
  categorias: CatalogOption[];
  generos: CatalogOption[];
  plataformas: CatalogOption[];
  estados: EstadoPublicacion[];
}

export interface VideojuegoPagina {
  data: VideojuegoAdmin[];
  pagination: { count: number; page: number; total_pages: number };
}

const pagination = z.object({
  count: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  total_pages: z.number().int().nonnegative(),
});

function pageOf<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item), pagination });
}

async function loadAll<T extends z.ZodType>(
  request: AdminRequest,
  path: string,
  item: T,
): Promise<z.infer<T>[]> {
  const rows: z.infer<T>[] = [];
  let page = 1;
  while (true) {
    const result = pageOf(item).parse(
      await requestAdmin(request, path, {
        params: { page: String(page), page_size: "100" },
      }),
    );
    rows.push(...result.data);
    if (page >= result.pagination.total_pages) return rows;
    page += 1;
  }
}

export async function getCatalogoAdmin(request: AdminRequest): Promise<CatalogoAdmin> {
  const [categorias, generos, plataformas, estados] = await Promise.all([
    loadAll(request, "/catalogo/categorias/", catalogOption),
    loadAll(request, "/catalogo/generos/", catalogOption),
    loadAll(request, "/catalogo/plataformas/", catalogOption),
    loadAll(request, "/catalogo/estados-publicacion/", estadoPublicacion),
  ]);
  return { categorias, generos, plataformas, estados };
}

export interface VideojuegoFiltros {
  q?: string;
  categoria?: string;
  genero?: string;
  activo?: string;
  page?: number;
}

export async function listVideojuegos(
  request: AdminRequest,
  filtros: VideojuegoFiltros,
): Promise<VideojuegoPagina> {
  const params: Record<string, string | undefined> = {
    q: filtros.q,
    categoria: filtros.categoria,
    genero: filtros.genero,
    activo: filtros.activo,
    page: String(filtros.page ?? 1),
    page_size: "20",
  };
  return pageOf(videojuegoAdmin).parse(
    await requestAdmin(request, "/catalogo/videojuegos/", { params }),
  );
}

export async function getVideojuego(
  request: AdminRequest,
  id: number,
): Promise<VideojuegoAdmin> {
  const body = z
    .object({ data: videojuegoAdmin })
    .parse(await requestAdmin(request, `/catalogo/videojuegos/${id}/`));
  return body.data;
}

export async function createRegistroIntegral(
  request: AdminRequest,
  body: RegistroIntegralInput,
): Promise<VideojuegoAdmin> {
  const { ofertas, ...ficha } = body;
  const result = z
    .object({ data: videojuegoAdmin })
    .parse(
      await requestAdmin(request, "/catalogo/videojuegos/registro-integral/", {
        method: "POST",
        body: ofertas.length ? { ...ficha, ofertas } : ficha,
      }),
    );
  return result.data;
}

export async function updateVideojuego(
  request: AdminRequest,
  id: number,
  body: VideojuegoPatch,
): Promise<VideojuegoAdmin> {
  const result = z
    .object({ data: videojuegoAdmin })
    .parse(
      await requestAdmin(request, `/catalogo/videojuegos/${id}/`, {
        method: "PATCH",
        body,
      }),
    );
  return result.data;
}

export async function createOferta(
  request: AdminRequest,
  videojuego: number,
  body: OfertaInput,
): Promise<OfertaAdmin> {
  const result = z
    .object({ data: ofertaAdmin })
    .parse(
      await requestAdmin(request, "/catalogo/ofertas/", {
        method: "POST",
        body: { videojuego, ...body },
      }),
    );
  return result.data;
}

export async function updateOferta(
  request: AdminRequest,
  id: number,
  body: OfertaPatch,
): Promise<OfertaAdmin> {
  const result = z
    .object({ data: ofertaAdmin })
    .parse(
      await requestAdmin(request, `/catalogo/ofertas/${id}/`, {
        method: "PATCH",
        body,
      }),
    );
  return result.data;
}
