import type { Order, OrderLine, PedidoResumen } from "./types";

const API_URL: string = import.meta.env.VITE_API_URL ?? "/api/v1";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

function toNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Convierte una respuesta del backend en un pedido, o `null` si no es v├ílida. */
export function normalizeOrder(raw: unknown): Order | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = Number(rec.id);
  if (!Number.isFinite(id)) return null;

  const detalles = Array.isArray(rec.detalles) ? rec.detalles : [];
  const lines: OrderLine[] = detalles.flatMap((rawDetalle, index) => {
    const detalle = asRecord(rawDetalle);
    if (!detalle) return [];
    const oferta = asRecord(detalle.oferta_detalle);
    const videojuego = asRecord(oferta?.videojuego);
    const cantidad = toNumber(detalle.cantidad, 0);
    const precio = toNumber(detalle.precio_unitario, 0);
    return [
      {
        id: String(detalle.id ?? index),
        title: String(
          detalle.titulo_snapshot ?? videojuego?.titulo ?? "Juego",
        ),
        platform: String(
          detalle.plataforma_snapshot ?? oferta?.plataforma_nombre ?? "",
        ),
        quantity: cantidad,
        unitPrice: precio,
        subtotal: toNumber(detalle.subtotal, precio * cantidad),
      },
    ];
  });

  return {
    id,
    estado: String(rec.estado ?? ""),
    total: toNumber(rec.total, 0),
    puedeCancelar: rec.puede_cancelar === true,
    lines,
    creadoEn: typeof rec.creado_en === "string" ? rec.creado_en : null,
  };
}

function orderHeaders(token?: string | null) {
  const headers = new Headers({ Accept: "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return headers;
}

async function fetchJson(url: string, token?: string | null): Promise<unknown> {
  const res = await fetch(url, {
    credentials: "omit",
    headers: orderHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`No se pudieron cargar tus pedidos (HTTP ${res.status}).`);
  }
  return res.json() as Promise<unknown>;
}

/** Recorre todas las p├íginas del listado de pedidos del usuario. */
export async function fetchOrders(pageSize = 50, token?: string | null): Promise<Order[]> {
  const orders: Order[] = [];
  let page = 1;

  for (;;) {
    const body = await fetchJson(
      `${API_URL}/pedidos/?page=${page}&page_size=${pageSize}`,
      token,
    );
    const root = asRecord(body) ?? {};
    const data = root.data;
    const rawList = Array.isArray(data) ? data : [];
    for (const raw of rawList) {
      const order = normalizeOrder(raw);
      if (order) orders.push(order);
    }

    const pagination =
      asRecord(root.pagination) ?? asRecord(asRecord(data)?.pagination);
    const totalPages = toNumber(pagination?.total_pages, 1);
    if (rawList.length === 0 || page >= totalPages) break;
    page += 1;
  }

  return orders;
}

/** Devuelve `null` cuando el pedido no existe o no pertenece al usuario. */
export async function fetchOrder(id: string | number, token?: string | null): Promise<Order | null> {
  const res = await fetch(
    `${API_URL}/pedidos/${encodeURIComponent(String(id))}/`,
    { credentials: "omit", headers: orderHeaders(token) },
  );
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`No se pudo cargar el pedido (HTTP ${res.status}).`);
  }
  const body: unknown = await res.json();
  return normalizeOrder(asRecord(body)?.data);
}


/** Lista pedidos del usuario autenticado (usado por Perfil/Mis pedidos). */
export async function listarPedidos(
  token: string | null,
  signal?: AbortSignal,
): Promise<PedidoResumen[]> {
  const res = await fetch(`${API_URL}/pedidos/`, {
    credentials: "omit",
    headers: orderHeaders(token),
    signal,
  });
  if (!res.ok) {
    throw new Error(`No se pudieron cargar tus pedidos (HTTP ${res.status}).`);
  }
  const body = (await res.json()) as unknown;
  const root = asRecord(body) ?? {};
  const data = root.data;
  const list = Array.isArray(data) ? data : [];
  return list
    .map((item) => {
      const rec = asRecord(item);
      if (!rec) return null;
      const detalles = Array.isArray(rec.detalles)
        ? rec.detalles
            .map((d) => {
              const dr = asRecord(d);
              if (!dr) return null;
              const oferta = asRecord(dr.oferta_detalle);
              const videojuego = asRecord(oferta?.videojuego);
              const cover = [videojuego?.imagen_url, videojuego?.portada].find(
                (value): value is string => typeof value === "string" && value.trim() !== "",
              );
              return {
                id: toNumber(dr.id, 0),
                cantidad: toNumber(dr.cantidad, 0),
                titulo_snapshot: String(dr.titulo_snapshot ?? ""),
                plataforma_snapshot: String(dr.plataforma_snapshot ?? ""),
                precio_unitario:
                  typeof dr.precio_unitario === "string" ? dr.precio_unitario : undefined,
                subtotal: String(dr.subtotal ?? "0"),
                cover,
              };
            })
            .filter((d): d is NonNullable<typeof d> => d !== null)
        : [];
      return {
        id: toNumber(rec.id, 0),
        estado: String(rec.estado ?? ""),
        total: String(rec.total ?? "0"),
        creado_en: String(rec.creado_en ?? ""),
        detalles,
      } as PedidoResumen;
    })
    .filter((p): p is PedidoResumen => p !== null);
}
