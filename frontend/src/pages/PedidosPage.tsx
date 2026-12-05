import { useCallback, useEffect, useState } from "react";

import { pedidosApi, type PedidoResumen } from "../api/client";
import { extraerErroresApi } from "../utils/formErrors";

const ESTADOS: Record<
  PedidoResumen["estado"],
  { etiqueta: string; clase: string }
> = {
  pendiente: {
    etiqueta: "Pendiente",
    clase: "border-amber-400/40 bg-amber-400/10 text-amber-200",
  },
  pagado: {
    etiqueta: "Pagado",
    clase: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200",
  },
  cancelado: {
    etiqueta: "Cancelado",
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
  const [pedidos, setPedidos] = useState<PedidoResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const datos = await pedidosApi.listar();
      setPedidos(datos);
    } catch (fallo) {
      const { general } = extraerErroresApi(fallo);
      setError(general ?? "No se pudieron cargar tus pedidos.");
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    let activo = true;
    pedidosApi
      .listar()
      .then((datos) => {
        if (activo) {
          setPedidos(datos);
        }
      })
      .catch((fallo) => {
        if (!activo) {
          return;
        }
        const { general } = extraerErroresApi(fallo);
        setError(general ?? "No se pudieron cargar tus pedidos.");
      })
      .finally(() => {
        if (activo) {
          setCargando(false);
        }
      });
    return () => {
      activo = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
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
          className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/60 px-5 py-6 text-sm text-slate-300"
        >
          <span
            className="h-5 w-5 animate-spin rounded-full border-2 border-sky-400 border-t-transparent"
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
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void cargar()}
            className="rounded-lg border border-rose-400/50 px-3 py-1.5 font-semibold text-rose-100 transition hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300"
          >
            Reintentar
          </button>
        </div>
      )}

      {!cargando && !error && pedidos.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 px-5 py-12 text-center">
          <p className="text-sm font-medium text-slate-200">
            Todavía no tienes pedidos.
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Cuando completes una compra, aparecerá aquí con su estado y detalle.
          </p>
        </div>
      )}

      {!cargando && !error && pedidos.length > 0 && (
        <ul className="space-y-4">
          {pedidos.map((pedido) => {
            const estado = ESTADOS[pedido.estado] ?? ESTADOS.pendiente;
            return (
              <li
                key={pedido.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-lg shadow-slate-950/20"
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
                    <span className="text-sm font-bold text-sky-300">
                      {importe(pedido.total)}
                    </span>
                  </div>
                </div>

                {pedido.detalles.length > 0 && (
                  <ul className="mt-4 divide-y divide-slate-800 border-t border-slate-800">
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
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
