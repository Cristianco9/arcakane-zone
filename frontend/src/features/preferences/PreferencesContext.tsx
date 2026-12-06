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
  aplicarConsentimiento,
  readConsent,
  writeConsent,
  type MetricConsent,
} from "./consent";
import {
  agregarBusqueda,
  agregarVisita,
  contextoVacio,
  readContext,
  writeContext,
  type NavigationContext,
  type SavedCatalogFilters,
} from "./storage";

export interface PreferencesContextValue {
  context: NavigationContext;
  consent: MetricConsent | null;
  registrarRuta: (ruta: string) => void;
  registrarBusqueda: (termino: string) => void;
  guardarFiltros: (filtros: SavedCatalogFilters) => void;
  registrarVisita: (productId: string | number) => void;
  limpiarContexto: () => void;
  decidirConsentimiento: (decision: MetricConsent) => void;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

const FILTROS_VACIOS: SavedCatalogFilters = {
  q: "",
  categoria: "todas",
  genero: "todas",
  plataforma: "todas",
  ordering: "-creado_en",
};

function mismosFiltros(
  a: SavedCatalogFilters | null,
  b: SavedCatalogFilters,
): boolean {
  const actual = a ?? FILTROS_VACIOS;
  return (
    actual.q === b.q &&
    actual.categoria === b.categoria &&
    actual.genero === b.genero &&
    actual.plataforma === b.plataforma &&
    actual.ordering === b.ordering
  );
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [context, setContext] = useState<NavigationContext>(() => readContext());
  const [consent, setConsent] = useState<MetricConsent | null>(() =>
    readConsent(),
  );

  // Un almacenamiento corrupto o bloqueado se normaliza sin romper la app.
  useEffect(() => {
    writeContext(context);
  }, [context]);

  useEffect(() => {
    aplicarConsentimiento(consent);
  }, [consent]);

  const registrarRuta = useCallback((ruta: string) => {
    setContext((prev) =>
      prev.ultimaRuta === ruta ? prev : { ...prev, ultimaRuta: ruta },
    );
  }, []);

  const registrarBusqueda = useCallback((termino: string) => {
    setContext((prev) => ({
      ...prev,
      busquedas: agregarBusqueda(prev.busquedas, termino),
    }));
  }, []);

  const guardarFiltros = useCallback((filtros: SavedCatalogFilters) => {
    setContext((prev) =>
      mismosFiltros(prev.filtros, filtros)
        ? prev
        : { ...prev, filtros: { ...filtros } },
    );
  }, []);

  const registrarVisita = useCallback((productId: string | number) => {
    setContext((prev) => ({
      ...prev,
      recientes: agregarVisita(prev.recientes, productId),
    }));
  }, []);

  const limpiarContexto = useCallback(() => {
    setContext(contextoVacio());
  }, []);

  const decidirConsentimiento = useCallback((decision: MetricConsent) => {
    writeConsent(decision);
    setConsent(decision);
  }, []);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      context,
      consent,
      registrarRuta,
      registrarBusqueda,
      guardarFiltros,
      registrarVisita,
      limpiarContexto,
      decidirConsentimiento,
    }),
    [
      context,
      consent,
      registrarRuta,
      registrarBusqueda,
      guardarFiltros,
      registrarVisita,
      limpiarContexto,
      decidirConsentimiento,
    ],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

// El hook convive con el provider a propósito: comparten el mismo contexto.
// eslint-disable-next-line react-refresh/only-export-components
export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error("usePreferences debe usarse dentro de <PreferencesProvider>.");
  }
  return ctx;
}
