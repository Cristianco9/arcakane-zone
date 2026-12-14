export interface CatalogCategory {
  id: string;
  name: string;
  description: string;
}

export interface CatalogGenre {
  id: string;
  name: string;
}

export type OfferStatus = "publicado" | "borrador" | "retirado";

export interface ProductOffer {
  id: string;
  platform: string;
  sku: string;
  price: number;
  stock: number;
  status: OfferStatus;
}

export interface ProductFeature {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  title: string;
  description: string;
  longDescription: string;
  cover: string;
  gallery: readonly string[];
  releaseDate: string;
  category: CatalogCategory;
  genre: CatalogGenre;
  developer: string;
  featured: boolean;
  tags: readonly string[];
  features: readonly ProductFeature[];
  offers: readonly ProductOffer[];
}

export interface ProductFilters {
  query?: string;
  categoryId?: string;
  platform?: string;
}

export interface CatalogFilters {
  q: string;
  categoria: string;
  genero: string;
  plataforma: string;
  ordering: string;
  page: number;
}

export interface PaginationMeta {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  next: string | null;
  previous: string | null;
}

export interface CatalogListResult {
  products: Product[];
  pagination: PaginationMeta;
}

export interface PlatformOption {
  id: string;
  name: string;
}

export interface CatalogFilterOptions {
  categories: readonly CatalogCategory[];
  genres: readonly CatalogGenre[];
  platforms: readonly string[];
  /**
   * Plataformas con su id. La API filtra por id, así que la UI usa estos
   * valores al construir la URL y muestra `name` como etiqueta.
   */
  platformOptions?: readonly PlatformOption[];
}

export interface CategoriaRef {
  id: number;
  nombre: string;
}

export interface GeneroRef {
  id: number;
  nombre: string;
}

export interface DesarrolladoraRef {
  id: number;
  nombre: string;
}

export interface DistribuidoraRef {
  id: number;
  nombre: string;
}

export type IdiomaTipo = 'audio' | 'interfaz' | 'subtitulos';

export interface IdiomaVideojuegoRef {
  idioma: { codigo: string; nombre: string };
  tipo: IdiomaTipo;
}

export interface ClasificacionEdadRef {
  codigo: string;
  nombre: string;
}

export interface PlataformaRef {
  id: number;
  nombre: string;
}

/**
 * Oferta = unidad vendible (videojuego + plataforma).
 * `precio_vigente` llega como string decimal desde el backend.
 */
export interface Oferta {
  id: number;
  sku: string;
  precio_vigente: string;
  stock: number;
  plataforma: PlataformaRef;
  estado_publicacion: 'borrador' | 'publicado' | 'retirado' | string;
}

export interface VideojuegoDetalle {
  id: number;
  titulo: string;
  descripcion: string;
  imagen_url: string | null;
  fecha_lanzamiento: string | null;
  clasificacion_edad: ClasificacionEdadRef | null;
  categorias: CategoriaRef[];
  generos: GeneroRef[];
  desarrollador?: string;
  desarrolladoras: DesarrolladoraRef[];
  distribuidoras: DistribuidoraRef[];
  idiomas: IdiomaVideojuegoRef[];
  ofertas: Oferta[];
  /** La API puede o no enviar miniaturas; se muestran solo si existen. */
  miniaturas?: string[];
}