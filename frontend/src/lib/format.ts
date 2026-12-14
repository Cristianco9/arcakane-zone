const priceFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 0,
});

const moneyFormatter = new Intl.NumberFormat("es-CO", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const countFormatter = new Intl.NumberFormat("es-CO");

const dateFormatter = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatPrice(price: number): string {
  return `$${priceFormatter.format(price)}`;
}

/** Importes con dos decimales, tal como los devuelve la API. */
export function formatMoney(value: number | string): string {
  const numero = typeof value === "number" ? value : Number(value);
  return `$${moneyFormatter.format(Number.isFinite(numero) ? numero : 0)}`;
}

export function formatNumber(value: number): string {
  return countFormatter.format(value);
}

export function formatDate(date: string): string {
  return dateFormatter.format(new Date(`${date}T00:00:00Z`));
}
