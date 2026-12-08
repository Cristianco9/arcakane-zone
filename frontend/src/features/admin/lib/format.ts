const dateTimeFormatter = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Bogota",
});

/** Fecha y hora legibles para el panel administrativo. */
export function formatDateTime(value: string): string {
  const fecha = new Date(value);
  if (Number.isNaN(fecha.getTime())) return "—";
  return dateTimeFormatter.format(fecha);
}

const pesos = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function importePedido(value: string) {
  return pesos.format(Number(value));
}
