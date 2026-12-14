import { TableViewport } from "@/components/ui/TableViewport";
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
        { name: "Disponibles", value: disponibles, color: "var(--ui-success)" },
        { name: "Bajo stock", value: bajo, color: "var(--ui-warning)" },
        { name: "Agotados", value: agotados, color: "var(--ui-danger)" },
      ].filter((d) => d.value > 0),
    [agotados, bajo, disponibles],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-content">Inventario</h1>
          <p className="mt-2 text-sm text-muted">Estado general del inventario y ofertas.</p>
        </div>
        <button
          type="button"
          onClick={() => void inventario.refetch()}
          className="rounded-xl border border-divider bg-subtle px-4 py-2 text-sm font-medium text-secondary-content hover:bg-hover"
        >
          Actualizar
        </button>
      </div>

      {inventario.error ? <p role="alert" className="text-sm text-danger">{inventario.error.message}</p> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Disponibles" value={disponibles} tone="success" />
        <StatCard label="Bajo stock" value={bajo} tone="warning" />
        <StatCard label="Agotados" value={agotados} tone="danger" />
      </div>

      <ChartCard title="Estado general del inventario" description="Distribución por disponibilidad.">
        {inventario.isLoading ? <p className="text-sm text-muted">Cargando…</p> : null}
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
        <TableViewport label="Reporte de inventario">
          <table className="min-w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="px-3 py-2">ID</th>
                <th className="px-3 py-2">Título</th>
                <th className="px-3 py-2">Stock</th>
                <th className="px-3 py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {(inventario.data?.resultados ?? []).map((oferta) => (
                <tr key={oferta.id} className="border-t border-divider">
                  <td className="px-3 py-2 text-secondary-content">#{oferta.id}</td>
                  <td className="px-3 py-2 text-secondary-content">{oferta.videojuego?.titulo ?? "—"}</td>
                  <td className="px-3 py-2 text-secondary-content">{oferta.stock}</td>
                  <td className="px-3 py-2 text-muted">{oferta.estado_publicacion ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableViewport>
      </ChartCard>
    </div>
  );
}