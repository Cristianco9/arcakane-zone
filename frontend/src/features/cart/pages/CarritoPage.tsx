import { useMutation } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { routes } from "@/app/routes";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useAuth } from "@/features/auth/AuthContext";
import { alFallarPortada, COVER_FALLBACK, coverUrl } from "@/features/catalog/cover";
import { formatMoney } from "@/lib/format";
import { updateCartLine } from "../api";
import { useCart } from "../CartContext";
import type { CartItem } from "../types";
import { CartTotals } from "./CartReview";

function CartGameCard({ item, disabled, changeQuantity }: {
  item: CartItem;
  disabled: boolean;
  changeQuantity: (quantity: number) => void;
}) {
  const title = item.title || `Oferta #${item.offerId}`;
  const cover = coverUrl(item.cover) || COVER_FALLBACK;

  return (
    <li className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 rounded-2xl border border-divider bg-surface p-3 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-5 sm:p-4">
      <img
        key={cover}
        src={cover}
        alt={cover === COVER_FALLBACK ? "" : `Portada de ${title}`}
        loading="lazy"
        decoding="async"
        onError={alFallarPortada}
        className="aspect-2/3 w-full rounded-lg bg-supporting object-cover sm:rounded-xl"
      />
      <div className="flex min-w-0 flex-col items-start gap-3 py-0.5">
        <div className="flex w-full flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1">
            {item.platform && (
              <p className="mb-1 text-xs font-semibold tracking-wide text-primary">{item.platform}</p>
            )}
            <h2 className="wrap-anywhere text-base font-bold text-content sm:text-lg">
              {item.productId ? (
                <Link to={routes.productDetail(item.productId)} className="rounded-sm hover:text-primary hover:underline">
                  {title}
                </Link>
              ) : title}
            </h2>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-base font-extrabold text-content sm:text-lg">{formatMoney(item.price * item.quantity)}</p>
            {item.quantity > 1 && <p className="text-xs text-muted">{formatMoney(item.price)} por unidad</p>}
          </div>
        </div>
        {item.unavailableReason && <p className="text-sm text-danger">{item.unavailableReason}</p>}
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
      </div>
    </li>
  );
}

export function CarritoPage() {
  const { cart, isLoading, error, refresh } = useCart();
  const { token } = useAuth();
  const edit = useMutation({
    mutationFn: ({ id, quantity }: { id: CartItem["id"]; quantity: number }) => {
      if (!token) throw new Error("Inicia sesión para editar el carrito.");
      return updateCartLine(token, id, quantity);
    },
    onSettled: refresh,
    retry: false,
  });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-extrabold text-content sm:text-3xl">Tu carrito</h1>
      {edit.isError && <p role="alert" className="text-danger">{edit.error.message}</p>}
      {isLoading && <p role="status" className="text-secondary-content">Cargando carrito…</p>}
      {error ? (
        <div className="space-y-3">
          <p role="alert" className="text-danger">{error}</p>
          <Button variant="secondary" onClick={() => void refresh()} disabled={isLoading}>Reintentar</Button>
        </div>
      ) : cart.items.length ? (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <ul aria-label="Juegos en el carrito" className="space-y-3">
            {cart.items.map((item) => (
              <CartGameCard key={item.id} item={item} disabled={edit.isPending || isLoading}
                changeQuantity={(quantity) => edit.mutate({ id: item.id, quantity })} />
            ))}
          </ul>
          <section aria-labelledby="cart-totals" className="space-y-4 rounded-2xl border border-divider bg-surface p-5 lg:sticky lg:top-24">
            <h2 id="cart-totals" className="text-lg font-bold text-content">Resumen del pedido</h2>
            <CartTotals subtotal={cart.subtotal} />
            {!isLoading && !edit.isPending && (
              <ButtonLink variant="commerce" to={routes.checkout} className="w-full">Continuar al checkout</ButtonLink>
            )}
          </section>
        </div>
      ) : !isLoading && (
        <div className="space-y-4">
          <p className="text-secondary-content">Tu carrito está vacío.</p>
          <ButtonLink variant="secondary" to={routes.products}>Explorar catálogo de juegos</ButtonLink>
        </div>
      )}
    </div>
  );
}
