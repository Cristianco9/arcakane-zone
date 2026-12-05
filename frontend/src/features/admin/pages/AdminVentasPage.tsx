import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatPrice } from "../../../lib/format";
import { ChartCard } from "../components/ChartCard";
import { StatCard } from "../components/StatCard";
import { useVentasReport } from "../hooks/useAdminReports";

function toNumber(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function AdminVentasPage() {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const ventas = useVentasReport({ desde: desde || undefined, hasta: hasta || undefined });

  const porDia = useMemo(() => {
    const map = new Map<string, number>();
    for (const venta of ventas.data?.resultados ?? []) {
      const raw = venta.registrada_en ?? venta.fecha ?? "";
      const fecha = raw ? new Date(raw).toISOString().slice(0, 10) : "Sin fecha";
      map.set(fecha, (map.get(fecha) ?? 0) + toNumber(venta.total));
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([fecha, total]) => ({ fecha, total }));
  }, [ventas.data]);

  const resumen = ventas.data?.resumen;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white">Ventas</h1>
          <p className="mt-2 text-sm text-slate-400">Reporte de ventas vigentes por periodo.</p>
        </div>
        <button
          type="button"
          onClick={() => void ventas.refetch()}
          className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/10"
        >
          Actualizar
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Total periodo" value={formatPrice(toNumber(resumen?.total_periodo))} tone="brand" />
        <StatCard label="Cantidad de ventas" value={resumen?.cantidad_ventas ?? 0} />
      </div>

      <ChartCard
        title="Evolución de ventas"
        description="Filtra por rango de fechas."
        action={
          <div className="flex flex-wrap gap-2">
            <label className="text-xs text-slate-400">
              Desde
              <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} className="ml-2 rounded-lg border border-white/10 bg-ink-950 px-2 py-1 text-sm text-slate-200" />
            </label>
            <label className="text-xs text-slate-400">
              Hasta
              <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="ml-2 rounded-lg border border-white/10 bg-ink-950 px-2 py-1 text-sm text-slate-200" />
            </label>
          </div>
        }
      >
        {ventas.isLoading ? <p className="text-sm text-slate-400">Cargando…</p> : null}
        {ventas.error ? <p role="alert" className="text-sm text-rose-300">{ventas.error.message}</p> : null}
        <div className="h-72 w-full">
          <ResponsiveContainer>
            <AreaChart data={porDia}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
              <XAxis dataKey="fecha" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip formatter={(value) => formatPrice(toNumber(value))} />
              <Area type="monotone" dataKey="total" stroke="#1a9fff" fill="rgba(26,159,255,0.2)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Ventas registradas" description="Detalle de ventas del periodo seleccionado.">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-slate-400">
              <tr>
                <th className="px-3 py-2">ID</th>
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2">Total</th>
              </tr>
            </thead>
            <tbody>
              {(ventas.data?.resultados ?? []).map((venta) => (
                <tr key={venta.id} className="border-t border-white/10">
                  <td className="px-3 py-2 text-slate-200">#{venta.id}</td>
                  <td className="px-3 py-2 text-slate-400">{(venta.registrada_en ?? venta.fecha ?? "").slice(0, 10)}</td>
                  <td className="px-3 py-2 font-medium text-white">{formatPrice(toNumber(venta.total))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!ventas.isLoading && (ventas.data?.resultados.length ?? 0) === 0 ? (
            <p className="px-3 py-4 text-sm text-slate-500">No hay ventas para el periodo seleccionado.</p>
          ) : null}
        </div>
      </ChartCard>
    </div>
  );
}