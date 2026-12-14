import { http, HttpResponse } from "msw";
import {
  categories,
  genres,
  platforms,
  products,
} from "../features/catalog/data/mockData";
import type { ProductOffer } from "../features/catalog/types";
import { addToCartHandler, emptyCartHandler } from "./homeHandlers";

const categoriasApi = categories.map((categoria) => ({
  id: Number(categoria.id),
  nombre: categoria.name,
  descripcion: categoria.description,
  activo: true,
}));

const generosApi = genres.map((genero) => ({
  id: Number(genero.id),
  nombre: genero.name,
  descripcion: "",
  activo: true,
}));

const plataformasApi = platforms.map((nombre, indice) => ({
  id: indice + 1,
  nombre,
  descripcion: "",
  activo: true,
}));

let siguienteOfertaId = 1;

function ofertaApi(oferta: ProductOffer) {
  return {
    id: siguienteOfertaId++,
    plataforma: plataformasApi.find((item) => item.nombre === oferta.platform)?.id ?? 0,
    plataforma_nombre: oferta.platform,
    sku: oferta.sku,
    precio_vigente: String(oferta.price),
    stock: oferta.stock,
    estado_publicacion: oferta.status,
    disponible: oferta.stock > 0,
  };
}

export const videojuegosApi = products.map((producto, index) => {
  const ofertas = producto.offers.map(ofertaApi);
  return {
    id: Number(producto.id),
    titulo: producto.title,
    desarrollador: producto.developer,
    descripcion: producto.description,
    portada: producto.cover,
    imagen_url: producto.cover,
    fecha_lanzamiento: producto.releaseDate,
    creado_en: new Date(Date.now() - index * 86_400_000).toISOString(),
    categoria: Number(producto.category.id),
    categoria_nombre: producto.category.name,
    categorias: [Number(producto.category.id)],
    genero: Number(producto.genre.id),
    genero_nombre: producto.genre.name,
    generos: [Number(producto.genre.id)],
    activo: true,
    disponible: ofertas.some((oferta) => oferta.disponible),
    ofertas,
  };
});

export function paginado<T>(datos: readonly T[], solicitud: Request) {
  const url = new URL(solicitud.url);
  const pagina = Number(url.searchParams.get("page") ?? "1");
  const tamano = Number(url.searchParams.get("page_size") ?? "20");
  const inicio = (pagina - 1) * tamano;
  const totalPaginas = Math.max(1, Math.ceil(datos.length / tamano));

  return {
    success: true,
    data: datos.slice(inicio, inicio + tamano),
    pagination: {
      count: datos.length,
      page: pagina,
      page_size: tamano,
      total_pages: totalPaginas,
      next: pagina < totalPaginas ? `?page=${pagina + 1}` : null,
      previous: pagina > 1 ? `?page=${pagina - 1}` : null,
    },
  };
}

type VideojuegoApi = (typeof videojuegosApi)[number];

function aplicarFiltros(datos: VideojuegoApi[], params: URLSearchParams): VideojuegoApi[] {
  let resultado = [...datos];

  const q = params.get("q")?.trim().toLowerCase();
  if (q) {
    resultado = resultado.filter((v) => v.titulo.toLowerCase().includes(q));
  }

  const categoria = params.get("categoria");
  if (categoria) {
    const id = Number(categoria);
    resultado = resultado.filter((v) => v.categorias.includes(id));
  }

  const genero = params.get("genero");
  if (genero) {
    const id = Number(genero);
    resultado = resultado.filter((v) => v.generos.includes(id));
  }

  const plataforma = params.get("plataforma");
  if (plataforma) {
    const id = Number(plataforma);
    resultado = resultado.filter((v) =>
      v.ofertas.some((o) => o.plataforma === id),
    );
  }

  const ordering = params.get("ordering") ?? "-creado_en";
  resultado.sort((a, b) => {
    switch (ordering) {
      case "titulo":
        return a.titulo.localeCompare(b.titulo);
      case "-titulo":
        return b.titulo.localeCompare(a.titulo);
      case "id":
        return a.id - b.id;
      case "-id":
        return b.id - a.id;
      case "creado_en":
        return a.creado_en.localeCompare(b.creado_en);
      case "-creado_en":
      default:
        return b.creado_en.localeCompare(a.creado_en);
    }
  });

  return resultado;
}

export const handlers = [
  // Catálogo: filtros maestros
  http.get("/api/v1/catalogo/categorias/", ({ request }) =>
    HttpResponse.json(paginado(categoriasApi, request)),
  ),
  http.get("/api/v1/catalogo/generos/", ({ request }) =>
    HttpResponse.json(paginado(generosApi, request)),
  ),
  http.get("/api/v1/catalogo/plataformas/", ({ request }) =>
    HttpResponse.json(paginado(plataformasApi, request)),
  ),

  http.get("/api/v1/catalogo/escaparate/", () =>
    HttpResponse.json({
      success: true,
      data: {
        destacados: videojuegosApi.slice(0, 5),
        novedades: videojuegosApi.slice(0, 5),
      },
    }),
  ),
  // Catálogo: listado con filtros + orden + paginación
  http.get("/api/v1/catalogo/videojuegos/", ({ request }) => {
    const url = new URL(request.url);
    const filtrados = aplicarFiltros(videojuegosApi, url.searchParams);
    return HttpResponse.json(paginado(filtrados, request));
  }),
  http.get("/api/v1/catalogo/videojuegos/:id/", ({ params }) => {
    const videojuego = videojuegosApi.find((item) => item.id === Number(params.id));
    if (!videojuego) return new HttpResponse(null, { status: 404 });
    return HttpResponse.json({ success: true, data: videojuego });
  }),
  // Carrito
  emptyCartHandler(),
  addToCartHandler(),
];