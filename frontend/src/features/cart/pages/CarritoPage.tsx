import { useMutation } from "@tanstack/react-query";
import { routes } from "@/app/routes";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useAuth } from "@/features/auth/AuthContext";
import { updateCartLine } from "../api";
import { useCart } from "../CartContext";
import type { CartItem } from "../types";
import { CartGameCard } from "./CartGameCard";
import { CartTotals } from "./CartReview";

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
