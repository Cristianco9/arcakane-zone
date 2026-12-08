import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  WISHLIST_STORAGE_KEY,
  parseWishlist,
  readWishlist,
  writeWishlist,
} from "./storage";

export interface WishlistContextValue {
  /** Ids favoritos, en el orden en que se agregaron. */
  readonly ids: readonly string[];
  readonly count: number;
  readonly has: (id: string) => boolean;
  readonly add: (id: string) => void;
  readonly remove: (id: string) => void;
  readonly toggle: (id: string) => void;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

function normalizeId(id: string): string {
  return id.trim();
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  // Se recupera la lista al iniciar la aplicación; un almacenamiento
  // corrupto o bloqueado simplemente produce una lista vacía.
  const [ids, setIds] = useState<string[]>(() => readWishlist());

  useEffect(() => {
    writeWishlist(ids);
  }, [ids]);

  // Mantiene sincronizadas otras pestañas del mismo navegador.
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== WISHLIST_STORAGE_KEY) return;
      setIds(parseWishlist(event.newValue));
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const add = useCallback((id: string) => {
    const clean = normalizeId(id);
    if (!clean) return;
    setIds((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
  }, []);

  const remove = useCallback((id: string) => {
    const clean = normalizeId(id);
    setIds((prev) => prev.filter((item) => item !== clean));
  }, []);

  const toggle = useCallback((id: string) => {
    const clean = normalizeId(id);
    if (!clean) return;
    setIds((prev) =>
      prev.includes(clean)
        ? prev.filter((item) => item !== clean)
        : [...prev, clean],
    );
  }, []);

  const value = useMemo<WishlistContextValue>(
    () => ({
      ids,
      count: ids.length,
      has: (id: string) => ids.includes(normalizeId(id)),
      add,
      remove,
      toggle,
    }),
    [ids, add, remove, toggle],
  );

  return (
    <WishlistContext.Provider value={value}>
      {children}
    </WishlistContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWishlist(): WishlistContextValue {
  const context = useContext(WishlistContext);
  if (!context) {
    throw new Error("useWishlist debe usarse dentro de <WishlistProvider>.");
  }
  return context;
}
