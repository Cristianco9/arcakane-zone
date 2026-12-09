import type { AddToCartResult, Cart, CartItem } from "./types";
import { z } from "zod";

const API_URL: string = import.meta.env.VITE_API_URL ?? "/api/v1";
const USE_MOCK =
  import.meta.env.VITE_USE_MOCK_CART === "true" &&
  import.meta.env.MODE !== "test";

const NETWORK_MESSAGE =
  "No pudimos conectar con el servidor. Revisa tu conexi├│n e int├®ntalo de nuevo.";

const MOCK_KEY = "arkanezone.mock.cart";

function emptyCart(): Cart {
  return { items: [], itemCount: 0, subtotal: 0 };
}

function readMockCart(): Cart {
  try {
    const raw = localStorage.getItem(MOCK_KEY);
    if (!raw) return emptyCart();
    return JSON.parse(raw) as Cart;
  } catch {
    return emptyCart();
  }
}

function writeMockCart(cart: Cart): void {
  try {
    localStorage.setItem(MOCK_KEY, JSON.stringify(cart));
  } catch {
    /* ignore */
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function firstDefined(...values: unknown[]): unknown {
  return values.find((value) => value !== undefined && value !== null && value !== "");
}

export function normalizeCart(raw: unknown): Cart {
  const root = asRecord(raw);
  if (!root) return emptyCart();
  const data = asRecord(root.data);
  const source = data ?? root;
  const rawItems = Array.isArray(source.detalles)
    ? source.detalles
    : Array.isArray(source.items)
      ? source.items
      : Array.isArray(source.results)
        ? source.results
        : [];

  const items: CartItem[] = rawItems
    .filter((it): it is Record<string, unknown> => !!it && typeof it === "object")
    .map((it, i) => {
      const ofertaDetalle = asRecord(it.oferta_detalle);
      const videojuego = asRecord(ofertaDetalle?.videojuego);
      return {
        id: (it.id as string | number) ?? `item-${i}`,
        offerId: String(
          firstDefined(it.oferta, it.offerId, it.offer_id, it.oferta_id) ?? "",
        ),
        productId: String(
          firstDefined(it.videojuego, it.producto, videojuego?.id) ?? "",
        ),
        title: String(
          firstDefined(
            it.titulo_snapshot,
            it.titulo,
            it.title,
            videojuego?.titulo,
          ) ?? "",
        ),
        platform: String(
          firstDefined(
            it.plataforma_snapshot,
            it.plataforma,
            it.platform,
            ofertaDetalle?.plataforma_nombre,
          ) ?? "",
        ),
        price: Number(
          firstDefined(it.precio_unitario, it.precio, it.price) ?? 0,
        ),
        quantity: Number(firstDefined(it.cantidad, it.quantity) ?? 1),
        cover:
          typeof it.portada === "string"
            ? it.portada
            : typeof videojuego?.imagen_url === "string"
              ? videojuego.imagen_url
              : null,
      };
    });

  const itemCount = items.reduce((sum, it) => sum + it.quantity, 0);
  const subtotal = items.reduce((sum, it) => sum + it.price * it.quantity, 0);
  const totalDeclarado = Number(firstDefined(source.itemCount, source.total_items));
  const subtotalDeclarado = Number(firstDefined(source.subtotal, source.total));

  return {
    items,
    itemCount: Number.isFinite(totalDeclarado) ? totalDeclarado : itemCount,
    subtotal: Number.isFinite(subtotalDeclarado) ? subtotalDeclarado : subtotal,
  };
}

function headers(token?: string | null) {
  const result = new Headers({ Accept: "application/json" });
  if (token) result.set("Authorization", `Token ${token}`);
  return result;
}

export async function confirmCart(token: string, signal?: AbortSignal) {
  const response = await fetch(`${API_URL}/carrito/confirmar/`, {
    method: "POST", credentials: "omit", headers: headers(token), signal,
  });
  const body: unknown = await response.json();
  if (!response.ok) {
    const error = z.object({ error: z.object({ message: z.string() }) }).safeParse(body);
    throw new Error(error.success ? error.data.error.message : "No se pudo confirmar el pedido.");
  }
  return z.object({ success: z.literal(true), data: z.object({
    id: z.number().int(), estado: z.literal("confirmado"), total: z.string(),
  }) }).parse(body).data;
}

export async function fetchCart(token?: string | null): Promise<Cart> {
  if (USE_MOCK) {
    await new Promise((r) => setTimeout(r, 80));
    return readMockCart();
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}/carrito/`, {
      credentials: "include",
      headers: headers(token),
    });
  } catch {
    return emptyCart();
  }

  if (res.status === 401 || res.status === 403) return emptyCart();
  if (!res.ok) return emptyCart();

  try {
    const body: unknown = await res.json();
    return normalizeCart(body);
  } catch {
    return emptyCart();
  }
}

export async function addToCart(
  offerId: string | number,
  quantity = 1,
  token?: string | null,
): Promise<AddToCartResult> {
  if (USE_MOCK) {
    await new Promise((r) => setTimeout(r, 150));
    const cart = readMockCart();
    const idx = cart.items.findIndex((it) => String(it.offerId) === String(offerId));
    const nextItems: CartItem[] =
      idx >= 0
        ? cart.items.map((it, i) =>
            i === idx ? { ...it, quantity: it.quantity + quantity } : it,
          )
        : [
            ...cart.items,
            {
              id: `mock-${offerId}`,
              offerId,
              productId: "",
              title: "",
              platform: "",
              price: 0,
              quantity,
              cover: null,
            },
          ];
    const nextCart: Cart = {
      items: nextItems,
      itemCount: nextItems.reduce((s, it) => s + it.quantity, 0),
      subtotal: nextItems.reduce((s, it) => s + it.price * it.quantity, 0),
    };
    writeMockCart(nextCart);
    return { ok: true, cart: nextCart };
  }

  let res: Response;
  try {
    const requestHeaders = headers(token);
    requestHeaders.set("Content-Type", "application/json");
    res = await fetch(`${API_URL}/carrito/items/`, {
      method: "POST",
      credentials: "include",
      headers: requestHeaders,
      body: JSON.stringify({ oferta: offerId, cantidad: quantity }),
    });
  } catch {
    return { ok: false, kind: "network", message: NETWORK_MESSAGE };
  }

  if (res.status === 401 || res.status === 403) {
    return { ok: false, kind: "unauthorized" };
  }

  if (!res.ok) {
    let message = NETWORK_MESSAGE;
    try {
      const body = (await res.json()) as { error?: unknown };
      const err = body.error;
      if (typeof err === "string") message = err;
      else if (Array.isArray(err)) message = err.map(String).join(", ");
      else if (err && typeof err === "object")
        message = Object.values(err as Record<string, unknown>)
          .flat()
          .map(String)
          .join(", ");
    } catch {
      /* ignore */
    }
    return { ok: false, kind: "validation", errors: [message] };
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  const carrito = normalizeCart(body);
  if (carrito.items.length > 0) {
    return { ok: true, cart: carrito };
  }

  // ``POST /carrito/items/`` devuelve solo la l├¡nea creada, no el carrito
  // completo. Si la respuesta no trae l├¡neas, recargamos el carrito real.
  return { ok: true, cart: await fetchCart(token) };
}

/** Solo para tests / modo mock. */
export function resetMockCart(): void {
  try {
    localStorage.removeItem(MOCK_KEY);
  } catch {
    /* ignore */
  }
}
