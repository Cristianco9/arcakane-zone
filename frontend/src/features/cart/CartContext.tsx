import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "../auth/AuthContext";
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
  const { isAuthenticated, token } = useAuth();
  const [cart, setCart] = useState<Cart>(emptyCart);
  const [isLoading, setIsLoading] = useState(isAuthenticated);
  const [error, setError] = useState<string | null>(null);

  // El backend exige sesi├│n para el carrito. Sin sesi├│n mostramos siempre un
  // carrito vac├¡o y evitamos la petici├│n que responder├¡a 401.
  const visibleCart = isAuthenticated ? cart : emptyCart;
  const visibleLoading = isAuthenticated ? isLoading : false;
  const visibleError = isAuthenticated ? error : null;

  const refresh = useCallback(async () => {
    if (!isAuthenticated) {
      setCart(emptyCart);
      setError(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const next = await fetchCart(token);
      setCart(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el carrito.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, token]);

  useEffect(() => {
    let activo = true;

    if (!isAuthenticated) {
      return () => {
        activo = false;
      };
    }

    fetchCart(token)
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
  }, [isAuthenticated, token]);

  const addItem = useCallback(
    async (item: AddItemInput, quantity?: number) => {
      const offerId =
        typeof item === "object" ? item.ofertaId : item;
      const cantidad =
        typeof item === "object" ? (item.cantidad ?? 1) : (quantity ?? 1);

      const result = await addToCart(offerId, cantidad, token);
      if (result.ok) {
        setCart(result.cart);
        setError(null);
      } else if (result.kind === "network") {
        setError(result.message);
      }
      return result;
    },
    [token],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      cart: visibleCart,
      isLoading: visibleLoading,
      error: visibleError,
      itemCount: visibleCart.itemCount,
      addItem,
      refresh,
    }),
    [visibleCart, visibleLoading, visibleError, addItem, refresh],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

// El hook convive con el provider a prop├│sito: comparten el mismo contexto.
// eslint-disable-next-line react-refresh/only-export-components
export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart debe usarse dentro de <CartProvider>.");
  return ctx;
}
