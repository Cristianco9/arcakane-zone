import type { SyntheticEvent } from "react";
import catalogCover from "../../assets/covers/catalog-placeholder.svg";

export const COVER_FALLBACK = catalogCover;

/**
 * Normaliza la URL de una portada para usarla en un `<img>`.
 *
 * La API puede enviar rutas absolutas (`/covers/...`), URLs completas
 * (`https://...`) o rutas relativas sin barra inicial. Las cadenas vacías o
 * nulas se traducen a `""` para que el componente decida mostrar el fallback.
 */
export function coverUrl(url: string | null | undefined): string {
  if (typeof url !== "string") return "";
  const limpia = url.trim();
  if (!limpia) return "";
  if (
    limpia.startsWith("/") ||
    limpia.startsWith("data:") ||
    limpia.startsWith("blob:") ||
    /^[a-z][a-z\d+.-]*:/i.test(limpia)
  ) {
    return limpia;
  }
  return `/${limpia}`;
}

/** Sustituye una portada remota que no carga por la portada local. */
export function alFallarPortada(
  evento: SyntheticEvent<HTMLImageElement>,
): void {
  const imagen = evento.currentTarget;
  if (imagen.dataset.fallbackAplicado === "true") return;
  imagen.dataset.fallbackAplicado = "true";
  imagen.src = COVER_FALLBACK;
}
