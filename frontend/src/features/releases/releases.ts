import type { Product } from "../catalog/types";

export type ReleaseKind = "proximo" | "lanzado";

export interface ClassifiedRelease {
  product: Product;
  fecha: Date;
  kind: ReleaseKind;
}

export interface ReleaseGroups {
  /** Fechas futuras, de la más cercana a la más lejana. */
  proximos: ClassifiedRelease[];
  /** Fechas de hoy o pasadas, de la más reciente a la más antigua. */
  lanzados: ClassifiedRelease[];
  /** Productos sin fecha o con una fecha inválida (no se asume que sean futuros). */
  sinFecha: number;
}

const FECHA_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/;

/**
 * Interpreta la fecha de lanzamiento del catálogo. Solo acepta fechas
 * reales: `2026-02-30` o `no-es-fecha` devuelven `null`.
 */
export function parseReleaseDate(
  value: string | null | undefined,
): Date | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;

  const match = FECHA_ISO.exec(raw);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const fecha = new Date(Date.UTC(year, month - 1, day));
  if (
    fecha.getUTCFullYear() !== year ||
    fecha.getUTCMonth() !== month - 1 ||
    fecha.getUTCDate() !== day
  ) {
    return null;
  }
  return fecha;
}

function diaUtc(year: number, month: number, day: number): number {
  return Date.UTC(year, month, day);
}

/** Día calendario de la fecha ya normalizada (en UTC). */
function diaDeFecha(fecha: Date): number {
  return diaUtc(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate());
}

/** Día calendario local de la referencia ("hoy"). */
function diaDeHoy(hoy: Date): number {
  return diaUtc(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
}

/** Un lanzamiento es próximo solo si su día es estrictamente posterior a hoy. */
export function isUpcoming(fecha: Date, hoy: Date = new Date()): boolean {
  return diaDeFecha(fecha) > diaDeHoy(hoy);
}

/**
 * Separa y ordena los productos del catálogo por fecha de lanzamiento.
 * Las fechas inválidas o ausentes no se consideran próximos lanzamientos.
 */
export function classifyReleases(
  products: readonly Product[],
  hoy: Date = new Date(),
): ReleaseGroups {
  const proximos: ClassifiedRelease[] = [];
  const lanzados: ClassifiedRelease[] = [];
  let sinFecha = 0;

  for (const product of products) {
    const fecha = parseReleaseDate(product.releaseDate);
    if (!fecha) {
      sinFecha += 1;
      continue;
    }
    if (isUpcoming(fecha, hoy)) {
      proximos.push({ product, fecha, kind: "proximo" });
    } else {
      lanzados.push({ product, fecha, kind: "lanzado" });
    }
  }

  const porFechaAsc = (a: ClassifiedRelease, b: ClassifiedRelease) =>
    diaDeFecha(a.fecha) - diaDeFecha(b.fecha) ||
    a.product.title.localeCompare(b.product.title, "es");
  const porFechaDesc = (a: ClassifiedRelease, b: ClassifiedRelease) =>
    diaDeFecha(b.fecha) - diaDeFecha(a.fecha) ||
    a.product.title.localeCompare(b.product.title, "es");

  proximos.sort(porFechaAsc);
  lanzados.sort(porFechaDesc);

  return { proximos, lanzados, sinFecha };
}

const fechaFormatter = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatReleaseDate(fecha: Date): string {
  return fechaFormatter.format(fecha);
}

/** Hay ruta de detalle cuando el producto tiene un identificador utilizable. */
export function tieneDetalle(product: Product): boolean {
  return product.id.trim().length > 0;
}
