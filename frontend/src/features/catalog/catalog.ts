import { categories, platforms, products } from "./data/mockData";
import type { CatalogCategory, Product, ProductFilters, ProductOffer } from "./types";

export const ALL_FILTER = "todas";

function normalize(value: string): string {
  return value
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function getProductById(
  productId: string,
  source: readonly Product[] = products,
): Product | undefined {
  return source.find((product) => product.id === productId);
}

export function getPublishedOffers(product: Product): ProductOffer[] {
  return product.offers.filter((offer) => offer.status === "publicado");
}

export function getStartingPrice(product: Product): number | null {
  const prices = getPublishedOffers(product).map((offer) => offer.price);
  return prices.length > 0 ? Math.min(...prices) : null;
}

export function isProductAvailable(product: Product): boolean {
  return getPublishedOffers(product).some((offer) => offer.stock > 0);
}

export function filterProducts(
  source: readonly Product[],
  filters: ProductFilters = {},
): Product[] {
  const query = normalize(filters.query?.trim() ?? "");
  const categoryId = filters.categoryId ?? ALL_FILTER;
  const platform = filters.platform ?? ALL_FILTER;

  return source.filter((product) => {
    const searchableText = normalize(
      [
        product.title,
        product.description,
        product.category.name,
        product.genre.name,
        product.developer,
        ...product.tags,
      ].join(" "),
    );

    const matchesQuery = query.length === 0 || searchableText.includes(query);
    const matchesCategory =
      categoryId === ALL_FILTER || product.category.id === categoryId;
    const matchesPlatform =
      platform === ALL_FILTER ||
      getPublishedOffers(product).some((offer) => offer.platform === platform);

    return matchesQuery && matchesCategory && matchesPlatform;
  });
}

export function groupProductsByCategory(
  source: readonly Product[],
  categoryList: readonly CatalogCategory[] = categories,
): { category: CatalogCategory; products: Product[] }[] {
  return categoryList
    .map((category) => ({
      category,
      products: source.filter((product) => product.category.id === category.id),
    }))
    .filter((group) => group.products.length > 0);
}

export function getRelatedProducts(
  product: Product,
  source: readonly Product[] = products,
  limit = 3,
): Product[] {
  return source
    .filter((item) => item.id !== product.id && item.category.id === product.category.id)
    .slice(0, limit);
}

export function getAvailablePlatforms(
  source: readonly Product[] = products,
  availablePlatforms: readonly string[] = platforms,
): string[] {
  const usedPlatforms = new Set(
    source.flatMap((product) =>
      getPublishedOffers(product).map((offer) => offer.platform),
    ),
  );
  const conocidas = availablePlatforms.filter((platform) => usedPlatforms.has(platform));
  const adicionales = [...usedPlatforms]
    .filter((platform) => !availablePlatforms.includes(platform))
    .sort((a, b) => a.localeCompare(b, "es"));
  return [...conocidas, ...adicionales];
}

import type { CatalogFilters } from "./types";

// Nota: ALL_FILTER ya existe en este archivo.

export const ORDERING_OPTIONS = [
  { value: "-creado_en", label: "Más recientes" },
  { value: "titulo", label: "Título (A-Z)" },
  { value: "-titulo", label: "Título (Z-A)" },
  { value: "-id", label: "Más vendidos (provisional)" },
] as const;

export const DEFAULT_ORDERING = "-creado_en";

export function parseFilters(searchParams: URLSearchParams): CatalogFilters {
  const rawPage = Number(searchParams.get("page") ?? "1");
  const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
  return {
    q: searchParams.get("q") ?? "",
    categoria: searchParams.get("categoria") ?? ALL_FILTER,
    genero: searchParams.get("genero") ?? ALL_FILTER,
    plataforma: searchParams.get("plataforma") ?? ALL_FILTER,
    ordering: searchParams.get("ordering") ?? DEFAULT_ORDERING,
    page,
  };
}

export function buildFiltersSearchParams(filters: CatalogFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.categoria !== ALL_FILTER) params.set("categoria", filters.categoria);
  if (filters.genero !== ALL_FILTER) params.set("genero", filters.genero);
  if (filters.plataforma !== ALL_FILTER) params.set("plataforma", filters.plataforma);
  if (filters.ordering !== DEFAULT_ORDERING) params.set("ordering", filters.ordering);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params;
}