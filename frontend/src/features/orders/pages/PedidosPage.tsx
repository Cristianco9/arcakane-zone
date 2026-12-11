import { useQuery } from "@tanstack/react-query";

import { routes } from "@/app/routes";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAuth } from "@/features/auth/AuthContext";
import { mensajeError } from "@/features/auth/utils/errores";
import { listarPedidos } from "../api";
import { OrderInvoiceDisclosure } from "../components/OrderInvoice";

const ESTADOS: Record<string, { etiqueta: string; clase: string }> = {
  pendiente: {
    etiqueta: "Pendiente",
    clase: "border-amber-400/40 bg-amber-400/10 text-amber-200",
  },
  confirmado: {
    etiqueta: "Confirmado",
    clase: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200",
  },
  pagado: {
    etiqueta: "Pagado",
    clase: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200",
  },
  en_preparacion: {
    etiqueta: "En preparación",
    clase: "border-brand-400/40 bg-brand-400/10 text-brand-200",
  },
  enviado: {
    etiqueta: "Enviado",
    clase: "border-brand-400/40 bg-brand-400/10 text-brand-200",
  },
  entregado: {
    etiqueta: "Entregado",
    clase: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200",
  },
  cancelado: {
    etiqueta: "Cancelado",
    clase: "border-rose-400/40 bg-rose-400/10 text-rose-200",
  },
  reembolsado: {
    etiqueta: "Reembolsado",
    clase: "border-rose-400/40 bg-rose-400/10 text-rose-200",
  },
};

const formatoMoneda = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  maximumFractionDigits: 0,
});

const formatoFecha = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
});

function fechaLegible(valor: string): string {
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? valor : formatoFecha.format(fecha);
}

function importe(valor: string): string {
  const numero = Number(valor);
  return Number.isNaN(numero) ? valor : formatoMoneda.format(numero);
}

export function PedidosPage() {
  const { user, token } = useAuth();
  const { data: pedidos = [], isPending: cargando, error, refetch } = useQuery({
    queryKey: ["purchase-history", user?.id],
    queryFn: ({ signal }) => listarPedidos(token, signal),
    retry: false,
  });
  const errorMessage = error ? mensajeError(error, "No se pudieron cargar tus pedidos.") : null;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Mis pedidos
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Consulta el estado y el detalle de tus compras.
        </p>
      </header>

      {cargando && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-2xl border border-white/10 bg-ink-950/60 px-5 py-6 text-sm text-slate-300"
        >
          <span
            className="h-5 w-5 animate-spin rounded-full border-2 border-brand-300 border-t-transparent"
            aria-hidden="true"
          />
          Cargando tus pedidos…
        </div>
      )}

      {!cargando && error && (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-5 py-4 text-sm text-rose-200"
        >
          <p>{errorMessage}</p>
          <Button type="button" variant="secondary" size="sm" onClick={() => void refetch()}>
            Reintentar
          </Button>
        </div>
      )}

      {!cargando && !error && pedidos.length === 0 && (
        <EmptyState
          title="Todavía no tienes pedidos"
          description="Cuando completes una compra, aparecerá aquí con su estado y detalle."
          action={
            <ButtonLink to={routes.catalog} size="sm">
              Explorar catálogo
            </ButtonLink>
          }
        />
      )}

      {!cargando && !error && pedidos.length > 0 && (
        <ul className="space-y-4">
          {pedidos.map((pedido) => {
            const estado = ESTADOS[pedido.estado] ?? {
              etiqueta: pedido.estado,
              clase: "border-white/15 bg-white/5 text-slate-300",
            };
            return (
              <li
                key={pedido.id}
                className="rounded-2xl border border-white/10 bg-ink-950/60 p-5 shadow-lg shadow-black/20"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-100">
                      Pedido #{pedido.id}
                    </p>
                    <p className="text-xs text-slate-500">
                      {fechaLegible(pedido.creado_en)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={[
                        "rounded-full border px-2.5 py-1 text-xs font-semibold",
                        estado.clase,
                      ].join(" ")}
                    >
                      {estado.etiqueta}
                    </span>
                    <span className="text-sm font-bold text-brand-200">
                      {importe(pedido.total)}
                    </span>
                  </div>
                </div>

                {pedido.detalles.length > 0 && (
                  <ul className="mt-4 divide-y divide-white/10 border-t border-white/10">
                    {pedido.detalles.map((detalle) => (
                      <li
                        key={detalle.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                      >
                        <span className="min-w-0 text-slate-300">
                          {detalle.cantidad} × {detalle.titulo_snapshot}
                          {detalle.plataforma_snapshot ? (
                            <span className="text-slate-500">
                              {" "}
                              · {detalle.plataforma_snapshot}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-slate-400">
                          {importe(detalle.subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {pedido.estado !== "pendiente" && <OrderInvoiceDisclosure orderId={pedido.id} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
