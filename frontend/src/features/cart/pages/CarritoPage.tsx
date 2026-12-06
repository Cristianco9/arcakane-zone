import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { routes } from "../../../app/routes";
import { formatPrice } from "../../../lib/format";
import { useAuth } from "../../auth/AuthContext";
import { useCart } from "../index";

export function CarritoPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const { cart, isLoading, error, updateItem, removeItem, confirmOrder } =
    useCart();
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyItem, setBusyItem] = useState<string | number | null>(null);
  const [confirming, setConfirming] = useState(false);
  // Evita una segunda confirmación aunque el doble clic ocurra antes del render.
  const confirmingRef = useRef(false);

  if (!isAuthenticated) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-extrabold text-white">Tu carrito</h1>
        <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-ink-900/40 px-6 py-10 text-center">
          <p className="text-slate-400">
            Inicia sesión para ver tu carrito y confirmar compras.
          </p>
          <Link
            to={routes.login}
            state={{ from: routes.cart }}
            className="mt-4 inline-block rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
          >
            Iniciar sesión
          </Link>
        </div>
      </div>
    );
  }

  function mensajeDeError(resultado: {
    kind: "unauthorized" | "validation" | "network";
    errors?: string[];
    message?: string;
  }): string {
    if (resultado.kind === "unauthorized") {
      return "Tu sesión expiró. Inicia sesión de nuevo.";
    }
    if (resultado.kind === "network") {
      return resultado.message ?? "No pudimos conectar con el servidor.";
    }
    return resultado.errors?.join(", ") || "No se pudo completar la operación.";
  }

  async function cambiarCantidad(itemId: string | number, cantidad: number) {
    setBusyItem(itemId);
    setActionError(null);
    const resultado = await updateItem(itemId, cantidad);
    setBusyItem(null);
    if (!resultado.ok) setActionError(mensajeDeError(resultado));
  }

  async function quitar(itemId: string | number) {
    setBusyItem(itemId);
    setActionError(null);
    const resultado = await removeItem(itemId);
    setBusyItem(null);
    if (!resultado.ok) setActionError(mensajeDeError(resultado));
  }

  async function confirmarCompra() {
    if (confirmingRef.current) return;
    confirmingRef.current = true;
    setConfirming(true);
    setActionError(null);

    const resultado = await confirmOrder();

    if (resultado.ok) {
      if (resultado.orderId !== null) {
        navigate(routes.orderDetail(String(resultado.orderId)), {
          state: { confirmado: true },
        });
      } else {
        navigate(routes.orders);
      }
      return;
    }

    confirmingRef.current = false;
    setConfirming(false);
    if (resultado.kind === "conflict") setActionError(resultado.message);
    else if (resultado.kind === "unauthorized") {
      setActionError("Tu sesión expiró. Inicia sesión de nuevo.");
    } else if (resultado.kind === "network") setActionError(resultado.message);
    else setActionError(resultado.errors.join(", "));
  }

  const hayNoDisponible = cart.items.some((item) => item.available === false);

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-white">Tu carrito</h1>
        <Link
          to={routes.orders}
          className="text-sm font-semibold text-brand-300 transition hover:text-brand-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
        >
          Ver mis pedidos →
        </Link>
      </div>

      {actionError || error ? (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200"
        >
          {actionError ?? error}
        </p>
      ) : null}

      {cart.warnings && cart.warnings.length > 0 ? (
        <ul
          role="status"
          className="mt-4 space-y-1 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200"
        >
          {cart.warnings.map((aviso) => (
            <li key={aviso}>{aviso}</li>
          ))}
        </ul>
      ) : null}

      {isLoading ? (
        <p className="mt-6 text-sm text-slate-400">Cargando carrito…</p>
      ) : cart.items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-ink-900/40 px-6 py-10 text-center">
          <p className="text-slate-400">Tu carrito está vacío.</p>
          <Link
            to={routes.products}
            className="mt-4 inline-block rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
          >
            Explorar catálogo de juegos
          </Link>
        </div>
      ) : (
        <>
          <ul className="mt-6 space-y-3">
            {cart.items.map((item) => {
              const busy = busyItem !== null && String(busyItem) === String(item.id);
              const noDisponible = item.available === false;
              return (
                <li
                  key={item.id}
                  className="rounded-2xl border border-white/10 bg-ink-900/60 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex min-w-0 items-start gap-3">
                      {item.cover ? (
                        <img
                          src={item.cover}
                          alt=""
                          className="h-16 w-12 rounded-lg object-cover"
                        />
                      ) : null}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {item.title || `Oferta #${item.offerId}`}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.platform || "—"} · {formatPrice(item.price)} c/u
                        </p>
                        {noDisponible ? (
                          <p className="mt-1 text-xs font-medium text-rose-300">
                            {item.unavailableReason || "No disponible"}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div
                        role="group"
                        aria-label={`Cantidad de ${item.title}`}
                        className="flex items-center gap-1"
                      >
                        <button
                          type="button"
                          aria-label={`Quitar una unidad de ${item.title}`}
                          disabled={busy || item.quantity <= 1}
                          onClick={() =>
                            void cambiarCantidad(item.id, item.quantity - 1)
                          }
                          className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
                        >
                          −
                        </button>
                        <span
                          aria-live="polite"
                          className="min-w-8 text-center text-sm font-semibold text-white"
                        >
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          aria-label={`Agregar una unidad de ${item.title}`}
                          disabled={busy || noDisponible}
                          onClick={() =>
                            void cambiarCantidad(item.id, item.quantity + 1)
                          }
                          className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
                        >
                          +
                        </button>
                      </div>

                      <span className="min-w-20 text-right text-sm font-bold text-white">
                        {formatPrice(item.price * item.quantity)}
                      </span>

                      <button
                        type="button"
                        aria-label={`Eliminar ${item.title} del carrito`}
                        disabled={busy}
                        onClick={() => void quitar(item.id)}
                        className="text-xs font-semibold text-rose-300 transition hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300 motion-reduce:transition-none"
                      >
                        Quitar
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="mt-6 rounded-2xl border border-white/10 bg-ink-900/70 p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              <span>Artículos</span>
              <span>{cart.itemCount}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-lg font-extrabold text-white">
              <span>Total</span>
              <span>{formatPrice(cart.subtotal)}</span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Sin pasarela de pago: no se solicitará información de tarjeta.
            </p>
            <button
              type="button"
              onClick={() => void confirmarCompra()}
              disabled={confirming || hayNoDisponible}
              className="mt-4 w-full rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-400 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
            >
              {confirming ? "Confirmando…" : "Confirmar compra"}
            </button>
            {hayNoDisponible ? (
              <p className="mt-2 text-xs text-rose-300">
                Retira los productos no disponibles para confirmar.
              </p>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
