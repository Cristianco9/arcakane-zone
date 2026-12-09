import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Button } from "../../../components/ui/Button";
import { useAuth } from "../../auth/AuthContext";
import { confirmCart } from "../api";
import { routes } from "../../../app/routes";
import { formatPrice } from "../../../lib/format";
import { useCart } from "../index";

export function CarritoPage() {
  const { cart, isLoading, error, refresh } = useCart();
  const { token } = useAuth();
  const compra = useMutation({
    mutationFn: () => {
      if (!token) throw new Error("Inicia sesi├│n para confirmar la compra.");
      return confirmCart(token);
    },
    onSettled: refresh,
    retry: false,
  });

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-extrabold text-white">Tu carrito</h1>
      {compra.isSuccess && <p role="status" className="mt-4">
        Pedido #{compra.data.id} confirmado por {formatPrice(Number(compra.data.total))}.
      </p>}
      {compra.isError && <p role="alert" className="mt-4 text-rose-300">{compra.error.message}</p>}

      {isLoading ? (
        <p className="mt-6 text-sm text-slate-400">Cargando carritoÔÇª</p>
      ) : error ? (
        <p role="alert" className="mt-6 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
          {error}
        </p>
      ) : cart.items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-ink-900/40 px-6 py-10 text-center">
          <p className="text-slate-400">Tu carrito est├í vac├¡o.</p>
          <Link
            to={routes.products}
            className="mt-4 inline-block rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300"
          >
            Explorar cat├ílogo de juegos
          </Link>
        </div>
      ) : (
        <>
          <ul className="mt-6 space-y-2">
            {cart.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-ink-900/60 px-4 py-3"
              >
                <div>
                  <p className="text-sm font-semibold text-white">
                    {item.title || `Oferta #${item.offerId}`}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.platform || "ÔÇö"} ┬À x{item.quantity}
                  </p>
                </div>
                <span className="text-sm font-bold text-white">
                  {formatPrice(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-right text-lg font-extrabold text-white">
            Total: {formatPrice(cart.subtotal)}
          </p>
          <div className="mt-4 flex justify-end">
            <Button disabled={compra.isPending || !token} onClick={() => compra.mutate()}>
              {compra.isPending ? "ConfirmandoÔÇª" : "Confirmar pedido"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
