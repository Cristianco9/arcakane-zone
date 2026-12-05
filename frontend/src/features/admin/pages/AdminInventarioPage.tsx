import { useMemo } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ChartCard } from "../components/ChartCard";
import { StatCard } from "../components/StatCard";
import { useInventarioReport } from "../hooks/useAdminReports";

export function AdminInventarioPage() {
  const inventario = useInventarioReport();
  const resumen = inventario.data?.resumen;
  const total = inventario.data?.pagination?.count ?? inventario.data?.resultados?.length ?? 0;
  const agotados = resumen?.total_agotados ?? 0;
  const bajo = resumen?.total_bajo_stock ?? 0;
  const disponibles = Math.max(total - agotados - bajo, 0);

  const data = useMemo(
    () =>
      [
        { name: "Disponibles", value: disponibles, color: "#a4d007" },
        { name: "Bajo stock", value: bajo, color: "#f59e0b" },
        { name: "Agotados", value: agotados, color: "#ef4444" },
      ].filter((d) => d.value > 0),
    [agotados, bajo, disponibles],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white">Inventario</h1>
          <p className="mt-2 text-sm text-slate-400">Estado general del inventario y ofertas.</p>
        </div>
        <button
          type="button"
          onClick={() => void inventario.refetch()}
          className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/10"
        >
          Actualizar
        </button>
      </div>

      {inventario.error ? <p role="alert" className="text-sm text-rose-300">{inventario.error.message}</p> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Disponibles" value={disponibles} tone="success" />
        <StatCard label="Bajo stock" value={bajo} tone="warning" />
        <StatCard label="Agotados" value={agotados} tone="danger" />
      </div>

      <ChartCard title="Estado general del inventario" description="Distribución por disponibilidad.">
        {inventario.isLoading ? <p className="text-sm text-slate-400">Cargando…</p> : null}
        <div className="h-72 w-full">
          <ResponsiveContainer>
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" outerRadius={100} label>
                {data.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Ofertas" description="Listado de ofertas del reporte de inventario.">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-slate-400">
              <tr>
                <th className="px-3 py-2">ID</th>
                <th className="px-3 py-2">Título</th>
                <th className="px-3 py-2">Stock</th>
                <th className="px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {(inventario.data?.resultados ?? []).map((oferta) => (
                <tr key={oferta.id} className="border-t border-white/10">
                  <td className="px-3 py-2 text-slate-200">#{oferta.id}</td>
                  <td className="px-3 py-2 text-slate-200">{oferta.videojuego?.titulo ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-300">{oferta.stock}</td>
                  <td className="px-3 py-2 text-slate-400">{oferta.estado_publicacion ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
}