import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatPrice } from "../../../lib/format";
import { ChartCard } from "../components/ChartCard";
import { StatCard } from "../components/StatCard";
import {
  useDashboardReport,
  useInventarioReport,
  useVentasReport,
  useVideojuegosReport,
} from "../hooks/useAdminReports";
import type { VentaReporte } from "../types";

const CHART_COLORS = ["#1a9fff", "#a4d007", "#66c0f4", "#f59e0b", "#ef4444", "#8b5cf6"];

function toNumber(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function dateKey(value: string | undefined): string {
  if (!value) return "Sin fecha";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 10) || "Sin fecha";
  return d.toISOString().slice(0, 10);
}

function getVentaDate(venta: VentaReporte): string | undefined {
  return venta.registrada_en ?? venta.fecha;
}

function getVentaDetalles(venta: VentaReporte) {
  return venta.pedido?.detalles ?? venta.detalles ?? [];
}

function getTitulo(detalle: { oferta?: { videojuego?: { titulo?: string } }; oferta_detalle?: { videojuego?: { titulo?: string } } }): string {
  return (
    detalle.oferta?.videojuego?.titulo ??
    detalle.oferta_detalle?.videojuego?.titulo ??
    "Sin título"
  );
}

function getCategorias(detalle: { oferta?: { videojuego?: { categorias?: Array<{ nombre: string } | number> } }; oferta_detalle?: { videojuego?: { categorias?: Array<{ nombre: string } | number> } } }): string[] {
  const cats =
    detalle.oferta?.videojuego?.categorias ??
    detalle.oferta_detalle?.videojuego?.categorias ??
    [];
  return cats
    .map((c) => (typeof c === "object" && c && "nombre" in c ? String(c.nombre) : null))
    .filter((c): c is string => Boolean(c));
}

