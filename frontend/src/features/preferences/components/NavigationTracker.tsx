import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { usePreferences } from "../PreferencesContext";

const SECCIONES_PERSISTIBLES = ["/productos", "/catalogo"] as const;

/** Solo se recuerdan secciones públicas del catálogo, nunca áreas privadas. */
function esRutaPersistible(pathname: string): boolean {
  return SECCIONES_PERSISTIBLES.some(
    (base) => pathname === base || pathname.startsWith(`${base}/`),
  );
}

/** Guarda la última sección visitada para poder retomarla después. */
export function NavigationTracker() {
  const { pathname } = useLocation();
  const { registrarRuta } = usePreferences();

  useEffect(() => {
    if (esRutaPersistible(pathname)) registrarRuta(pathname);
  }, [pathname, registrarRuta]);

  return null;
}
