/**
 * Contexto de navegación persistido en el navegador (AZ-S3-FE-04).
 *
 * Clave: `arkanezone.preferences`
 * Formato: JSON versionado con la última sección visitada, búsquedas y
 * filtros recientes de catálogo y los últimos videojuegos consultados.
 * Nunca se guardan credenciales, tokens ni datos personales.
 */
export const PREFERENCES_STORAGE_KEY = "arkanezone.preferences";
export const PREFERENCES_VERSION = 1;

const MAX_BUSQUEDAS = 5;
const MAX_RECIENTES = 6;
const MAX_TEXTO = 80;
const MAX_RUTA = 300;

export interface SavedCatalogFilters {
  q: string;
  categoria: string;
  genero: string;
  plataforma: string;
  ordering: string;
}

export interface NavigationContext {
  version: number;
  ultimaRuta: string | null;
  busquedas: string[];
  filtros: SavedCatalogFilters | null;
  recientes: string[];
}

export function contextoVacio(): NavigationContext {
  return {
    version: PREFERENCES_VERSION,
    ultimaRuta: null,
    busquedas: [],
    filtros: null,
    recientes: [],
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

/** Solo rutas internas: evita guardar o restaurar URLs externas. */
function esRutaInterna(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_RUTA &&
    value.startsWith("/") &&
    !value.startsWith("//")
  );
}

function limpiarTextos(valor: unknown, maximo: number): string[] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  const salida: string[] = [];
  for (const item of valor) {
    if (typeof item !== "string") continue;
    const limpio = item.trim().slice(0, MAX_TEXTO);
    if (!limpio) continue;
    const clave = limpio.toLocaleLowerCase("es");
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    salida.push(limpio);
    if (salida.length >= maximo) break;
  }
  return salida;
}

function limpiarIds(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set<string>();
  const salida: string[] = [];
  for (const item of valor) {
    if (typeof item !== "string" && typeof item !== "number") continue;
    const id = String(item).trim();
    if (!/^\d{1,12}$/.test(id) || vistos.has(id)) continue;
    vistos.add(id);
    salida.push(id);
    if (salida.length >= MAX_RECIENTES) break;
  }
  return salida;
}

function parseFiltros(valor: unknown): SavedCatalogFilters | null {
  const rec = asRecord(valor);
  if (!rec) return null;

  function texto(clave: string): string | null {
    const raw = rec?.[clave];
    if (raw === undefined || raw === null) return "";
    if (typeof raw !== "string" || raw.length > MAX_TEXTO) return null;
    return raw;
  }

  const q = texto("q");
  const categoria = texto("categoria");
  const genero = texto("genero");
  const plataforma = texto("plataforma");
  const ordering = texto("ordering");
  if (
    q === null ||
    categoria === null ||
    genero === null ||
    plataforma === null ||
    ordering === null
  ) {
    return null;
  }
  return { q, categoria, genero, plataforma, ordering };
}

/** Convierte el contenido almacenado en un contexto válido. */
export function parseContext(raw: string | null): NavigationContext {
  if (!raw) return contextoVacio();

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return contextoVacio();
  }

  const rec = asRecord(parsed);
  if (!rec || rec.version !== PREFERENCES_VERSION) return contextoVacio();

  return {
    version: PREFERENCES_VERSION,
    ultimaRuta: esRutaInterna(rec.ultimaRuta) ? rec.ultimaRuta : null,
    busquedas: limpiarTextos(rec.busquedas, MAX_BUSQUEDAS),
    filtros: parseFiltros(rec.filtros),
    recientes: limpiarIds(rec.recientes),
  };
}

function defaultStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readContext(
  storage: Storage | null = defaultStorage(),
): NavigationContext {
  if (!storage) return contextoVacio();
  try {
    return parseContext(storage.getItem(PREFERENCES_STORAGE_KEY));
  } catch {
    return contextoVacio();
  }
}

/** Inserta una búsqueda al inicio, sin duplicados ni más de las permitidas. */
export function agregarBusqueda(
  lista: readonly string[],
  termino: string,
): string[] {
  const limpio = termino.trim().slice(0, MAX_TEXTO);
  if (!limpio) return [...lista];
  const clave = limpio.toLocaleLowerCase("es");
  return [
    limpio,
    ...lista.filter((item) => item.toLocaleLowerCase("es") !== clave),
  ].slice(0, MAX_BUSQUEDAS);
}

/** Inserta un id de videojuego al inicio, sin duplicados ni más de los permitidos. */
export function agregarVisita(
  lista: readonly string[],
  id: string | number,
): string[] {
  const limpio = String(id).trim();
  if (!/^\d{1,12}$/.test(limpio)) return [...lista];
  return [limpio, ...lista.filter((item) => item !== limpio)].slice(
    0,
    MAX_RECIENTES,
  );
}

/** Devuelve `false` si el almacenamiento no está disponible. */
export function writeContext(
  context: NavigationContext,
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({ ...context, version: PREFERENCES_VERSION }),
    );
    return true;
  } catch {
    return false;
  }
}
