export interface CartItem {
  id: string | number;
  offerId: string | number;
  productId: string;
  title: string;
  platform: string;
  sku?: string;
  price: number;
  quantity: number;
  cover?: string | null;
  /** Disponibilidad reportada por el backend para esta línea. */
  available?: boolean;
  /** Motivo cuando la oferta ya no puede comprarse. */
  unavailableReason?: string | null;
  stock?: number;
  available?: boolean;
  unavailableReason?: string | null;
}

export interface CartWarning {
  code: string;
  detailId?: string | number;
  title?: string;
  platform?: string;
  quantity?: number;
  message: string;
  stock?: number;
  previousPrice?: string;
  newPrice?: string;
  reason?: string;
}

export interface Cart {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  /** Ajustes detectados al revalidar precios y disponibilidad. */
  warnings?: string[];
  total: number;
  warnings: CartWarning[];
}

export type AddToCartResult =
  | { ok: true; cart: Cart }
  | { ok: false; kind: "unauthorized" }
  | { ok: false; kind: "validation"; errors: string[] }
  | { ok: false; kind: "network"; message: string };

export type CartActionResult =
  | { ok: true }
  | {
      ok: false;
      kind: "unauthorized" | "validation" | "network";
      message: string;
    };
