import { useQuery } from "@tanstack/react-query";
import type { CatalogCategory, CatalogGenre, Product } from "./types";

const API_URL: string = import.meta.env.VITE_API_URL ?? "/api/v1";

interface RawVideojuego {
  id?: number | string;
  titulo?: string;
  title?: string;
  descripcion?: string;
  description?: string;
  portada?: string | null;
  imagen_url?: string | null;
  creado_en?: string;
  fecha_lanzamiento?: string | null;
  precio?: number | string;
  categoria?: unknown;
  categoria_nombre?: string;
  genero?: unknown;
  genero_nombre?: string;
  plataforma?: unknown;
  plataforma_nombre?: string;
  categorias?: unknown[];
  generos?: unknown[];
  ofertas?: Array<{
    id?: number | string;
    plataforma?: unknown;
    plataforma_nombre?: string;
    precio_vigente?: number | string;
    precio?: number | string;
    stock?: number;
  }>;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function pickArray(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  const rec = asRecord(json);
  if (!rec) return [];
  const data = rec.data;
  const dataRec = asRecord(data);
  if (dataRec) {
    if (Array.isArray(dataRec.results)) return dataRec.results;
    if (Array.isArray(dataRec.data)) return dataRec.data;
  }
  if (Array.isArray(data)) return data;
  if (Array.isArray(rec.results)) return rec.results;
  return [];
}

function isAlreadyProduct(raw: unknown): raw is Product {
  const rec = asRecord(raw);
  return !!rec && "title" in rec && "offers" in rec;
}

function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

/**
 * Extrae {id, nombre} de una relación que puede venir como:
 *   - número (`categoria: 1`)
 *   - string (`categoria: "1"`)
 *   - objeto (`categoria: { id: 1, nombre: "Acción" }`)
 * Además prioriza el string `categoria_nombre` (contrato del backend/MSW)
 * sobre cualquier nombre embebido.
 */
function extractRelation(
  direct: unknown,
  snakeName: string | undefined,
  array: unknown[] | undefined,
): { id: string; name: string } {
  let id = "";
  let name = "";

  if (typeof direct === "number") id = String(direct);
  else if (typeof direct === "string") id = direct;
  else {
    const rec = asRecord(direct);
    if (rec) {
      const rawId = rec.id;
      if (typeof rawId === "number" || typeof rawId === "string") id = String(rawId);
      const rawName = rec.nombre ?? rec.name;
      if (typeof rawName === "string") name = rawName;
    }
  }

  if (snakeName && typeof snakeName === "string" && snakeName.trim()) {
    name = snakeName;
  }

  if (!name && Array.isArray(array) && array.length > 0) {
    const first = array[0];
    if (typeof first === "number") {
      if (!id) id = String(first);
    } else if (typeof first === "string") {
      if (!id) id = first;
    } else {
      const rec = asRecord(first);
      if (rec) {
        const rawId = rec.id;
        if (typeof rawId === "number" || typeof rawId === "string") {
          if (!id) id = String(rawId);
        }
        const rawName = rec.nombre ?? rec.name;
        if (typeof rawName === "string" && rawName.trim()) name = rawName;
      }
    }
  }

  return { id: id || "0", name: name || "General" };
}

function mapToProduct(raw: unknown, index: number): Product {
  if (isAlreadyProduct(raw)) return raw;
  const r = (asRecord(raw) as RawVideojuego | null) ?? {};

  const offers = Array.isArray(r.ofertas) ? r.ofertas : [];
  const firstOffer = offers[0];

  const categoryData = extractRelation(r.categoria, r.categoria_nombre, r.categorias);
  const genreData = extractRelation(r.genero, r.genero_nombre, r.generos);

  const platformFromFirstOffer = (): string => {
    if (!firstOffer) {
      const p = extractRelation(r.plataforma, r.plataforma_nombre, undefined);
      return p.name !== "General" ? p.name : "PC";
    }
    if (typeof firstOffer.plataforma === "string") return firstOffer.plataforma;
    if (firstOffer.plataforma_nombre) return firstOffer.plataforma_nombre;
    const p = extractRelation(firstOffer.plataforma, undefined, undefined);
    if (p.name !== "General") return p.name;
    if (typeof firstOffer.plataforma === "number") return `Plataforma ${firstOffer.plataforma}`;
    return "PC";
  };

  const cover =
    (typeof r.imagen_url === "string" && r.imagen_url) ||
    (typeof r.portada === "string" && r.portada) ||
    "";

  const category: CatalogCategory = {
    id: categoryData.id,
    name: categoryData.name,
    description: "",
  };
  const genre: CatalogGenre = {
    id: genreData.id,
    name: genreData.name,
  };

  const mappedOffers =
    offers.length > 0
      ? offers.map((o, i) => {
          const platformName =
            typeof o.plataforma === "string"
              ? o.plataforma
              : o.plataforma_nombre ??
                extractRelation(o.plataforma, undefined, undefined).name ??
                "PC";
          return {
            id: String(o.id ?? `${index}-${i}`),
            platform: platformName,
            sku: "",
            price: toNumber(o.precio_vigente ?? o.precio, 0),
            stock: toNumber(o.stock, 0),
            status: "publicado" as const,
          };
        })
      : [
          {
            id: `default-${r.id ?? index}`,
            platform: platformFromFirstOffer(),
            sku: "",
            price: toNumber(r.precio, 0),
            stock: 0,
            status: "publicado" as const,
          },
        ];

  return {
    id: String(r.id ?? index),
    title: r.titulo ?? r.title ?? "Sin título",
    description: r.descripcion ?? r.description ?? "",
    longDescription: r.descripcion ?? r.description ?? "",
    cover,
    gallery: [],
    releaseDate: r.fecha_lanzamiento ?? r.creado_en ?? new Date().toISOString(),
    category,
    genre,
    developer: "",
    featured: index === 0,
    tags: [],
    features: [],
    offers: mappedOffers,
  };
}

async function fetchProducts(params: {
  ordering?: string;
  page_size?: number;
}): Promise<Product[]> {
  const search = new URLSearchParams();
  if (params.ordering) search.set("ordering", params.ordering);
  if (params.page_size) search.set("page_size", String(params.page_size));
  const qs = search.toString();
  const url = `${API_URL}/catalogo/videojuegos/${qs ? `?${qs}` : ""}`;

  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`No se pudo cargar el catálogo (${res.status}).`);
  const json: unknown = await res.json();
  return pickArray(json).map((raw, i) => mapToProduct(raw, i));
}

export function useNovedades() {
  return useQuery({
    queryKey: ["home", "novedades"],
    queryFn: () => fetchProducts({ ordering: "-creado_en", page_size: 5 }),
  });
}

export function useMasVendidos() {
  // NOTA (AZ-S2-FE-01): la API todavía no expone un criterio de "más vendidos".
  // Orden provisional: id descendente. Reemplazar cuando exista endpoint
  // GET /catalogo/videojuegos/mas-vendidos/ o ?ordering=-ventas.
  return useQuery({
    queryKey: ["home", "mas-vendidos"],
    queryFn: () => fetchProducts({ ordering: "-id", page_size: 5 }),
  });
}

export function useHeroCandidates() {
  return useQuery({
    queryKey: ["home", "hero"],
    queryFn: () => fetchProducts({ page_size: 5 }),
  });
}