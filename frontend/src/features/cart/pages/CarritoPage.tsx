import { useCallback, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { routes } from "../../../app/routes";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { alFallarPortada, coverUrl } from "../../catalog/cover";
import { formatMoney } from "../../../lib/format";
import { useCart } from "../index";
import type { Cart, CartItem } from "../types";

interface CartLineProps {
  item: CartItem;
  disabled: boolean;
  onIncrease: (item: CartItem) => void;
  onDecrease: (item: CartItem) => void;
  onRemove: (item: CartItem) => void;
}

function CartLine({
  item,
  disabled,
  onIncrease,
  onDecrease,
  onRemove,
}: CartLineProps) {
  const titulo = item.title || "Producto sin título";
  const stockMaximo =
    typeof item.stock === "number" ? item.quantity >= item.stock : false;
  const noDisponible = item.available === false;
  const portada = coverUrl(item.cover);

  return (
    <li className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-5 sm:p-5">
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <div className="h-20 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-ink-800">
          {portada ? (
            <img
              src={portada}
              alt={`Portada de ${titulo}`}
              loading="lazy"
              onError={alFallarPortada}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="h-full w-full bg-gradient-to-br from-brand-500/40 via-ink-800 to-aqua-500/30"
            />
          )}
        </div>

        <div className="min-w-0">
          {item.productId ? (
            <Link
              to={routes.productDetail(item.productId)}
              className="line-clamp-2 text-sm font-bold text-white underline-offset-2 transition hover:text-brand-200 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-300 motion-reduce:transition-none"
            >
              {titulo}
            </Link>
          ) : (
            <p className="line-clamp-2 text-sm font-bold text-white">{titulo}</p>
          )}

          <p className="mt-1 text-xs text-slate-400">
            {item.platform || "Plataforma no disponible"}
            {item.sku ? ` · SKU: ${item.sku}` : ""}
          </p>

          {noDisponible ? (
            <p className="mt-2 inline-flex rounded-full border border-rose-400/40 bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-200">
              No disponible
              {item.unavailableReason ? `: ${item.unavailableReason}` : ""}
            </p>
          ) : null}

          {typeof item.stock === "number" ? (
            <p className="mt-2 text-xs text-slate-500">
              {item.stock > 0
                ? `${item.stock} ${item.stock === 1 ? "unidad disponible" : "unidades disponibles"}`
                : "Sin stock"}
              {stockMaximo ? " · Máximo en el carrito" : ""}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-nowrap sm:gap-5">
        <div
          role="group"
          aria-label={`Cantidad de ${titulo}`}
          className="inline-flex items-center rounded-xl border border-white/15 bg-white/5"
        >
          <button
            type="button"
            onClick={() => onDecrease(item)}
            disabled={disabled || item.quantity <= 1}
            aria-label={`Quitar una unidad de ${titulo}`}
            className="grid h-9 w-9 place-items-center rounded-l-xl text-base font-bold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
          >
            −
          </button>
          <span
            aria-live="polite"
            className="min-w-9 text-center text-sm font-semibold text-white"
          >
            {item.quantity}
          </span>
          <button
            type="button"
            onClick={() => onIncrease(item)}
            disabled={disabled || noDisponible || stockMaximo}
            aria-label={`Añadir una unidad de ${titulo}`}
            className="grid h-9 w-9 place-items-center rounded-r-xl text-base font-bold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
          >
            +
          </button>
        </div>

        <div className="text-right">
          <p className="text-sm font-extrabold text-white">
            {formatMoney(item.price * item.quantity)}
          </p>
          <p className="text-xs text-slate-500">{formatMoney(item.price)} c/u</p>
        </div>

        <button
          type="button"
          onClick={() => onRemove(item)}
          disabled={disabled}
          aria-label={`Quitar ${titulo} del carrito`}
          className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/10 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 motion-reduce:transition-none"
        >
          Quitar
        </button>
      </div>
    </li>
  );
}

interface OrderSummaryProps {
  cart: Cart;
  disabled: boolean;
  onCheckout: () => void;
}

function OrderSummary({ cart, disabled, onCheckout }: OrderSummaryProps) {
  const impuestos = Math.max(cart.total - cart.subtotal, 0);

  return (
    <aside
      aria-labelledby="cart-summary-title"
      className="rounded-2xl border border-white/10 bg-ink-950/60 p-5 shadow-lg shadow-black/20 lg:sticky lg:top-24"
    >
      <h2 id="cart-summary-title" className="text-base font-bold text-white">
        Resumen del pedido
      </h2>

      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-slate-400">Subtotal</dt>
          <dd className="font-medium text-slate-100">
            {formatMoney(cart.subtotal)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-slate-400">Impuestos</dt>
          <dd className="font-medium text-slate-100">{formatMoney(impuestos)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-white/10 pt-3 text-base">
          <dt className="font-bold text-white">Total</dt>
          <dd className="font-extrabold text-brand-200">
            {formatMoney(cart.total)}
          </dd>
        </div>
      </dl>

      <Button
        type="button"
        variant="commerce"
        size="lg"
        onClick={onCheckout}
        disabled={disabled}
        className="mt-5 w-full"
      >
        Crear pedido y pagar
      </Button>
      <p className="mt-3 text-center text-xs text-slate-500">
        Serás redirigido al checkout para completar el pago.
      </p>
    </aside>
  );
}

export function CarritoPage() {
  const navigate = useNavigate();
  const {
    cart,
    isLoading,
    isMutating,
    error,
    refresh,
    updateQuantity,
    removeItem,
  } = useCart();
  const [actionError, setActionError] = useState<string | null>(null);

  const handleIncrease = useCallback(
    async (item: CartItem) => {
      const siguiente = item.quantity + 1;
      if (typeof item.stock === "number" && siguiente > item.stock) {
        setActionError(
          `Stock insuficiente. Máximo disponible: ${item.stock}.`,
        );
        return;
      }

      setActionError(null);
      const result = await updateQuantity(item.id, siguiente);
      if (!result.ok) setActionError(result.message);
    },
    [updateQuantity],
  );

  const handleDecrease = useCallback(
    async (item: CartItem) => {
      if (item.quantity <= 1) return;
      setActionError(null);
      const result = await updateQuantity(item.id, item.quantity - 1);
      if (!result.ok) setActionError(result.message);
    },
    [updateQuantity],
  );

  const handleRemove = useCallback(
    async (item: CartItem) => {
      setActionError(null);
      const result = await removeItem(item.id);
      if (!result.ok) setActionError(result.message);
    },
    [removeItem],
  );

  const vacio = cart.items.length === 0;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.24em] text-brand-300">
            Carrito
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Mi carrito{" "}
            {!isLoading && !error && cart.itemCount > 0 ? (
              <span className="ml-2 text-2xl font-bold text-slate-400 sm:text-3xl">
                ({cart.itemCount})
              </span>
            ) : null}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
            Revisa tus juegos, ajusta las cantidades y confirma tu pedido antes
            de pagar.
          </p>
        </div>
        <Link
          to={routes.products}
          className="inline-flex w-fit items-center rounded-xl border border-white/15 px-3 py-2 text-sm font-medium text-slate-200 transition hover:border-brand-300/60 hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
        >
          Seguir comprando
        </Link>
      </header>

      {isLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-8 flex items-center gap-3 rounded-2xl border border-white/10 bg-ink-950/60 px-5 py-6 text-sm text-slate-300"
        >
          <span
            aria-hidden="true"
            className="h-5 w-5 animate-spin rounded-full border-2 border-brand-300 border-t-transparent"
          />
          Cargando tu carrito…
        </div>
      ) : error ? (
        <div
          role="alert"
          className="mt-8 space-y-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-5 py-4 text-sm text-rose-200"
        >
          <p>{error}</p>
          <Button type="button" variant="secondary" size="sm" onClick={refresh}>
            Reintentar
          </Button>
        </div>
      ) : (
        <>
          {cart.warnings.length > 0 ? (
            <section
              role="status"
              aria-live="polite"
              aria-labelledby="cart-warnings-title"
              className="mt-8 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-5 py-4 text-sm text-amber-100"
            >
              <h2
                id="cart-warnings-title"
                className="font-semibold text-amber-100"
              >
                Revisa tu carrito antes de pagar
              </h2>
              <ul className="mt-2 list-inside list-disc space-y-1">
                {cart.warnings.map((warning, indice) => (
                  <li key={`${warning.code}-${String(warning.detailId ?? indice)}`}>
                    {warning.message}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {actionError ? (
            <div
              role="alert"
              className="mt-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-5 py-4 text-sm text-rose-200"
            >
              {actionError}
            </div>
          ) : null}

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
            {vacio ? (
              <EmptyState
                title="Tu carrito está vacío"
                description="Agrega juegos desde el catálogo para verlos aquí y continuar con tu compra."
                action={
                  <ButtonLink to={routes.products} size="sm">
                    Explorar catálogo de juegos
                  </ButtonLink>
                }
              />
            ) : (
              <section
                aria-labelledby="cart-items-title"
                className="overflow-hidden rounded-2xl border border-white/10 bg-ink-950/60 shadow-lg shadow-black/20"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-4 sm:px-5">
                  <h2
                    id="cart-items-title"
                    className="text-base font-bold text-white"
                  >
                    Productos{" "}
                    <span className="font-medium text-slate-400">
                      ({cart.itemCount})
                    </span>
                  </h2>
                  <span className="text-xs text-slate-500">
                    Importes en pesos colombianos
                  </span>
                </div>
                <ul className="divide-y divide-white/10">
                  {cart.items.map((item) => (
                    <CartLine
                      key={item.id}
                      item={item}
                      disabled={isMutating}
                      onIncrease={handleIncrease}
                      onDecrease={handleDecrease}
                      onRemove={handleRemove}
                    />
                  ))}
                </ul>
              </section>
            )}

            <OrderSummary
              cart={cart}
              disabled={vacio || isMutating}
              onCheckout={() => navigate(routes.checkout)}
            />
          </div>
        </>
      )}
    </div>
  );
}