export function AdminDashboardPage() {
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  const dashboard = useDashboardReport();
  const ventas = useVentasReport({ desde: desde || undefined, hasta: hasta || undefined });
  const inventario = useInventarioReport();
  const videojuegos = useVideojuegosReport();

  const isLoading = dashboard.isLoading || ventas.isLoading || inventario.isLoading || videojuegos.isLoading;
  const error = dashboard.error ?? ventas.error ?? inventario.error ?? videojuegos.error;

  const ventasPorDia = useMemo(() => {
    const map = new Map<string, number>();
    for (const venta of ventas.data?.resultados ?? []) {
      const key = dateKey(getVentaDate(venta));
      map.set(key, (map.get(key) ?? 0) + toNumber(venta.total));
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([fecha, total]) => ({ fecha, total }));
  }, [ventas.data]);

  const vendidos = useMemo(() => {
    const map = new Map<string, number>();
    for (const venta of ventas.data?.resultados ?? []) {
      for (const detalle of getVentaDetalles(venta)) {
        const titulo = getTitulo(detalle);
        const cantidad = toNumber(detalle.cantidad ?? 1);
        map.set(titulo, (map.get(titulo) ?? 0) + cantidad);
      }
    }
    return Array.from(map.entries())
      .map(([titulo, cantidad]) => ({ titulo, cantidad }))
      .sort((a, b) => b.cantidad - a.cantidad);
  }, [ventas.data]);

  const masVendidos = vendidos.slice(0, 5);
  const menosVendidos = [...vendidos].sort((a, b) => a.cantidad - b.cantidad).slice(0, 5);

  const pedidosPorEstado = useMemo(() => {
    const r = dashboard.data?.resumen;
    if (!r) return [];
    return [
      { name: "Pendiente", value: r.conteo_pendiente },
      { name: "Pagado", value: r.conteo_pagado },
      { name: "Cancelado", value: r.conteo_cancelado },
    ].filter((item) => item.value > 0);
  }, [dashboard.data]);

  const ventasPorCategoria = useMemo(() => {
    const map = new Map<string, number>();
    for (const venta of ventas.data?.resultados ?? []) {
      for (const detalle of getVentaDetalles(venta)) {
        const categorias = getCategorias(detalle);
        const subtotal = toNumber(detalle.subtotal ?? toNumber(detalle.precio_unitario) * toNumber(detalle.cantidad ?? 1));
        if (categorias.length === 0) {
          map.set("Sin categoría", (map.get("Sin categoría") ?? 0) + subtotal);
        } else {
          for (const cat of categorias) {
            map.set(cat, (map.get(cat) ?? 0) + subtotal);
          }
        }
      }
    }
    return Array.from(map.entries())
      .map(([categoria, total]) => ({ categoria, total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 8);
  }, [ventas.data]);

  const inventarioEstado = useMemo(() => {
    const resumen = inventario.data?.resumen;
    const total = inventario.data?.pagination?.count ?? inventario.data?.resultados?.length ?? 0;
    const agotados = resumen?.total_agotados ?? 0;
    const bajo = resumen?.total_bajo_stock ?? 0;
    const disponibles = Math.max(total - agotados - bajo, 0);
    return [
      { name: "Disponibles", value: disponibles },
      { name: "Bajo stock", value: bajo },
      { name: "Agotados", value: agotados },
    ].filter((item) => item.value > 0);
  }, [inventario.data]);

  const resumen = dashboard.data?.resumen;
  const totalPedidos = (resumen?.conteo_pendiente ?? 0) + (resumen?.conteo_pagado ?? 0) + (resumen?.conteo_cancelado ?? 0);
  const videojuegosDisponibles = Math.max(
    (inventario.data?.pagination?.count ?? inventario.data?.resultados?.length ?? 0) -
      (inventario.data?.resumen?.total_agotados ?? 0),
    0,
  );

  function refetchAll() {
    void dashboard.refetch();
    void ventas.refetch();
    void inventario.refetch();
    void videojuegos.refetch();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase tracking-wider text-brand-300">Administración</p>
          <h1 className="mt-1 text-3xl font-extrabold text-white">Panel de control</h1>
          <p className="mt-2 text-sm text-slate-400">
            Métricas comerciales e inventario en tiempo real desde la API.
          </p>
        </div>
        <button
          type="button"
          onClick={refetchAll}
          className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-slate-200 transition hover:bg-white/10"
        >
          Actualizar datos
        </button>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          No se pudieron cargar algunas métricas. {error instanceof Error ? error.message : "Intenta actualizar."}
        </div>
      ) : null}

      {isLoading ? (
        <div className="rounded-xl border border-white/10 bg-ink-900/70 p-6 text-sm text-slate-400">
          Cargando métricas…
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          label="Total de ventas"
          value={formatPrice(toNumber(resumen?.total_ventas))}
          hint="Ventas vigentes"
          tone="brand"
        />
        <StatCard label="Cantidad de pedidos" value={totalPedidos} hint="Todos los estados" />
        <StatCard label="Pedidos pendientes" value={resumen?.conteo_pendiente ?? 0} tone="warning" />
        <StatCard label="Pedidos cancelados" value={resumen?.conteo_cancelado ?? 0} tone="danger" />
        <StatCard label="Videojuegos disponibles" value={videojuegosDisponibles} tone="success" />
        <StatCard label="Videojuegos agotados" value={inventario.data?.resumen?.total_agotados ?? 0} tone="danger" />
      </div>

      <ChartCard
        title="Evolución de ventas"
        description="Total vendido por fecha. Usa los filtros para acotar el periodo."
        action={
          <div className="flex flex-wrap gap-2">
            <label className="text-xs text-slate-400">
              Desde
              <input
                type="date"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                className="ml-2 rounded-lg border border-white/10 bg-ink-950 px-2 py-1 text-sm text-slate-200"
              />
            </label>
            <label className="text-xs text-slate-400">
              Hasta
              <input
                type="date"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
                className="ml-2 rounded-lg border border-white/10 bg-ink-950 px-2 py-1 text-sm text-slate-200"
              />
            </label>
          </div>
        }
      >
        <div className="h-72 w-full">
          <ResponsiveContainer>
            <AreaChart data={ventasPorDia}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
              <XAxis dataKey="fecha" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip formatter={(value) => formatPrice(toNumber(value))} />
              <Area type="monotone" dataKey="total" stroke="#1a9fff" fill="rgba(26,159,255,0.2)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Videojuegos más vendidos" description="Top 5 por unidades vendidas.">
          <div className="h-72 w-full">
            <ResponsiveContainer>
              <BarChart data={masVendidos} layout="vertical" margin={{ left: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis type="number" stroke="#94a3b8" fontSize={12} />
                <YAxis type="category" dataKey="titulo" stroke="#94a3b8" fontSize={12} width={120} />
                <Tooltip />
                <Bar dataKey="cantidad" fill="#a4d007" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Videojuegos menos vendidos" description="Bottom 5 por unidades vendidas.">
          <div className="h-72 w-full">
            <ResponsiveContainer>
              <BarChart data={menosVendidos} layout="vertical" margin={{ left: 24 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis type="number" stroke="#94a3b8" fontSize={12} />
                <YAxis type="category" dataKey="titulo" stroke="#94a3b8" fontSize={12} width={120} />
                <Tooltip />
                <Bar dataKey="cantidad" fill="#66c0f4" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Distribución de pedidos por estado" description="Pedidos pendientes, pagados y cancelados.">
          <div className="h-72 w-full">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={pedidosPorEstado} dataKey="value" nameKey="name" outerRadius={100} label>
                  {pedidosPorEstado.map((_, index) => (
                    <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Estado general del inventario" description="Disponibilidad de ofertas según stock.">
          <div className="h-72 w-full">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={inventarioEstado} dataKey="value" nameKey="name" outerRadius={100} label>
                  {inventarioEstado.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.name === "Agotados" ? "#ef4444" : entry.name === "Bajo stock" ? "#f59e0b" : "#a4d007"}
                    />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>

      <ChartCard title="Rendimiento comercial por categoría" description="Ingresos estimados por categoría según ventas.">
        <div className="h-80 w-full">
          <ResponsiveContainer>
            <BarChart data={ventasPorCategoria}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
              <XAxis dataKey="categoria" stroke="#94a3b8" fontSize={12} />
              <YAxis stroke="#94a3b8" fontSize={12} />
              <Tooltip formatter={(value) => formatPrice(toNumber(value))} />
              <Bar dataKey="total" fill="#1a9fff" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>

      <p className="text-xs text-slate-500">
        Datos obtenidos de `/api/v1/reportes/dashboard/`, `/reportes/ventas/`, `/reportes/inventario/` y `/reportes/videojuegos/`.
      </p>
    </div>
  );
}