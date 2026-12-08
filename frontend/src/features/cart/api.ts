import type {
  AddToCartResult,
  Cart,
  CartActionResult,
  CartItem,
  ConfirmOrderResult,
import { ApiError } from "@/lib/http";
import type {
  AddToCartResult,
  Cart,
  CartItem,
  CartWarning,
} from "./types";

const API_URL: string = import.meta.env.VITE_API_URL ?? "/api/v1";
const USE_MOCK =
  import.meta.env.VITE_USE_MOCK_CART === "true" &&
  import.meta.env.MODE !== "test";

const NETWORK_MESSAGE =
  "No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.";

const MOCK_KEY = "arkanezone.mock.cart";

interface CartRequestOptions {
  method?: string;
  body?: string | null;
  token?: string | null;
  signal?: AbortSignal;
}

interface ErrorInfo {
  message: string;
  code?: string;
  details?: unknown;
}

function redondear(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Recalcula contadores/importes locales sin perder los avisos del backend. */
export function recalcularCarrito(
  items: CartItem[],
  warnings: CartWarning[] = [],
  total?: number,
): Cart {
  const subtotal = redondear(
    items.reduce((suma, item) => suma + item.price * item.quantity, 0),
  );

  return {
    items,
    itemCount: items.reduce((suma, item) => suma + item.quantity, 0),
    subtotal,
    total: redondear(
      typeof total === "number" && Number.isFinite(total) ? total : subtotal,
    ),
    warnings,
  };
}

function emptyCart(): Cart {
  return recalcularCarrito([]);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function firstDefined(...values: unknown[]): unknown {
  return values.find(
    (value) => value !== undefined && value !== null && value !== "",
  );
}

function numero(value: unknown, fallback = 0): number {
  const numero = Number(value);
  return Number.isFinite(numero) ? numero : fallback;
}

function numeroOpcional(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const numero = Number(value);
  return Number.isFinite(numero) ? numero : undefined;
}

function textoOpcional(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function idOpcional(value: unknown): string | number | undefined {
  return typeof value === "string" || typeof value === "number"
    ? value
    : undefined;
}

function normalizarAdvertencia(value: unknown): CartWarning | null {
  const item = asRecord(value);
  if (!item) return null;

  const mensaje = firstDefined(item.mensaje, item.message);
  return {
    code: String(firstDefined(item.codigo, item.code) ?? "advertencia"),
    detailId: idOpcional(firstDefined(item.detalle_id, item.detailId)),
    title: textoOpcional(firstDefined(item.titulo, item.title)),
    platform: textoOpcional(firstDefined(item.plataforma, item.platform)),
    quantity: numeroOpcional(firstDefined(item.cantidad, item.quantity)),
    message: typeof mensaje === "string" ? mensaje : "",
    stock: numeroOpcional(item.stock),
    previousPrice: textoOpcional(
      firstDefined(item.precio_anterior, item.previousPrice),
    ),
    newPrice: textoOpcional(firstDefined(item.precio_nuevo, item.newPrice)),
    reason: textoOpcional(firstDefined(item.motivo, item.reason)),
  };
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
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item, indice) => {
      const ofertaDetalle = asRecord(item.oferta_detalle);
      const videojuego = asRecord(ofertaDetalle?.videojuego);
      const disponible = firstDefined(item.disponible, item.available);
      const motivo = firstDefined(
        item.motivo_no_disponible,
        item.unavailableReason,
      );

      return {
        id: idOpcional(item.id) ?? `item-${indice}`,
        offerId: String(
          firstDefined(item.oferta, item.offerId, item.offer_id, item.oferta_id) ??
            "",
        ),
        productId: String(
          firstDefined(item.videojuego, item.producto, videojuego?.id) ?? "",
        ),
        title: String(
          firstDefined(
            item.titulo_snapshot,
            item.titulo,
            item.title,
            videojuego?.titulo,
          ) ?? "",
        ),
        platform: String(
          firstDefined(
            item.plataforma_snapshot,
            item.plataforma,
            item.platform,
            ofertaDetalle?.plataforma_nombre,
          ) ?? "",
        ),
        sku: textoOpcional(firstDefined(item.sku, ofertaDetalle?.sku)),
        price: numero(firstDefined(item.precio_unitario, item.precio, item.price)),
        quantity: numero(firstDefined(item.cantidad, item.quantity) ?? 1, 1),
        cover:
          typeof item.portada === "string"
            ? item.portada
            : typeof videojuego?.imagen_url === "string"
              ? videojuego.imagen_url
              : null,
        stock: numeroOpcional(firstDefined(ofertaDetalle?.stock, item.stock)),
        available: typeof disponible === "boolean" ? disponible : undefined,
        unavailableReason:
          typeof motivo === "string" && motivo ? motivo : null,
      };
    });

  const rawWarnings = Array.isArray(source.advertencias)
    ? source.advertencias
    : Array.isArray(source.warnings)
      ? source.warnings
      : [];
  const warnings = rawWarnings
    .map(normalizarAdvertencia)
    .filter((warning): warning is CartWarning => warning !== null);

  const carrito = recalcularCarrito(
    items,
    warnings,
    numeroOpcional(firstDefined(source.total, source.subtotal)),
  );

  return {
    ...carrito,
    itemCount:
      numeroOpcional(firstDefined(source.total_items, source.itemCount)) ??
      carrito.itemCount,
  };
}

function leerMockCart(): Cart {
  try {
    const raw = localStorage.getItem(MOCK_KEY);
    if (!raw) return emptyCart();
    return normalizeCart(JSON.parse(raw) as unknown);
  } catch {
    return emptyCart();
  }
}

function escribirMockCart(cart: Cart): void {
  try {
    localStorage.setItem(MOCK_KEY, JSON.stringify(cart));
  } catch {
    /* ignore */
  }
}

function recogerMensajes(value: unknown): string[] {
  if (typeof value === "string") return value ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(recogerMensajes);
  const record = asRecord(value);
  if (!record) return [];
  return Object.values(record).flatMap(recogerMensajes);
}

function describirError(payload: unknown): ErrorInfo {
  const root = asRecord(payload);
  const errorRaw = root?.error;

  if (typeof errorRaw === "string") {
    return { message: errorRaw };
  }

  const error = asRecord(errorRaw);
  if (!error) {
    return { message: "No se pudo completar la solicitud." };
  }

  const message = typeof error.message === "string" ? error.message : undefined;
  const code = typeof error.code === "string" ? error.code : undefined;
  const details = error.details;
  const detalles = recogerMensajes(details).join(" ");
  const mensajeFinal =
    detalles && (!message || code === "datos_invalidos")
      ? detalles
      : (message ?? detalles);

  return {
    message: mensajeFinal || "No se pudo completar la solicitud.",
    code,
    details,
  };
}

function extraerData(payload: unknown): unknown {
  const root = asRecord(payload);
  if (root && root.success === true && "data" in root) {
    return root.data;
  }
  return payload;
}

async function leerJson(response: Response): Promise<unknown> {
  const texto = await response.text();
  if (!texto) return null;
  try {
    return JSON.parse(texto) as unknown;
  } catch {
    return null;
  }
}

async function request(
  path: string,
  options: CartRequestOptions = {},
): Promise<unknown> {
  const method = (options.method ?? "GET").toUpperCase();
  const headers = new Headers({ Accept: "application/json" });
  if (options.body !== undefined && options.body !== null) {
    headers.set("Content-Type", "application/json");
  }
  if (options.token) {
    headers.set("Authorization", `Token ${options.token}`);
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      credentials: "include",
      headers,
      body: options.body ?? undefined,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError(NETWORK_MESSAGE, 0);
  }

  const payload = await leerJson(response);
  if (!response.ok) {
    const info = describirError(payload);
    throw new ApiError(info.message, response.status, info.code, info.details);
  }

  const root = asRecord(payload);
  if (root?.success === false) {
    const info = describirError(payload);
    throw new ApiError(info.message, response.status, info.code, info.details);
  }

  return extraerData(payload);
}

function resultadoDeFallo(error: unknown): AddToCartResult {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      return { ok: false, kind: "unauthorized" };
    }
    if (error.status === 0) {
      return { ok: false, kind: "network", message: error.message };
    }
    return { ok: false, kind: "validation", errors: [error.message] };
  }
  return { ok: false, kind: "network", message: NETWORK_MESSAGE };
}

