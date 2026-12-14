import { useQuery } from "@tanstack/react-query";
import { ALL_FILTER } from "./catalog";
import type {
  CatalogCategory,
  CatalogFilterOptions,
  CatalogFilters,
  CatalogGenre,
  CatalogListResult,
  PaginationMeta,
  Product,
} from "./types";

const API_URL: string = import.meta.env.VITE_API_URL ?? "/api/v1";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function pickArray(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  const rec = asRecord(json);
  if (!rec) return [];
  const data = rec.data;
  if (Array.isArray(data)) return data;
  const dataRec = asRecord(data);
  if (dataRec && Array.isArray(dataRec.results)) return dataRec.results;
  if (Array.isArray(rec.results)) return rec.results;
  return [];
}

function pickPagination(json: unknown): PaginationMeta {
  const rec = asRecord(json);
  const pag = asRecord(rec?.pagination) ?? asRecord(asRecord(rec?.data)?.pagination) ?? {};
  const count = Number(pag.count ?? 0);
  const page = Number(pag.page ?? 1);
  const page_size = Number(pag.page_size ?? 20);
  const total_pages = Number(
    pag.total_pages ?? Math.max(1, Math.ceil(count / Math.max(1, page_size))),
  );
  return {
    count,
    page,
    page_size,
    total_pages,
    next: typeof pag.next === "string" ? pag.next : null,
    previous: typeof pag.previous === "string" ? pag.previous : null,
  };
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

  if (snakeName && typeof snakeName === "string" && snakeName.trim()) name = snakeName;

  if (!name && Array.isArray(array) && array.length > 0) {
    const first = array[0];
    if (typeof first === "number" && !id) id = String(first);
    else if (typeof first === "string" && !id) id = first;
    else {
      const rec = asRecord(first);
      if (rec) {
        const rawId = rec.id;
        if ((typeof rawId === "number" || typeof rawId === "string") && !id) {
          id = String(rawId);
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
  const r = (asRecord(raw) as Record<string, unknown> | null) ?? {};

  const rawOfertas = r.ofertas;
  const offers = Array.isArray(rawOfertas) ? rawOfertas : [];
  const firstOffer = offers[0] as Record<string, unknown> | undefined;

  const categoryData = extractRelation(
    r.categoria,
    typeof r.categoria_nombre === "string" ? r.categoria_nombre : undefined,
    Array.isArray(r.categorias) ? r.categorias : undefined,
  );
  const genreData = extractRelation(
    r.genero,
    typeof r.genero_nombre === "string" ? r.genero_nombre : undefined,
    Array.isArray(r.generos) ? r.generos : undefined,
  );

  const platformFromFirstOffer = (): string => {
    if (!firstOffer) {
      const p = extractRelation(
        r.plataforma,
        typeof r.plataforma_nombre === "string" ? r.plataforma_nombre : undefined,
        undefined,
      );
      return p.name !== "General" ? p.name : "PC";
    }
    const offerPlatform = firstOffer.plataforma;
    if (typeof offerPlatform === "string") return offerPlatform;
    if (typeof firstOffer.plataforma_nombre === "string") return firstOffer.plataforma_nombre;
    const p = extractRelation(offerPlatform, undefined, undefined);
    if (p.name !== "General") return p.name;
    if (typeof offerPlatform === "number") return `Plataforma ${offerPlatform}`;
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
  const genre: CatalogGenre = { id: genreData.id, name: genreData.name };

  const mappedOffers =
    offers.length > 0
      ? offers.map((o, i) => {
          const rec = (o as Record<string, unknown>) ?? {};
          const offerPlatform = rec.plataforma;
          const platformName =
            typeof offerPlatform === "string"
              ? offerPlatform
              : typeof rec.plataforma_nombre === "string"
                ? rec.plataforma_nombre
                : extractRelation(offerPlatform, undefined, undefined).name;
          return {
            id: String(rec.id ?? `${index}-${i}`),
            platform: platformName === "General" ? "PC" : platformName,
            sku: typeof rec.sku === "string" ? rec.sku : "",
            price: toNumber(rec.precio_vigente ?? rec.precio, 0),
            stock: toNumber(rec.stock, 0),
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
    title: String(r.titulo ?? r.title ?? "Sin título"),
    description: String(r.descripcion ?? r.description ?? ""),
    longDescription: String(r.descripcion ?? r.description ?? ""),
    cover,
    gallery: [],
    releaseDate: String(r.fecha_lanzamiento ?? r.creado_en ?? new Date().toISOString()),
    category,
    genre,
    developer: "",
    featured: index === 0,
    tags: [],
    features: [],
    offers: mappedOffers,
  };
}

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { Accept: "application/json" }, credentials: "omit" });
  if (!res.ok) throw new Error(`Error ${res.status} al cargar ${url}`);
  return res.json() as Promise<unknown>;
}

function mapOption(raw: unknown): { id: string; name: string } {
  const rec = asRecord(raw) ?? {};
  const id = rec.id;
  return {
    id: typeof id === "number" || typeof id === "string" ? String(id) : "0",
    name: String(rec.nombre ?? rec.name ?? "Sin nombre"),
  };
}

async function fetchFilterOptions(): Promise<CatalogFilterOptions> {
  const [cat, gen, plat] = await Promise.all([
    fetchJson(`${API_URL}/catalogo/categorias/?page_size=200`),
    fetchJson(`${API_URL}/catalogo/generos/?page_size=200`),
    fetchJson(`${API_URL}/catalogo/plataformas/?page_size=200`),
  ]);

  const categories: CatalogCategory[] = pickArray(cat).map((raw) => {
    const { id, name } = mapOption(raw);
    const rec = asRecord(raw) ?? {};
    return {
      id,
      name,
      description: typeof rec.descripcion === "string" ? rec.descripcion : "",
    };
  });
  const genres: CatalogGenre[] = pickArray(gen).map((raw) => mapOption(raw));
  const platformOptions = pickArray(plat).map((raw) => mapOption(raw));
  const platforms = platformOptions.map((plataforma) => plataforma.name);

  return { categories, genres, platforms, platformOptions };
}

function buildProductsUrl(filters: CatalogFilters): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.categoria !== ALL_FILTER) params.set("categoria", filters.categoria);
  if (filters.genero !== ALL_FILTER) params.set("genero", filters.genero);
  if (filters.plataforma !== ALL_FILTER)
    params.set("plataforma", filters.plataforma);
  if (filters.ordering) params.set("ordering", filters.ordering);
  if (filters.page > 1) params.set("page", String(filters.page));
  params.set("page_size", "12");
  return `${API_URL}/catalogo/videojuegos/?${params.toString()}`;
}

export function useCatalogFilterOptions() {
  return useQuery({
    queryKey: ["catalog", "filters"],
    queryFn: fetchFilterOptions,
    staleTime: 5 * 60_000,
  });
}

export function useCatalogProductsFiltered(filters: CatalogFilters) {
  return useQuery({
    queryKey: ["catalog", "products", filters],
    queryFn: async (): Promise<CatalogListResult> => {
      const json = await fetchJson(buildProductsUrl(filters));
      const products = pickArray(json).map((raw, i) => mapToProduct(raw, i));
      return { products, pagination: pickPagination(json) };
    },
  });
}