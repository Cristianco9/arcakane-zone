/**
 * Persistencia local de la lista de deseos (AZ-S3-FE-14).
 *
 * Clave: `arkanezone.wishlist`
 * Formato: JSON array de strings con los identificadores estables de los
 * videojuegos, por ejemplo `["1","7"]`. Solo se guardan identificadores:
 * nunca títulos, precios, credenciales ni datos personales.
 */
export const WISHLIST_STORAGE_KEY = "arkanezone.wishlist";

/**
 * Convierte el contenido almacenado en una lista de ids válidos.
 * Tolera JSON corrupto, valores que no son arrays, entradas que no son
 * strings, cadenas vacías y duplicados.
 */
export function parseWishlist(raw: string | null): string[] {
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const ids: string[] = [];
  const seen = new Set<string>();
  for (const value of parsed) {
    if (typeof value !== "string") continue;
    const id = value.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

/** Acceso defensivo: localStorage puede no existir o estar bloqueado. */
function defaultStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readWishlist(storage: Storage | null = defaultStorage()): string[] {
  if (!storage) return [];
  try {
    return parseWishlist(storage.getItem(WISHLIST_STORAGE_KEY));
  } catch {
    return [];
  }
}

/** Guarda los ids sin duplicados. Devuelve `false` si el almacenamiento falla. */
export function writeWishlist(
  ids: readonly string[],
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify([...new Set(ids)]));
    return true;
  } catch {
    return false;
  }
}
