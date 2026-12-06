export interface CartItem {
  id: string | number;
  offerId: string | number;
  productId: string;
  title: string;
  platform: string;
  price: number;
  quantity: number;
  cover?: string | null;
  /** Disponibilidad reportada por el backend para esta línea. */
  available?: boolean;
  /** Motivo cuando la oferta ya no puede comprarse. */
  unavailableReason?: string | null;
}

export interface Cart {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  /** Ajustes detectados al revalidar precios y disponibilidad. */
  warnings?: string[];
}

export type AddToCartResult =
  | { ok: true; cart: Cart }
  | { ok: false; kind: "unauthorized" }
  | { ok: false; kind: "validation"; errors: string[] }
  | { ok: false; kind: "network"; message: string };

export type CartActionResult = AddToCartResult;

export type ConfirmOrderResult =
  | { ok: true; orderId: number | null }
  | { ok: false; kind: "unauthorized" }
  | { ok: false; kind: "conflict"; message: string }
  | { ok: false; kind: "validation"; errors: string[] }
  | { ok: false; kind: "network"; message: string };
