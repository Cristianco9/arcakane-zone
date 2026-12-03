import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { addToCart, fetchCart } from "./api";
import type { AddToCartResult, Cart } from "./types";

const emptyCart: Cart = { items: [], itemCount: 0, subtotal: 0 };

type AddItemInput =
  | string
  | number
  | { ofertaId: string | number; cantidad?: number };

interface CartContextValue {
  cart: Cart;
  isLoading: boolean;
  error: string | null;
  itemCount: number;
  addItem: (item: AddItemInput, quantity?: number) => Promise<AddToCartResult>;
  refresh: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart>(emptyCart);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const next = await fetchCart();
      setCart(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el carrito.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let activo = true;

    fetchCart()
      .then((next) => {
        if (!activo) return;
        setCart(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!activo) return;
        setError(
          err instanceof Error ? err.message : "No se pudo cargar el carrito.",
        );
      })
      .finally(() => {
        if (activo) setIsLoading(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  const addItem = useCallback(
    async (item: AddItemInput, quantity?: number) => {
      const offerId =
        typeof item === "object" ? item.ofertaId : item;
      const cantidad =
        typeof item === "object" ? (item.cantidad ?? 1) : (quantity ?? 1);

      const result = await addToCart(offerId, cantidad);
      if (result.ok) {
        setCart(result.cart);
        setError(null);
      } else if (result.kind === "network") {
        setError(result.message);
      }
      return result;
    },
    [],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      isLoading,
      error,
      itemCount: cart.itemCount,
      addItem,
      refresh,
    }),
    [cart, isLoading, error, addItem, refresh],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// El hook convive con el provider a propósito: comparten el mismo contexto.
// eslint-disable-next-line react-refresh/only-export-components
export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart debe usarse dentro de <CartProvider>.");
  return ctx;
}