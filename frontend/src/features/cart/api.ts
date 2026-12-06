import type {
  AddToCartResult,
  Cart,
  CartActionResult,
  CartItem,
  ConfirmOrderResult,
} from "./types";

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
        available: typeof it.disponible === "boolean" ? it.disponible : undefined,
        unavailableReason:
          typeof it.motivo_no_disponible === "string"
            ? it.motivo_no_disponible
            : null,
      };
    });

  const itemCount = items.reduce((sum, it) => sum + it.quantity, 0);
  const subtotal = items.reduce((sum, it) => sum + it.price * it.quantity, 0);
  const totalDeclarado = Number(firstDefined(source.itemCount, source.total_items));
  const subtotalDeclarado = Number(firstDefined(source.subtotal, source.total));
  const advertencias = Array.isArray(source.advertencias) ? source.advertencias : [];
  const warnings = advertencias
    .map((aviso) => {
      if (typeof aviso === "string") return aviso;
      const rec = asRecord(aviso);
      const mensaje = rec?.mensaje ?? rec?.message;
      return typeof mensaje === "string" ? mensaje : "";
    })
    .filter((aviso) => aviso.length > 0);

  return {
    items,
    itemCount: Number.isFinite(totalDeclarado) ? totalDeclarado : itemCount,
    subtotal: Number.isFinite(subtotalDeclarado) ? subtotalDeclarado : subtotal,
    warnings,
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

  // ``POST /carrito/items/`` devuelve solo la línea creada, no el carrito
  // completo. Si la respuesta no trae líneas, recargamos el carrito real.
  return { ok: true, cart: await fetchCart() };
}

/** Totales derivados de las líneas, para el modo mock. */
function withTotals(items: CartItem[]): Cart {
  return {
    items,
    itemCount: items.reduce((sum, it) => sum + it.quantity, 0),
    subtotal: items.reduce((sum, it) => sum + it.price * it.quantity, 0),
    warnings: [],
  };
}

/** Mensaje legible del sobre de error de la API o de un error de validación. */
function apiErrorMessage(body: unknown, fallback = NETWORK_MESSAGE): string {
  const root = asRecord(body);
  if (!root) return fallback;
  const err = root.error;
  if (typeof err === "string") return err;
  const errRec = asRecord(err);
  if (errRec) {
    const message =
      typeof errRec.message === "string" && errRec.message
        ? errRec.message
        : fallback;
    const details = asRecord(errRec.details);
    if (details && Array.isArray(details.errores)) {
      const errores = details.errores.map(String).filter(Boolean);
      if (errores.length > 0) return `${message} ${errores.join(" ")}`;
    }
    if (typeof errRec.details === "string" && errRec.details) {
      return errRec.details;
    }
    if (details) {
      const textos = Object.values(details).flat().map(String).filter(Boolean);
      if (textos.length > 0) return textos.join(", ");
    }
    return message;
  }
  if (typeof root.detail === "string") return root.detail;
  if (Array.isArray(root.detail)) return root.detail.map(String).join(", ");
  return fallback;
}

async function mutateCartItem(
  itemId: string | number,
  method: "PATCH" | "DELETE",
  body?: string,
): Promise<CartActionResult> {
  let res: Response;
  try {
    res = await fetch(
      `${API_URL}/carrito/items/${encodeURIComponent(String(itemId))}/`,
      {
        method,
        credentials: "include",
        headers: {
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body } : {}),
      },
    );
  } catch {
    return { ok: false, kind: "network", message: NETWORK_MESSAGE };
  }

  if (res.status === 401 || res.status === 403) {
    return { ok: false, kind: "unauthorized" };
  }

  if (!res.ok) {
    let errorBody: unknown = null;
    try {
      errorBody = await res.json();
    } catch {
      /* respuesta sin JSON */
    }
    return { ok: false, kind: "validation", errors: [apiErrorMessage(errorBody)] };
  }

  return { ok: true, cart: await fetchCart() };
}

export async function updateCartItem(
  itemId: string | number,
  quantity: number,
): Promise<CartActionResult> {
  if (USE_MOCK) {
    await new Promise((r) => setTimeout(r, 100));
    const cart = readMockCart();
    const items = cart.items
      .map((it) => (String(it.id) === String(itemId) ? { ...it, quantity } : it))
      .filter((it) => it.quantity > 0);
    const next = withTotals(items);
    writeMockCart(next);
    return { ok: true, cart: next };
  }
  return mutateCartItem(itemId, "PATCH", JSON.stringify({ cantidad: quantity }));
}

export async function removeCartItem(
  itemId: string | number,
): Promise<CartActionResult> {
  if (USE_MOCK) {
    await new Promise((r) => setTimeout(r, 100));
    const cart = readMockCart();
    const next = withTotals(cart.items.filter((it) => String(it.id) !== String(itemId)));
    writeMockCart(next);
    return { ok: true, cart: next };
  }
  return mutateCartItem(itemId, "DELETE");
}

/** Confirma el carrito como pedido; no interviene ninguna pasarela de pago. */
export async function confirmCart(): Promise<ConfirmOrderResult> {
  if (USE_MOCK) {
    await new Promise((r) => setTimeout(r, 120));
    const cart = readMockCart();
    if (cart.items.length === 0) {
      return { ok: false, kind: "conflict", message: "El carrito está vacío." };
    }
    writeMockCart(emptyCart());
    return { ok: true, orderId: Date.now() };
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}/carrito/confirmar/`, {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
  } catch {
    return { ok: false, kind: "network", message: NETWORK_MESSAGE };
  }

  if (res.status === 401 || res.status === 403) {
    return { ok: false, kind: "unauthorized" };
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* respuesta sin JSON */
  }

  if (!res.ok) {
    const message = apiErrorMessage(body);
    if (res.status === 409) return { ok: false, kind: "conflict", message };
    return { ok: false, kind: "validation", errors: [message] };
  }

  const data = asRecord(asRecord(body)?.data);
  const id = Number(data?.id);
  return { ok: true, orderId: Number.isFinite(id) ? id : null };
}

/** Solo para tests / modo mock. */
export function resetMockCart(): void {
  try {
    localStorage.removeItem(MOCK_KEY);
  } catch {
    /* ignore */
  }
}