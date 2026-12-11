import type { ReactNode } from "react";
import { formatMoney } from "@/lib/format";
import type { Cart, CartItem } from "../types";

const cartPanel = "rounded-xl border border-white/10 bg-ink-900/60 p-5";

export function CartReview({ cart, actions }: {
  cart: Cart;
  actions?: (item: CartItem) => ReactNode;
}) {
  return (
    <section aria-labelledby="order-summary" className={`${cartPanel} min-w-0 space-y-4`}>
      <h2 id="order-summary" className="text-lg font-bold text-white">Resumen del pedido</h2>
      <ul className="divide-y divide-white/10" aria-label="Productos del pedido">
        {cart.items.map((item) => (
          <li key={item.id} className="space-y-2 py-3">
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
              <div className="min-w-0 wrap-anywhere">
                <p className="font-semibold text-white">{item.title || `Oferta #${item.offerId}`}</p>
                <p className="text-sm text-slate-300">
                  {item.platform && `${item.platform} · `}{item.quantity} × {formatMoney(item.price)}
                </p>
              </div>
              <span className="font-semibold text-white">{formatMoney(item.price * item.quantity)}</span>
            </div>
            {item.unavailableReason && <p className="text-sm text-rose-300 [.light_&]:text-rose-800">{item.unavailableReason}</p>}
            {actions?.(item)}
          </li>
        ))}
      </ul>
      <dl className="space-y-2 border-t border-white/10 pt-4">
        <div className="flex justify-between gap-3 text-sm text-slate-300">
          <dt>Subtotal</dt><dd>{formatMoney(cart.subtotal)}</dd>
        </div>
        <div className="flex justify-between gap-3 text-lg font-extrabold text-white">
          <dt>Total</dt><dd>{formatMoney(cart.subtotal)}</dd>
        </div>
      </dl>
    </section>
  );
}
