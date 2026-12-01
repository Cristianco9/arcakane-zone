import type { AddToCartResult, Cart, CartItem } from "./types";

const API_URL: string = import.meta.env.VITE_API_URL ?? "/api/v1";
const USE_MOCK =
  import.meta.env.VITE_USE_MOCK_CART === "true" &&
  import.meta.env.MODE !== "test";

const NETWORK_MESSAGE =
  "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";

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

export function normalizeCart(raw: unknown): Cart {
  const root = asRecord(raw);
  if (!root) return emptyCart();
  const data = asRecord(root.data);
  const source = data ?? root;
  const rawItems = Array.isArray(source.items)
    ? (source.items as unknown[])
    : Array.isArray(source.results)
      ? (source.results as unknown[])
      : [];

  const items: CartItem[] = rawItems
    .filter((it): it is Record<string, unknown> => !!it && typeof it === "object")
    .map((it, i) => ({
      id: (it.id as string | number) ?? `item-${i}`,
      offerId:
        (it.oferta as string | number) ??
        (it.offer_id as string | number) ??
        (it.oferta_id as string | number) ??
        "",
      productId: String(it.videojuego ?? it.producto ?? ""),
      title: String(it.titulo ?? it.title ?? ""),
      platform: String(it.plataforma ?? it.platform ?? ""),
      price: Number(it.precio ?? it.price ?? 0),
      quantity: Number(it.cantidad ?? it.quantity ?? 1),
      cover: typeof it.portada === "string" ? it.portada : null,
    }));

  return {
    items,
    itemCount: items.reduce((sum, it) => sum + it.quantity, 0),
    subtotal: items.reduce((sum, it) => sum + it.price * it.quantity, 0),
  };
}

export async function fetchCart(): Promise<Cart> {
  if (USE_MOCK) {
    await new Promise((r) => setTimeout(r, 80));
    return readMockCart();
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}/carrito/`, {
      credentials: "include",
      headers: { Accept: "application/json" },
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
    res = await fetch(`${API_URL}/carrito/items/`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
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

  const body: unknown = await res.json();
  return { ok: true, cart: normalizeCart(body) };
}

/** Solo para tests / modo mock. */
export function resetMockCart(): void {
  try {
    localStorage.removeItem(MOCK_KEY);
  } catch {
    /* ignore */
  }
}