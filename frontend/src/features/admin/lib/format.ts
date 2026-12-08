const formatter = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Bogota",
});

export function formatDateTime(value: string) {
  return formatter.format(new Date(value));
}

const pesos = new Intl.NumberFormat("es-CO", {
  style: "currency", currency: "COP", minimumFractionDigits: 0, maximumFractionDigits: 2,
});

export function importePedido(value: string) {
  return pesos.format(Number(value));
}
