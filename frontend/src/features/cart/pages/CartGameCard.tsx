import { routes } from "@/app/routes";
import { Button } from "@/components/ui/Button";
import { GameLineCard } from "@/features/catalog/components/GameLineCard";
import type { CartItem } from "../types";

export function CartGameCard({ item, disabled = false, changeQuantity }: {
  item: CartItem;
  disabled?: boolean;
  changeQuantity?: (quantity: number) => void;
}) {
  const title = item.title || `Oferta #${item.offerId}`;

  return (
    <GameLineCard
      item={{
        title,
        platform: item.platform,
        cover: item.cover,
        quantity: item.quantity,
        unitPrice: item.price,
        subtotal: item.price * item.quantity,
      }}
      titleUrl={changeQuantity && item.productId ? routes.productDetail(item.productId) : undefined}
      unavailableReason={item.unavailableReason}
      actions={changeQuantity && (
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2">
          <div role="group" aria-label={`Cantidad de ${title}`} className="inline-flex items-center gap-1 rounded-xl border border-divider bg-supporting p-0.5">
            <Button size="sm" variant="ghost" className="size-9 p-0" aria-label={`Reducir cantidad de ${title}`}
              disabled={disabled || item.quantity <= 1} onClick={() => changeQuantity(item.quantity - 1)}>−</Button>
            <span className="min-w-6 text-center text-sm font-semibold text-content tabular-nums">{item.quantity}</span>
            <Button size="sm" variant="ghost" className="size-9 p-0" aria-label={`Aumentar cantidad de ${title}`}
              disabled={disabled || Boolean(item.unavailableReason)} onClick={() => changeQuantity(item.quantity + 1)}>+</Button>
          </div>
          <Button size="sm" variant="ghost" aria-label={`Quitar ${title} del carrito`}
            disabled={disabled} onClick={() => changeQuantity(0)}>Quitar</Button>
        </div>
      )}
    />
  );
}
