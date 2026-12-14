export type EstadoTone = "neutral" | "brand" | "aqua" | "success" | "warning";

interface EstadoInfo {
  label: string;
  tone: EstadoTone;
}

const ESTADOS: Record<string, EstadoInfo> = {
  pendiente: { label: "Pendiente", tone: "warning" },
  confirmado: { label: "Confirmado", tone: "aqua" },
  pagado: { label: "Pagado", tone: "success" },
  en_preparacion: { label: "En preparación", tone: "brand" },
  enviado: { label: "Enviado", tone: "brand" },
  entregado: { label: "Entregado", tone: "success" },
  cancelado: { label: "Cancelado", tone: "neutral" },
};

export function estadoPedido(code: string): EstadoInfo {
  const conocido = ESTADOS[code];
  if (conocido) return conocido;
  return {
    label: code ? code.replaceAll("_", " ") : "Sin estado",
    tone: "neutral",
  };
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return iso;
  return fecha.toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