export async function fetchCart(token?: string | null): Promise<Cart> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 80));
    return leerMockCart();
  }

  const data = await request("/carrito/", { token });
  return normalizeCart(data);
}

export async function addToCart(
  offerId: string | number,
  quantity = 1,
  token?: string | null,
): Promise<AddToCartResult> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    const cart = leerMockCart();
    const indice = cart.items.findIndex(
      (item) => String(item.offerId) === String(offerId),
    );
    const items: CartItem[] =
      indice >= 0
        ? cart.items.map((item, posicion) =>
            posicion === indice
              ? { ...item, quantity: item.quantity + quantity }
              : item,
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
    const nextCart = recalcularCarrito(items, cart.warnings);
    escribirMockCart(nextCart);
    return { ok: true, cart: nextCart };
  }

  let data: unknown;
  try {
    data = await request("/carrito/items/", {
      method: "POST",
      body: JSON.stringify({ oferta: offerId, cantidad: quantity }),
      token,
    });
  } catch (error) {
    return resultadoDeFallo(error);
  }

  // ``POST /carrito/items/`` devuelve solo la línea creada, no el carrito
  // completo. Si la respuesta no trae líneas, recargamos el carrito real.
  const carrito = normalizeCart(data);
  if (carrito.items.length > 0) {
    return { ok: true, cart: carrito };
  }

  try {
    return { ok: true, cart: await fetchCart(token) };
  } catch (error) {
    return resultadoDeFallo(error);
  }
}

export async function updateCartItem(
  itemId: string | number,
  quantity: number,
  token?: string | null,
): Promise<Cart> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 120));
    const cart = leerMockCart();
    const items =
      quantity <= 0
        ? cart.items.filter((item) => String(item.id) !== String(itemId))
        : cart.items.map((item) =>
            String(item.id) === String(itemId)
              ? { ...item, quantity }
              : item,
          );
    const nextCart = recalcularCarrito(items, cart.warnings);
    escribirMockCart(nextCart);
    return nextCart;
  }

  await request(`/carrito/items/${encodeURIComponent(String(itemId))}/`, {
    method: "PATCH",
    body: JSON.stringify({ cantidad: quantity }),
    token,
  });
  return fetchCart(token);
}

export async function removeCartItem(
  itemId: string | number,
  token?: string | null,
): Promise<Cart> {
  if (USE_MOCK) {
    await new Promise((resolve) => setTimeout(resolve, 120));
    const cart = leerMockCart();
    const items = cart.items.filter(
      (item) => String(item.id) !== String(itemId),
    );
    const nextCart = recalcularCarrito(items, cart.warnings);
    escribirMockCart(nextCart);
    return nextCart;
  }

  await request(`/carrito/items/${encodeURIComponent(String(itemId))}/`, {
    method: "DELETE",
    token,
  });
  return fetchCart(token);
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
