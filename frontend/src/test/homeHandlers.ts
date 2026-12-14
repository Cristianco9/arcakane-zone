import { http, HttpResponse } from "msw";
import { products } from "../features/catalog/data/mockData";

const API = "*/api/v1";

export function escaparateHandler() {
  return http.get(`${API}/catalogo/escaparate/`, () => HttpResponse.json({
    success: true,
    data: { destacados: products.slice(0, 5), novedades: products.slice(-5), ofertas: [] },
  }));
}

export function videojuegosHandler() {
  return http.get(`${API}/catalogo/videojuegos/`, ({ request }) => {
    const url = new URL(request.url);
    const pageSize = Number(url.searchParams.get("page_size") ?? 5);
    return HttpResponse.json({
      success: true,
      data: { results: products.slice(0, pageSize) },
    });
  });
}

export function emptyCartHandler() {
  return http.get(`${API}/carrito/`, () =>
    HttpResponse.json({
      success: true,
      data: { items: [], itemCount: 0, subtotal: 0 },
    }),
  );
}

export function addToCartHandler() {
  return http.post(`${API}/carrito/items/`, async () =>
    HttpResponse.json({
      success: true,
      data: {
        items: [
          {
            id: "1",
            offerId: "o-1-pc",
            productId: "1",
            title: "Neon Drift",
            platform: "PC",
            price: 89000,
            quantity: 1,
            cover: "",
          },
        ],
        itemCount: 1,
        subtotal: 89000,
      },
    }),
  );
}

export const homeHandlers = [videojuegosHandler(), emptyCartHandler(), addToCartHandler()];
