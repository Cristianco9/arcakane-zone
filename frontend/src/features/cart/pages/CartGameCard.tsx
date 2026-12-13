import { Link } from "react-router-dom";
import { routes } from "@/app/routes";
import { Button } from "@/components/ui/Button";
import { alFallarPortada, COVER_FALLBACK, coverUrl } from "@/features/catalog/cover";
import { formatMoney } from "@/lib/format";
import type { CartItem } from "../types";

export function CartGameCard({ item, disabled = false, changeQuantity }: {
  item: CartItem;
  disabled?: boolean;
  changeQuantity?: (quantity: number) => void;
}) {
  const title = item.title || `Oferta #${item.offerId}`;
  const cover = coverUrl(item.cover) || COVER_FALLBACK;
  const Title = changeQuantity ? "h2" : "h3";
  const layout = changeQuantity
    ? "grid-cols-[4.5rem_minmax(0,1fr)] sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-5 sm:p-4"
    : "grid-cols-[3.5rem_minmax(0,1fr)] sm:grid-cols-[4.5rem_minmax(0,1fr)]";

  return (
    <li className={`grid items-start gap-3 rounded-2xl border border-divider bg-surface p-3 ${layout}`}>
      <img
        key={cover}
        src={cover}
        alt={cover === COVER_FALLBACK ? "" : `Portada de ${title}`}
        loading="lazy"
        decoding="async"
        onError={alFallarPortada}
        className="aspect-2/3 w-full rounded-lg bg-supporting object-cover sm:rounded-xl"
      />
      <div className="flex min-w-0 flex-col items-start gap-3 self-stretch py-0.5">
        <div className="flex w-full flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 grow basis-24">
            {item.platform && (
              <p className="mb-1 text-xs font-semibold tracking-wide text-primary">{item.platform}</p>
            )}
            <Title className="wrap-anywhere text-base font-bold text-content sm:text-lg">
              {changeQuantity && item.productId ? (
                <Link to={routes.productDetail(item.productId)} className="rounded-sm hover:text-primary hover:underline">
                  {title}
                </Link>
              ) : title}
            </Title>
            {!changeQuantity && (
              <p className="mt-1 text-xs text-secondary-content">{item.quantity} × {formatMoney(item.price)}</p>
            )}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-base font-extrabold text-content sm:text-lg">{formatMoney(item.price * item.quantity)}</p>
            {changeQuantity && item.quantity > 1 && <p className="text-xs text-muted">{formatMoney(item.price)} por unidad</p>}
          </div>
        </div>
        {item.unavailableReason && <p className="text-sm text-danger">{item.unavailableReason}</p>}
        {changeQuantity && <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-2">
          <div role="group" aria-label={`Cantidad de ${title}`} className="inline-flex items-center gap-1 rounded-xl border border-divider bg-supporting p-0.5">
            <Button size="sm" variant="ghost" className="size-9 p-0" aria-label={`Reducir cantidad de ${title}`}
              disabled={disabled || item.quantity <= 1} onClick={() => changeQuantity(item.quantity - 1)}>−</Button>
            <span className="min-w-6 text-center text-sm font-semibold text-content tabular-nums">{item.quantity}</span>
            <Button size="sm" variant="ghost" className="size-9 p-0" aria-label={`Aumentar cantidad de ${title}`}
              disabled={disabled || Boolean(item.unavailableReason)} onClick={() => changeQuantity(item.quantity + 1)}>+</Button>
          </div>
          <Button size="sm" variant="ghost" aria-label={`Quitar ${title} del carrito`}
            disabled={disabled} onClick={() => changeQuantity(0)}>Quitar</Button>
        </div>}
      </div>
    </li>
  );
}
