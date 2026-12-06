<<<<<<< HEAD
const priceFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 0,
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

export function formatNumber(value: number): string {
  return countFormatter.format(value);
}

export function formatDate(date: string): string {
  return dateFormatter.format(new Date(`${date}T00:00:00Z`));
}
=======
const priceFormatter = new Intl.NumberFormat("es-CO", {
  maximumFractionDigits: 0,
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

export function formatNumber(value: number): string {
  return countFormatter.format(value);
}

export function formatDate(date: string): string {
  return dateFormatter.format(new Date(`${date}T00:00:00Z`));
}
>>>>>>> AZ-S3-FE-11-ampliar-dashboard-indicadores-globales-119
