<<<<<<< HEAD
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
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
import { routes } from "../../../app/routes";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { formatDate, formatNumber, formatPrice } from "../../../lib/format";
import { fieldError } from "../api/client";
import { ChartCard } from "../components/ChartCard";
import { StatCard } from "../components/StatCard";
import { useDashboardReport, useVentasReport } from "../hooks/useAdminReports";
import { formatDateTime } from "../lib/format";
import type { OfertaReporte, VentaReporte } from "../types";

const CHART_COLORS = ["#1a9fff", "#a4d007", "#66c0f4", "#f59e0b", "#ef4444", "#8b5cf6"];

type Tone = "default" | "brand" | "success" | "warning" | "danger";

interface Metric {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
  to?: string;
}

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

function MetricGrid({ metrics }: { metrics: Metric[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {metrics.map((metric) => (
        <StatCard key={metric.label} {...metric} />
      ))}
    </div>
  );
}

function ChartState({ pending, empty, message }: { pending: boolean; empty: boolean; message: string }) {
  if (pending) return <p role="status" className="text-sm text-slate-400">Cargando datos…</p>;
  if (empty) return <p className="text-sm text-slate-400">{message}</p>;
  return null;
}

function AlertList({ items, emptyMessage }: { items: OfertaReporte[]; emptyMessage: string }) {
  if (items.length === 0) return <p className="text-sm text-slate-400">{emptyMessage}</p>;
  return (
    <ul className="divide-y divide-white/10">
      {items.map((oferta) => (
        <li key={oferta.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <div className="min-w-0">
            <p className="break-words font-medium text-slate-200">
              {oferta.videojuego_titulo ?? `Oferta #${oferta.id}`}
            </p>
            <p className="text-xs text-slate-400">{oferta.plataforma_nombre ?? "Sin plataforma"}</p>
          </div>
          <Badge tone={oferta.stock === 0 ? "warning" : "neutral"}>{oferta.stock} en stock</Badge>
        </li>
      ))}
    </ul>
  );
}

export function AdminDashboardPage() {
  const [draftDesde, setDraftDesde] = useState("");
  const [draftHasta, setDraftHasta] = useState("");
  const [range, setRange] = useState<{ desde?: string; hasta?: string }>({});
  const [validation, setValidation] = useState("");

  const dashboard = useDashboardReport(range);
  const ventas = useVentasReport(range);

  const resumen = dashboard.data?.resumen;
  const usuarios = dashboard.data?.usuarios;
  const catalogo = dashboard.data?.catalogo;
  const actividad = dashboard.data?.actividad_reciente ?? [];
  const isPending = dashboard.isPending;

  const count = (value: number | undefined) =>
    value === undefined ? (isPending ? "…" : "—") : formatNumber(value);
  const money = (value: string | undefined) =>
    value === undefined ? (isPending ? "…" : "—") : formatPrice(toNumber(value));
  const periodHint = resumen ? `${formatDate(resumen.desde)} – ${formatDate(resumen.hasta)}` : undefined;

  const usuarioMetrics: Metric[] = [
    {
      label: "Usuarios totales",
      value: count(usuarios?.total),
      hint: usuarios ? `${formatNumber(usuarios.nuevos_periodo)} nuevos en el periodo` : "Cuentas registradas",
      tone: "brand",
      to: routes.adminUsers,
    },
    {
      label: "Usuarios activos",
      value: count(usuarios?.activos),
      hint: "Con acceso habilitado",
      tone: "success",
      to: routes.adminUsers,
    },
    {
      label: "Usuarios inactivos",
      value: count(usuarios?.inactivos),
      hint: "Sin acceso al sistema",
      tone: "warning",
      to: routes.adminUsers,
    },
  ];

  const catalogoMetrics: Metric[] = [
    {
      label: "Videojuegos activos",
      value: count(catalogo?.videojuegos_activos),
      hint: "Títulos únicos activos",
      tone: "brand",
      to: routes.adminVideojuegos,
    },
    {
      label: "Ofertas publicadas",
      value: count(catalogo?.ofertas_publicadas),
      hint: "Ofertas por plataforma",
      to: routes.adminInventario,
    },
    {
      label: "Ofertas disponibles",
      value: count(catalogo?.ofertas_disponibles),
      hint: "Con stock y videojuego activo",
      tone: "success",
      to: routes.adminInventario,
    },
    {
      label: "Ofertas agotadas",
      value: count(catalogo?.ofertas_agotadas),
      hint: "Sin stock",
      tone: "danger",
      to: routes.adminInventario,
    },
    {
      label: "Ofertas con bajo stock",
      value: count(catalogo?.ofertas_bajo_stock),
      hint: catalogo ? `Umbral: ${formatNumber(catalogo.umbral_bajo_stock)} unidades` : "Cerca del agotamiento",
      tone: "warning",
      to: routes.adminInventario,
    },
  ];

  const ventasMetrics: Metric[] = [
    {
      label: "Ventas confirmadas",
      value: count(resumen?.num_ventas_confirmadas),
      hint: "Pedidos pagados o confirmados",
      tone: "brand",
      to: routes.adminVentas,
    },
    {
      label: "Ingresos acumulados",
      value: money(resumen?.total_ventas),
      hint: "Ventas vigentes",
      to: routes.adminVentas,
    },
    {
      label: "Ingresos del periodo",
      value: money(resumen?.total_ventas_periodo),
      hint: periodHint,
      to: routes.adminVentas,
    },
    {
      label: "Ventas del periodo",
      value: count(resumen?.num_ventas_periodo),
      hint: periodHint,
      to: routes.adminVentas,
    },
    {
      label: "Pedidos totales",
      value: count(resumen?.total_pedidos),
      hint: "Todos los estados",
      to: routes.adminVentas,
    },
  ];

  const pedidosMetrics: Metric[] = [
    {
      label: "Pedidos pendientes",
      value: count(resumen?.conteo_pendiente),
      tone: "warning",
      to: routes.adminVentas,
    },
    {
      label: "Pedidos pagados",
      value: count(resumen?.conteo_pagado),
      tone: "brand",
      to: routes.adminVentas,
    },
    {
      label: "Pedidos confirmados",
      value: count(resumen?.conteo_confirmado),
      tone: "success",
      to: routes.adminVentas,
    },
    {
      label: "Pedidos cancelados",
      value: count(resumen?.conteo_cancelado),
      tone: "danger",
      to: routes.adminVentas,
    },
  ];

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
    if (!resumen) return [];
    return [
      { name: "Pendiente", value: resumen.conteo_pendiente },
      { name: "Pagado", value: resumen.conteo_pagado },
      { name: "Confirmado", value: resumen.conteo_confirmado },
      { name: "Cancelado", value: resumen.conteo_cancelado },
    ].filter((item) => item.value > 0);
  }, [resumen]);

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
    if (!catalogo) return [];
    const conStock = Math.max(catalogo.ofertas_disponibles - catalogo.ofertas_bajo_stock, 0);
    return [
      { name: "Con stock", value: conStock, color: "#a4d007" },
      { name: "Bajo stock", value: catalogo.ofertas_bajo_stock, color: "#f59e0b" },
      { name: "Agotadas", value: catalogo.ofertas_agotadas, color: "#ef4444" },
    ].filter((item) => item.value > 0);
  }, [catalogo]);

  const dateError = fieldError(dashboard.error, "desde") ?? fieldError(dashboard.error, "hasta");

  function submitRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftDesde && draftHasta && draftDesde > draftHasta) {
      setValidation("La fecha final debe ser igual o posterior a la fecha inicial.");
      return;
    }
    setValidation("");
    setRange({ desde: draftDesde || undefined, hasta: draftHasta || undefined });
  }

  function clearRange() {
    setDraftDesde("");
    setDraftHasta("");
    setValidation("");
    setRange({});
  }

  function refetchAll() {
    void dashboard.refetch();
    void ventas.refetch();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase tracking-wider text-brand-300">Administración</p>
          <h1 className="mt-1 text-3xl font-extrabold text-white">Panel de control</h1>
          <p className="mt-2 text-sm text-slate-400">
            Visión ejecutiva de usuarios, catálogo, ventas, pedidos e inventario desde la API.
          </p>
        </div>
        <Button variant="secondary" onClick={refetchAll} disabled={dashboard.isFetching || ventas.isFetching}>
          Actualizar datos
        </Button>
      </div>

      <form onSubmit={submitRange} aria-label="Filtros por periodo" className="rounded-2xl border border-white/10 bg-ink-900/70 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm text-slate-300">
            Desde
            <input
              type="date"
              value={draftDesde}
              onChange={(event) => setDraftDesde(event.target.value)}
              className="mt-1 block rounded-lg border border-white/10 bg-ink-950 px-3 py-2 text-sm text-slate-200"
            />
          </label>
          <label className="text-sm text-slate-300">
            Hasta
            <input
              type="date"
              value={draftHasta}
              onChange={(event) => setDraftHasta(event.target.value)}
              className="mt-1 block rounded-lg border border-white/10 bg-ink-950 px-3 py-2 text-sm text-slate-200"
            />
          </label>
          <Button type="submit">Aplicar periodo</Button>
          <Button type="button" variant="ghost" onClick={clearRange}>Limpiar</Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          El periodo filtra ventas y nuevas cuentas. Si se omite, cubre los últimos 30 días (máximo 366 días).
        </p>
        {validation ? <p role="alert" className="mt-2 text-sm text-rose-300">{validation}</p> : null}
        {dateError ? <p role="alert" className="mt-2 text-sm text-rose-300">{dateError}</p> : null}
      </form>

      {dashboard.isError ? (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          No se pudieron cargar los indicadores globales.{" "}
          {dashboard.error instanceof Error ? dashboard.error.message : "Intenta actualizar."}
        </div>
      ) : null}

      {ventas.isError ? (
        <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          No se pudieron cargar las ventas detalladas; los indicadores globales siguen disponibles.
        </div>
      ) : null}

      <section aria-labelledby="dash-usuarios" className="space-y-3">
        <h2 id="dash-usuarios" className="text-lg font-bold text-white">Usuarios</h2>
        <MetricGrid metrics={usuarioMetrics} />
      </section>

      <section aria-labelledby="dash-catalogo" className="space-y-3">
        <h2 id="dash-catalogo" className="text-lg font-bold text-white">Catálogo e inventario</h2>
        <p className="text-sm text-slate-400">
          Los videojuegos se cuentan por título único; las ofertas se cuentan por plataforma.
        </p>
        <MetricGrid metrics={catalogoMetrics} />
      </section>

      <section aria-labelledby="dash-ventas" className="space-y-3">
        <h2 id="dash-ventas" className="text-lg font-bold text-white">Ventas</h2>
        <MetricGrid metrics={ventasMetrics} />
      </section>

      <section aria-labelledby="dash-pedidos" className="space-y-3">
        <h2 id="dash-pedidos" className="text-lg font-bold text-white">Pedidos por estado</h2>
        <MetricGrid metrics={pedidosMetrics} />
      </section>

      <ChartCard
        title="Evolución de ventas"
        description="Total vendido por fecha dentro del periodo seleccionado."
        action={
          resumen ? (
            <p className="text-xs text-slate-400">
              Periodo: {formatDate(resumen.desde)} – {formatDate(resumen.hasta)}
            </p>
          ) : null
        }
      >
        <ChartState pending={ventas.isPending} empty={ventasPorDia.length === 0} message="Sin ventas para el periodo seleccionado." />
        {!ventas.isPending && ventasPorDia.length > 0 ? (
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
        ) : null}
      </ChartCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Videojuegos más vendidos" description="Top 5 por unidades vendidas.">
          <ChartState pending={ventas.isPending} empty={masVendidos.length === 0} message="Sin ventas registradas." />
          {!ventas.isPending && masVendidos.length > 0 ? (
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
          ) : null}
        </ChartCard>

        <ChartCard title="Videojuegos menos vendidos" description="Bottom 5 por unidades vendidas.">
          <ChartState pending={ventas.isPending} empty={menosVendidos.length === 0} message="Sin ventas registradas." />
          {!ventas.isPending && menosVendidos.length > 0 ? (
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
          ) : null}
        </ChartCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Distribución de pedidos por estado" description="Pedidos pendientes, pagados, confirmados y cancelados.">
          <ChartState
            pending={dashboard.isPending}
            empty={pedidosPorEstado.length === 0}
            message={dashboard.isError ? "Información no disponible." : "Sin pedidos registrados."}
          />
          {!dashboard.isPending && pedidosPorEstado.length > 0 ? (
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
          ) : null}
        </ChartCard>

        <ChartCard title="Estado general del inventario" description="Distribución completa de ofertas según stock.">
          <ChartState
            pending={dashboard.isPending}
            empty={inventarioEstado.length === 0}
            message={dashboard.isError ? "Información no disponible." : "Sin ofertas registradas."}
          />
          {!dashboard.isPending && inventarioEstado.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={inventarioEstado} dataKey="value" nameKey="name" outerRadius={100} label>
                    {inventarioEstado.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : null}
        </ChartCard>
      </div>

      <ChartCard title="Rendimiento comercial por categoría" description="Ingresos estimados por categoría según las ventas del periodo.">
        <ChartState pending={ventas.isPending} empty={ventasPorCategoria.length === 0} message="Sin ventas por categoría en el periodo." />
        {!ventas.isPending && ventasPorCategoria.length > 0 ? (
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
        ) : null}
      </ChartCard>

      <section aria-labelledby="dash-alertas" className="space-y-4">
        <h2 id="dash-alertas" className="text-lg font-bold text-white">Alertas de inventario</h2>
        <div className="grid gap-6 xl:grid-cols-2">
          <ChartCard title="Ofertas agotadas" description="Ofertas publicadas con stock cero.">
            {dashboard.isPending ? (
              <p role="status" className="text-sm text-slate-400">Cargando ofertas…</p>
            ) : dashboard.data ? (
              <AlertList items={dashboard.data.agotados} emptyMessage="No hay ofertas agotadas." />
            ) : (
              <p className="text-sm text-slate-400">Información no disponible.</p>
            )}
          </ChartCard>
          <ChartCard title="Ofertas con bajo stock" description="Ofertas publicadas cerca del agotamiento.">
            {dashboard.isPending ? (
              <p role="status" className="text-sm text-slate-400">Cargando ofertas…</p>
            ) : dashboard.data ? (
              <AlertList items={dashboard.data.bajo_stock} emptyMessage="No hay ofertas con bajo stock." />
            ) : (
              <p className="text-sm text-slate-400">Información no disponible.</p>
            )}
          </ChartCard>
        </div>
      </section>

      <ChartCard
        title="Actividad administrativa reciente"
        description="Últimos eventos de la bitácora transversal expuestos por el dashboard."
        action={
          <Link to={routes.adminActivity} className="text-sm font-medium text-brand-300 hover:text-brand-200">
            Ver toda la actividad
          </Link>
        }
      >
        {dashboard.isPending ? (
          <p role="status" className="text-sm text-slate-400">Cargando actividad…</p>
        ) : !dashboard.data ? (
          <p className="text-sm text-slate-400">Actividad no disponible.</p>
        ) : actividad.length === 0 ? (
          <p className="text-sm text-slate-400">Sin actividad administrativa reciente.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {actividad.map((evento) => (
              <li key={evento.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0">
                  <p className="break-words font-medium text-slate-200">
                    <code className="break-all">{evento.accion}</code>
                  </p>
                  <p className="text-xs text-slate-400">
                    {evento.tipo_recurso} #{evento.recurso_id} ·{" "}
                    <time dateTime={evento.fecha_hora}>{formatDateTime(evento.fecha_hora)}</time>
                    {evento.actor_id !== null ? ` · Actor #${evento.actor_id}` : ""}
                  </p>
                </div>
                <Badge tone={evento.resultado === "exito" ? "success" : "warning"}>
                  {evento.resultado === "exito" ? "Éxito" : "Fallo"}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </ChartCard>

      <p className="text-xs text-slate-500">
        Indicadores globales de `/api/v1/reportes/dashboard/`; ventas detalladas de `/api/v1/reportes/ventas/`.
      </p>
    </div>
  );
}
=======
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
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
import { routes } from "../../../app/routes";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { formatDate, formatNumber, formatPrice } from "../../../lib/format";
import { fieldError } from "../api/client";
import { ChartCard } from "../components/ChartCard";
import { StatCard } from "../components/StatCard";
import { useDashboardReport, useVentasReport } from "../hooks/useAdminReports";
import { formatDateTime } from "../lib/format";
import type { OfertaReporte, VentaReporte } from "../types";

const CHART_COLORS = ["#1a9fff", "#a4d007", "#66c0f4", "#f59e0b", "#ef4444", "#8b5cf6"];

type Tone = "default" | "brand" | "success" | "warning" | "danger";

interface Metric {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
  to?: string;
}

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

function MetricGrid({ metrics }: { metrics: Metric[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {metrics.map((metric) => (
        <StatCard key={metric.label} {...metric} />
      ))}
    </div>
  );
}

function ChartState({ pending, empty, message }: { pending: boolean; empty: boolean; message: string }) {
  if (pending) return <p role="status" className="text-sm text-slate-400">Cargando datos…</p>;
  if (empty) return <p className="text-sm text-slate-400">{message}</p>;
  return null;
}

function AlertList({ items, emptyMessage }: { items: OfertaReporte[]; emptyMessage: string }) {
  if (items.length === 0) return <p className="text-sm text-slate-400">{emptyMessage}</p>;
  return (
    <ul className="divide-y divide-white/10">
      {items.map((oferta) => (
        <li key={oferta.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
          <div className="min-w-0">
            <p className="break-words font-medium text-slate-200">
              {oferta.videojuego_titulo ?? `Oferta #${oferta.id}`}
            </p>
            <p className="text-xs text-slate-400">{oferta.plataforma_nombre ?? "Sin plataforma"}</p>
          </div>
          <Badge tone={oferta.stock === 0 ? "warning" : "neutral"}>{oferta.stock} en stock</Badge>
        </li>
      ))}
    </ul>
  );
}

export function AdminDashboardPage() {
  const [draftDesde, setDraftDesde] = useState("");
  const [draftHasta, setDraftHasta] = useState("");
  const [range, setRange] = useState<{ desde?: string; hasta?: string }>({});
  const [validation, setValidation] = useState("");

  const dashboard = useDashboardReport(range);
  const ventas = useVentasReport(range);

  const resumen = dashboard.data?.resumen;
  const usuarios = dashboard.data?.usuarios;
  const catalogo = dashboard.data?.catalogo;
  const actividad = dashboard.data?.actividad_reciente ?? [];
  const isPending = dashboard.isPending;

  const count = (value: number | undefined) =>
    value === undefined ? (isPending ? "…" : "—") : formatNumber(value);
  const money = (value: string | undefined) =>
    value === undefined ? (isPending ? "…" : "—") : formatPrice(toNumber(value));
  const periodHint = resumen ? `${formatDate(resumen.desde)} – ${formatDate(resumen.hasta)}` : undefined;

  const usuarioMetrics: Metric[] = [
    {
      label: "Usuarios totales",
      value: count(usuarios?.total),
      hint: usuarios ? `${formatNumber(usuarios.nuevos_periodo)} nuevos en el periodo` : "Cuentas registradas",
      tone: "brand",
      to: routes.adminUsers,
    },
    {
      label: "Usuarios activos",
      value: count(usuarios?.activos),
      hint: "Con acceso habilitado",
      tone: "success",
      to: routes.adminUsers,
    },
    {
      label: "Usuarios inactivos",
      value: count(usuarios?.inactivos),
      hint: "Sin acceso al sistema",
      tone: "warning",
      to: routes.adminUsers,
    },
  ];

  const catalogoMetrics: Metric[] = [
    {
      label: "Videojuegos activos",
      value: count(catalogo?.videojuegos_activos),
      hint: "Títulos únicos activos",
      tone: "brand",
      to: routes.adminVideojuegos,
    },
    {
      label: "Ofertas publicadas",
      value: count(catalogo?.ofertas_publicadas),
      hint: "Ofertas por plataforma",
      to: routes.adminInventario,
    },
    {
      label: "Ofertas disponibles",
      value: count(catalogo?.ofertas_disponibles),
      hint: "Con stock y videojuego activo",
      tone: "success",
      to: routes.adminInventario,
    },
    {
      label: "Ofertas agotadas",
      value: count(catalogo?.ofertas_agotadas),
      hint: "Sin stock",
      tone: "danger",
      to: routes.adminInventario,
    },
    {
      label: "Ofertas con bajo stock",
      value: count(catalogo?.ofertas_bajo_stock),
      hint: catalogo ? `Umbral: ${formatNumber(catalogo.umbral_bajo_stock)} unidades` : "Cerca del agotamiento",
      tone: "warning",
      to: routes.adminInventario,
    },
  ];

  const ventasMetrics: Metric[] = [
    {
      label: "Ventas confirmadas",
      value: count(resumen?.num_ventas_confirmadas),
      hint: "Pedidos pagados o confirmados",
      tone: "brand",
      to: routes.adminVentas,
    },
    {
      label: "Ingresos acumulados",
      value: money(resumen?.total_ventas),
      hint: "Ventas vigentes",
      to: routes.adminVentas,
    },
    {
      label: "Ingresos del periodo",
      value: money(resumen?.total_ventas_periodo),
      hint: periodHint,
      to: routes.adminVentas,
    },
    {
      label: "Ventas del periodo",
      value: count(resumen?.num_ventas_periodo),
      hint: periodHint,
      to: routes.adminVentas,
    },
    {
      label: "Pedidos totales",
      value: count(resumen?.total_pedidos),
      hint: "Todos los estados",
      to: routes.adminVentas,
    },
  ];

  const pedidosMetrics: Metric[] = [
    {
      label: "Pedidos pendientes",
      value: count(resumen?.conteo_pendiente),
      tone: "warning",
      to: routes.adminVentas,
    },
    {
      label: "Pedidos pagados",
      value: count(resumen?.conteo_pagado),
      tone: "brand",
      to: routes.adminVentas,
    },
    {
      label: "Pedidos confirmados",
      value: count(resumen?.conteo_confirmado),
      tone: "success",
      to: routes.adminVentas,
    },
    {
      label: "Pedidos cancelados",
      value: count(resumen?.conteo_cancelado),
      tone: "danger",
      to: routes.adminVentas,
    },
  ];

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
    if (!resumen) return [];
    return [
      { name: "Pendiente", value: resumen.conteo_pendiente },
      { name: "Pagado", value: resumen.conteo_pagado },
      { name: "Confirmado", value: resumen.conteo_confirmado },
      { name: "Cancelado", value: resumen.conteo_cancelado },
    ].filter((item) => item.value > 0);
  }, [resumen]);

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
    if (!catalogo) return [];
    const conStock = Math.max(catalogo.ofertas_disponibles - catalogo.ofertas_bajo_stock, 0);
    return [
      { name: "Con stock", value: conStock, color: "#a4d007" },
      { name: "Bajo stock", value: catalogo.ofertas_bajo_stock, color: "#f59e0b" },
      { name: "Agotadas", value: catalogo.ofertas_agotadas, color: "#ef4444" },
    ].filter((item) => item.value > 0);
  }, [catalogo]);

  const dateError = fieldError(dashboard.error, "desde") ?? fieldError(dashboard.error, "hasta");

  function submitRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftDesde && draftHasta && draftDesde > draftHasta) {
      setValidation("La fecha final debe ser igual o posterior a la fecha inicial.");
      return;
    }
    setValidation("");
    setRange({ desde: draftDesde || undefined, hasta: draftHasta || undefined });
  }

  function clearRange() {
    setDraftDesde("");
    setDraftHasta("");
    setValidation("");
    setRange({});
  }

  function refetchAll() {
    void dashboard.refetch();
    void ventas.refetch();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium uppercase tracking-wider text-brand-300">Administración</p>
          <h1 className="mt-1 text-3xl font-extrabold text-white">Panel de control</h1>
          <p className="mt-2 text-sm text-slate-400">
            Visión ejecutiva de usuarios, catálogo, ventas, pedidos e inventario desde la API.
          </p>
        </div>
        <Button variant="secondary" onClick={refetchAll} disabled={dashboard.isFetching || ventas.isFetching}>
          Actualizar datos
        </Button>
      </div>

      <form onSubmit={submitRange} aria-label="Filtros por periodo" className="rounded-2xl border border-white/10 bg-ink-900/70 p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm text-slate-300">
            Desde
            <input
              type="date"
              value={draftDesde}
              onChange={(event) => setDraftDesde(event.target.value)}
              className="mt-1 block rounded-lg border border-white/10 bg-ink-950 px-3 py-2 text-sm text-slate-200"
            />
          </label>
          <label className="text-sm text-slate-300">
            Hasta
            <input
              type="date"
              value={draftHasta}
              onChange={(event) => setDraftHasta(event.target.value)}
              className="mt-1 block rounded-lg border border-white/10 bg-ink-950 px-3 py-2 text-sm text-slate-200"
            />
          </label>
          <Button type="submit">Aplicar periodo</Button>
          <Button type="button" variant="ghost" onClick={clearRange}>Limpiar</Button>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          El periodo filtra ventas y nuevas cuentas. Si se omite, cubre los últimos 30 días (máximo 366 días).
        </p>
        {validation ? <p role="alert" className="mt-2 text-sm text-rose-300">{validation}</p> : null}
        {dateError ? <p role="alert" className="mt-2 text-sm text-rose-300">{dateError}</p> : null}
      </form>

      {dashboard.isError ? (
        <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
          No se pudieron cargar los indicadores globales.{" "}
          {dashboard.error instanceof Error ? dashboard.error.message : "Intenta actualizar."}
        </div>
      ) : null}

      {ventas.isError ? (
        <div role="alert" className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          No se pudieron cargar las ventas detalladas; los indicadores globales siguen disponibles.
        </div>
      ) : null}

      <section aria-labelledby="dash-usuarios" className="space-y-3">
        <h2 id="dash-usuarios" className="text-lg font-bold text-white">Usuarios</h2>
        <MetricGrid metrics={usuarioMetrics} />
      </section>

      <section aria-labelledby="dash-catalogo" className="space-y-3">
        <h2 id="dash-catalogo" className="text-lg font-bold text-white">Catálogo e inventario</h2>
        <p className="text-sm text-slate-400">
          Los videojuegos se cuentan por título único; las ofertas se cuentan por plataforma.
        </p>
        <MetricGrid metrics={catalogoMetrics} />
      </section>

      <section aria-labelledby="dash-ventas" className="space-y-3">
        <h2 id="dash-ventas" className="text-lg font-bold text-white">Ventas</h2>
        <MetricGrid metrics={ventasMetrics} />
      </section>

      <section aria-labelledby="dash-pedidos" className="space-y-3">
        <h2 id="dash-pedidos" className="text-lg font-bold text-white">Pedidos por estado</h2>
        <MetricGrid metrics={pedidosMetrics} />
      </section>

      <ChartCard
        title="Evolución de ventas"
        description="Total vendido por fecha dentro del periodo seleccionado."
        action={
          resumen ? (
            <p className="text-xs text-slate-400">
              Periodo: {formatDate(resumen.desde)} – {formatDate(resumen.hasta)}
            </p>
          ) : null
        }
      >
        <ChartState pending={ventas.isPending} empty={ventasPorDia.length === 0} message="Sin ventas para el periodo seleccionado." />
        {!ventas.isPending && ventasPorDia.length > 0 ? (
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
        ) : null}
      </ChartCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Videojuegos más vendidos" description="Top 5 por unidades vendidas.">
          <ChartState pending={ventas.isPending} empty={masVendidos.length === 0} message="Sin ventas registradas." />
          {!ventas.isPending && masVendidos.length > 0 ? (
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
          ) : null}
        </ChartCard>

        <ChartCard title="Videojuegos menos vendidos" description="Bottom 5 por unidades vendidas.">
          <ChartState pending={ventas.isPending} empty={menosVendidos.length === 0} message="Sin ventas registradas." />
          {!ventas.isPending && menosVendidos.length > 0 ? (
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
          ) : null}
        </ChartCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Distribución de pedidos por estado" description="Pedidos pendientes, pagados, confirmados y cancelados.">
          <ChartState
            pending={dashboard.isPending}
            empty={pedidosPorEstado.length === 0}
            message={dashboard.isError ? "Información no disponible." : "Sin pedidos registrados."}
          />
          {!dashboard.isPending && pedidosPorEstado.length > 0 ? (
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
          ) : null}
        </ChartCard>

        <ChartCard title="Estado general del inventario" description="Distribución completa de ofertas según stock.">
          <ChartState
            pending={dashboard.isPending}
            empty={inventarioEstado.length === 0}
            message={dashboard.isError ? "Información no disponible." : "Sin ofertas registradas."}
          />
          {!dashboard.isPending && inventarioEstado.length > 0 ? (
            <div className="h-72 w-full">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={inventarioEstado} dataKey="value" nameKey="name" outerRadius={100} label>
                    {inventarioEstado.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : null}
        </ChartCard>
      </div>

      <ChartCard title="Rendimiento comercial por categoría" description="Ingresos estimados por categoría según las ventas del periodo.">
        <ChartState pending={ventas.isPending} empty={ventasPorCategoria.length === 0} message="Sin ventas por categoría en el periodo." />
        {!ventas.isPending && ventasPorCategoria.length > 0 ? (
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
        ) : null}
      </ChartCard>

      <section aria-labelledby="dash-alertas" className="space-y-4">
        <h2 id="dash-alertas" className="text-lg font-bold text-white">Alertas de inventario</h2>
        <div className="grid gap-6 xl:grid-cols-2">
          <ChartCard title="Ofertas agotadas" description="Ofertas publicadas con stock cero.">
            {dashboard.isPending ? (
              <p role="status" className="text-sm text-slate-400">Cargando ofertas…</p>
            ) : dashboard.data ? (
              <AlertList items={dashboard.data.agotados} emptyMessage="No hay ofertas agotadas." />
            ) : (
              <p className="text-sm text-slate-400">Información no disponible.</p>
            )}
          </ChartCard>
          <ChartCard title="Ofertas con bajo stock" description="Ofertas publicadas cerca del agotamiento.">
            {dashboard.isPending ? (
              <p role="status" className="text-sm text-slate-400">Cargando ofertas…</p>
            ) : dashboard.data ? (
              <AlertList items={dashboard.data.bajo_stock} emptyMessage="No hay ofertas con bajo stock." />
            ) : (
              <p className="text-sm text-slate-400">Información no disponible.</p>
            )}
          </ChartCard>
        </div>
      </section>

      <ChartCard
        title="Actividad administrativa reciente"
        description="Últimos eventos de la bitácora transversal expuestos por el dashboard."
        action={
          <Link to={routes.adminActivity} className="text-sm font-medium text-brand-300 hover:text-brand-200">
            Ver toda la actividad
          </Link>
        }
      >
        {dashboard.isPending ? (
          <p role="status" className="text-sm text-slate-400">Cargando actividad…</p>
        ) : !dashboard.data ? (
          <p className="text-sm text-slate-400">Actividad no disponible.</p>
        ) : actividad.length === 0 ? (
          <p className="text-sm text-slate-400">Sin actividad administrativa reciente.</p>
        ) : (
          <ul className="divide-y divide-white/10">
            {actividad.map((evento) => (
              <li key={evento.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0">
                  <p className="break-words font-medium text-slate-200">
                    <code className="break-all">{evento.accion}</code>
                  </p>
                  <p className="text-xs text-slate-400">
                    {evento.tipo_recurso} #{evento.recurso_id} ·{" "}
                    <time dateTime={evento.fecha_hora}>{formatDateTime(evento.fecha_hora)}</time>
                    {evento.actor_id !== null ? ` · Actor #${evento.actor_id}` : ""}
                  </p>
                </div>
                <Badge tone={evento.resultado === "exito" ? "success" : "warning"}>
                  {evento.resultado === "exito" ? "Éxito" : "Fallo"}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </ChartCard>

      <p className="text-xs text-slate-500">
        Indicadores globales de `/api/v1/reportes/dashboard/`; ventas detalladas de `/api/v1/reportes/ventas/`.
      </p>
    </div>
  );
}
>>>>>>> AZ-S3-FE-11-ampliar-dashboard-indicadores-globales-119
