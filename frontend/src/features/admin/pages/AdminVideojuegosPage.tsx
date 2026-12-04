import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartCard } from "../components/ChartCard";
import { StatCard } from "../components/StatCard";
import { useVideojuegosReport } from "../hooks/useAdminReports";

export function AdminVideojuegosPage() {
  const videojuegos = useVideojuegosReport();
  const resumen = videojuegos.data?.resumen;
  const resultados = useMemo(() => videojuegos.data?.resultados ?? [], [videojuegos.data?.resultados]);

  const porEstado = useMemo(() => {
    let activos = 0;
    let inactivos = 0;
    let disponibles = 0;
    let agotados = 0;
    for (const oferta of resultados) {
      if (oferta.videojuego?.activo === false) inactivos += 1;
      else activos += 1;
      if (oferta.stock > 0) disponibles += 1;
      else agotados += 1;
    }
    return [
      { name: "Activos", value: activos },
      { name: "Inactivos", value: inactivos },
      { name: "Disponibles", value: disponibles },
      { name: "Agotados", value: agotados },
    ];
  }, [resultados]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-white">Videojuegos</h1>
          <p className="mt-2 text-sm text-slate-400">Reporte de catálogo y disponibilidad de videojuegos.</p>
        </div>
        <button
          type="button"
          onClick={() => void videojuegos.refetch()}
          className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/10"
        >
          Actualizar
        </button>
      </div>

      {videojuegos.error ? <p role="alert" className="text-sm text-rose-300">{videojuegos.error.message}</p> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Categorías activas" value={resumen?.categorias ?? 0} tone="brand" />
        <StatCard label="Géneros activos" value={resumen?.generos ?? 0} />
        <StatCard label="Plataformas activas" value={resumen?.plataformas ?? 0} />
      </div>

      <ChartCard title="Resumen de ofertas" description="Conteo por estado y disponibilidad en la página actual del reporte.">
        {videojuegos.isLoading ? <p className="text-sm text-slate-400">Cargando…</p> : null}
        <div className="h-72 w-full">
          <ResponsiveContainer>
            <BarChart data={porEstado}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
              <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip />
              <Bar dataKey="value" fill="#1a9fff" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <ChartCard title="Ofertas de videojuegos" description="Resultados del reporte de videojuegos.">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-slate-400">
              <tr>
                <th className="px-3 py-2">ID</th>
                <th className="px-3 py-2">Título</th>
                <th className="px-3 py-2">Stock</th>
                <th className="px-3 py-2">Activo</th>
              </tr>
            </thead>
            <tbody>
              {resultados.map((oferta) => (
                <tr key={oferta.id} className="border-t border-white/10">
                  <td className="px-3 py-2 text-slate-200">#{oferta.id}</td>
                  <td className="px-3 py-2 text-slate-200">{oferta.videojuego?.titulo ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-300">{oferta.stock}</td>
                  <td className="px-3 py-2 text-slate-400">{oferta.videojuego?.activo === false ? "No" : "Sí"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
}