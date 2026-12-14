export interface CartItem {
  id: string | number;
  offerId: string | number;
  productId: string;
  title: string;
  platform: string;
  price: number;
  quantity: number;
  cover?: string | null;
  unavailableReason?: string;
}

export interface Cart {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
}

export type AddToCartResult =
  | { ok: true; cart: Cart }
  | { ok: false; kind: "unauthorized" }
  | { ok: false; kind: "validation"; errors: string[] }
  | { ok: false; kind: "network"; message: string };
