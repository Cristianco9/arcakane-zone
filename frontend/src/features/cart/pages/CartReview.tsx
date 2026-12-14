import { formatMoney } from "@/lib/format";
import type { Cart } from "../types";
import { CartGameCard } from "./CartGameCard";

export function CartTotals({ subtotal }: { subtotal: number }) {
  return (
    <dl className="space-y-2 border-t border-divider pt-4">
      <div className="flex justify-between gap-3 text-sm text-secondary-content">
        <dt>Subtotal</dt><dd>{formatMoney(subtotal)}</dd>
      </div>
      <div className="flex justify-between gap-3 text-lg font-extrabold text-content">
        <dt>Total</dt><dd>{formatMoney(subtotal)}</dd>
      </div>
    </dl>
  );
}

export function CartReview({ cart }: { cart: Cart }) {
  return (
    <section aria-labelledby="order-summary" className="min-w-0 space-y-4 rounded-2xl border border-divider bg-supporting p-4 sm:p-5">
      <h2 id="order-summary" className="text-lg font-bold text-content">Resumen del pedido</h2>
      <ul className="space-y-3" aria-label="Productos del pedido">
        {cart.items.map((item) => <CartGameCard key={item.id} item={item} />)}
      </ul>
      <CartTotals subtotal={cart.subtotal} />
    </section>
  );
}
