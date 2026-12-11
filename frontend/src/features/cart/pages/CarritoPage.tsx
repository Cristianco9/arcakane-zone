import { useMutation } from "@tanstack/react-query";
import { routes } from "@/app/routes";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useAuth } from "@/features/auth/AuthContext";
import { updateCartLine } from "../api";
import { useCart } from "../CartContext";
import type { CartItem } from "../types";
import { CartReview } from "./CartReview";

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
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-extrabold text-white">Tu carrito</h1>
      {edit.isError && <p role="alert" className="text-rose-300 [.light_&]:text-rose-800">{edit.error.message}</p>}
      {isLoading && <p role="status" className="text-slate-300">Cargando carrito…</p>}
      {error ? (
        <div className="space-y-3">
          <p role="alert" className="text-rose-300 [.light_&]:text-rose-800">{error}</p>
          <Button variant="secondary" onClick={() => void refresh()} disabled={isLoading}>Reintentar</Button>
        </div>
      ) : cart.items.length ? (
        <>
          <CartReview cart={cart} actions={(item) => {
            const label = item.title || `Oferta #${item.offerId}`;
            return (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" aria-label={`Reducir cantidad de ${label}`}
                  disabled={edit.isPending || isLoading || item.quantity <= 1}
                  onClick={() => edit.mutate({ id: item.id, quantity: item.quantity - 1 })}>−</Button>
                <Button size="sm" variant="secondary" aria-label={`Aumentar cantidad de ${label}`}
                  disabled={edit.isPending || isLoading || Boolean(item.unavailableReason)}
                  onClick={() => edit.mutate({ id: item.id, quantity: item.quantity + 1 })}>+</Button>
                <Button size="sm" variant="ghost" aria-label={`Quitar ${label} del carrito`}
                  disabled={edit.isPending || isLoading}
                  onClick={() => edit.mutate({ id: item.id, quantity: 0 })}>Quitar</Button>
              </div>
            );
          }} />
          {!isLoading && !edit.isPending && <ButtonLink variant="secondary" to={routes.checkout}>Continuar al checkout</ButtonLink>}
        </>
      ) : !isLoading && (
        <div className="space-y-4">
          <p className="text-slate-300">Tu carrito está vacío.</p>
          <ButtonLink variant="secondary" to={routes.products}>Explorar catálogo de juegos</ButtonLink>
        </div>
      )}
    </div>
  );
}
