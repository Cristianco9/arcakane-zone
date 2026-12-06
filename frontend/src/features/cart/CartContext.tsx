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
import {
  addToCart,
  confirmCart,
  fetchCart,
  removeCartItem,
  updateCartItem,
} from "./api";
import type {
  AddToCartResult,
  Cart,
  CartActionResult,
  ConfirmOrderResult,
} from "./types";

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
  updateItem: (
    itemId: string | number,
    quantity: number,
  ) => Promise<CartActionResult>;
  removeItem: (itemId: string | number) => Promise<CartActionResult>;
  confirmOrder: () => Promise<ConfirmOrderResult>;
  refresh: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [cart, setCart] = useState<Cart>(emptyCart);
  const [isLoading, setIsLoading] = useState(isAuthenticated);
  const [error, setError] = useState<string | null>(null);

  // El backend exige sesión para el carrito. Sin sesión mostramos siempre un
  // carrito vacío y evitamos la petición que respondería 401.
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
      const next = await fetchCart();
      setCart(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el carrito.");
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    let activo = true;

    if (!isAuthenticated) {
      return () => {
        activo = false;
      };
    }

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
  }, [isAuthenticated]);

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

  const updateItem = useCallback(
    async (itemId: string | number, quantity: number) => {
      const result = await updateCartItem(itemId, quantity);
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

  const removeItem = useCallback(async (itemId: string | number) => {
    const result = await removeCartItem(itemId);
    if (result.ok) {
      setCart(result.cart);
      setError(null);
    } else if (result.kind === "network") {
      setError(result.message);
    }
    return result;
  }, []);

  const confirmOrder = useCallback(async () => {
    const result = await confirmCart();
    if (result.ok) {
      // El pedido confirmado deja de ser el carrito pendiente.
      setCart(emptyCart);
      setError(null);
    }
    return result;
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      cart: visibleCart,
      isLoading: visibleLoading,
      error: visibleError,
      itemCount: visibleCart.itemCount,
      addItem,
      updateItem,
      removeItem,
      confirmOrder,
      refresh,
    }),
    [
      visibleCart,
      visibleLoading,
      visibleError,
      addItem,
      updateItem,
      removeItem,
      confirmOrder,
      refresh,
    ],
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