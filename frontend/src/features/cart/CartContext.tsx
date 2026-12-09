import { ApiError } from "@/lib/http";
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
  fetchCart,
  recalcularCarrito,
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
  CartItem,
} from "./types";

const emptyCart: Cart = recalcularCarrito([]);

type AddItemInput =
  | string
  | number
  | { ofertaId: string | number; cantidad?: number };

interface CartContextValue {
  cart: Cart;
  isLoading: boolean;
  isMutating: boolean;
  error: string | null;
  itemCount: number;
  addItem: (item: AddItemInput, quantity?: number) => Promise<AddToCartResult>;
  updateItem: (
  updateQuantity: (
    itemId: string | number,
    quantity: number,
  ) => Promise<CartActionResult>;
  removeItem: (itemId: string | number) => Promise<CartActionResult>;
  confirmOrder: () => Promise<ConfirmOrderResult>;
  refresh: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

function mensajeDeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "No se pudo actualizar el carrito.";
}

function tipoDeError(error: unknown): "unauthorized" | "validation" | "network" {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) return "unauthorized";
    if (error.status === 0) return "network";
  }
  return "validation";
}

function conCantidad(
  cart: Cart,
  itemId: string | number,
  quantity: number,
): Cart {
  const items: CartItem[] =
    quantity <= 0
      ? cart.items.filter((item) => String(item.id) !== String(itemId))
      : cart.items.map((item) =>
          String(item.id) === String(itemId)
            ? { ...item, quantity }
            : item,
        );
  return recalcularCarrito(items, cart.warnings);
}

function sinItem(cart: Cart, itemId: string | number): Cart {
  return recalcularCarrito(
    cart.items.filter((item) => String(item.id) !== String(itemId)),
    cart.warnings,
  );
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, token } = useAuth();
  const { token } = useAuth();
  const [cart, setCart] = useState<Cart>(emptyCart);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(token));
  const [isMutating, setIsMutating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tokenActual, setTokenActual] = useState<string | null>(token);

  // Al iniciar o cerrar sesión descartamos el carrito anterior durante el
  // render (patrón recomendado por React) para no encadenar renders desde
  // un efecto.
  if (tokenActual !== token) {
    setTokenActual(token);
    setCart(emptyCart);
    setError(null);
    setIsLoading(Boolean(token));
  }

  const refresh = useCallback(async () => {
    if (!token) {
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
      setError(mensajeDeError(err));
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, token]);
  }, [token]);

  useEffect(() => {
    if (!token) return;

    let activo = true;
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
  }, [token]);

  const addItem = useCallback(
    async (item: AddItemInput, quantity?: number) => {
      const offerId = typeof item === "object" ? item.ofertaId : item;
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

  const updateQuantity = useCallback(
    async (
      itemId: string | number,
      quantity: number,
    ): Promise<CartActionResult> => {
      const anterior = cart;
      setIsMutating(true);
      setCart(conCantidad(anterior, itemId, quantity));

      try {
        const next = await updateCartItem(itemId, quantity, token);
        setCart(next);
        return { ok: true };
      } catch (err) {
        setCart(anterior);
        return {
          ok: false,
          kind: tipoDeError(err),
          message: mensajeDeError(err),
        };
      } finally {
        setIsMutating(false);
      }
    },
    [cart, token],
  );

  const removeItem = useCallback(
    async (itemId: string | number): Promise<CartActionResult> => {
      const anterior = cart;
      setIsMutating(true);
      setCart(sinItem(anterior, itemId));

      try {
        const next = await removeCartItem(itemId, token);
        setCart(next);
        return { ok: true };
      } catch (err) {
        setCart(anterior);
        return {
          ok: false,
          kind: tipoDeError(err),
          message: mensajeDeError(err),
        };
      } finally {
        setIsMutating(false);
      }
    },
    [cart, token],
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
    [token],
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
      cart,
      isLoading,
      isMutating,
      error,
      itemCount: cart.itemCount,
      addItem,
      updateQuantity,
      removeItem,
      refresh,
    }),
    [
      cart,
      isLoading,
      isMutating,
      error,
      addItem,
      updateQuantity,
      removeItem,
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
