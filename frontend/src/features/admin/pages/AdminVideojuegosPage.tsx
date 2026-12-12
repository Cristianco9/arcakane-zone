import { TableViewport } from "@/components/ui/TableViewport";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "../../../components/ui/Button";
import { SearchField, SelectField } from "../../../components/ui/Fields";
import { Pagination } from "../../catalog/components/Pagination";
import type { OfertaAdmin, VideojuegoAdmin } from "../api/catalogo";
import { AdminOfertaEditor } from "../components/AdminOfertaEditor";
import { AdminVideojuegoCard } from "../components/AdminVideojuegoCard";
import { AdminVideojuegoEditor } from "../components/AdminVideojuegoEditor";
import { Failure } from "../components/AccountFields";
import { ChartCard } from "../components/ChartCard";
import { StatCard } from "../components/StatCard";
import { useCatalogoAdmin, useVideojuegosAdmin } from "../hooks/useAdminCatalogo";
import { useVideojuegosReport } from "../hooks/useAdminReports";

type View =
  | { kind: "list" }
  | { kind: "create" }
  | { kind: "edit"; juego: VideojuegoAdmin }
  | { kind: "offer"; juego: VideojuegoAdmin; oferta?: OfertaAdmin };

export function AdminVideojuegosPage() {
  const report = useVideojuegosReport();
  const catalogo = useCatalogoAdmin();
  const [view, setView] = useState<View>({ kind: "list" });
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({
    q: "",
    categoria: "",
    genero: "",
    activo: "",
  });
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const juegos = useVideojuegosAdmin(filters, page);

  const resumen = report.data?.resumen;
  const resultados = useMemo(
    () => report.data?.resultados ?? [],
    [report.data?.resultados],
  );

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

  function updateFilter(name: keyof typeof filters, value: string) {
    setPage(1);
    setFilters((previous) => ({ ...previous, [name]: value }));
  }

  function open(next: View) {
    setView(next);
    setNotice("");
  }

  function backToList() {
    setView({ kind: "list" });
  }

  function juegoGuardado(juego: VideojuegoAdmin) {
    setView({ kind: "list" });
    setPage(1);
    setNotice(`Videojuego "${juego.titulo}" guardado correctamente.`);
  }

  function ofertaGuardada() {
    setView({ kind: "list" });
    setNotice("Oferta guardada correctamente.");
  }

  function actualizar() {
    void report.refetch();
    void juegos.refetch();
    void catalogo.refetch();
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-content">Videojuegos</h1>
          <p className="mt-2 text-sm text-muted">
            Registra fichas y ofertas por plataforma, y consulta el reporte de
            catálogo y disponibilidad.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {view.kind === "list" ? (
            <Button
              disabled={!catalogo.data}
              onClick={() => open({ kind: "create" })}
            >
              Registrar videojuego
            </Button>
          ) : null}
          <Button variant="secondary" onClick={actualizar}>
            Actualizar
          </Button>
        </div>
      </header>

      {notice ? <p role="status">{notice}</p> : null}
      <Failure error={catalogo.error} />

      {view.kind === "list" ? (
        <>
          <section aria-labelledby="catalogo-administrable" className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="catalogo-administrable"
                className="text-xl font-semibold text-content"
              >
                Catálogo administrable
              </h2>
              <p className="text-sm text-muted">
                Distingue la ficha del título de sus ofertas comerciales por
                plataforma.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <form
                role="search"
                className="flex items-center gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  updateFilter("q", search.trim());
                }}
              >
                <SearchField
                  label="Buscar videojuego por título o desarrollador"
                  placeholder="Título o desarrollador"
                  value={search}
                  onChange={setSearch}
                />
                <Button type="submit" variant="secondary">
                  Buscar
                </Button>
              </form>
              <SelectField
                label="Filtrar por categoría"
                value={filters.categoria}
                onChange={(value) => updateFilter("categoria", value)}
                options={[
                  { value: "", label: "Todas las categorías" },
                  ...(catalogo.data?.categorias ?? []).map((categoria) => ({
                    value: String(categoria.id),
                    label: categoria.nombre,
                  })),
                ]}
              />
              <SelectField
                label="Filtrar por género"
                value={filters.genero}
                onChange={(value) => updateFilter("genero", value)}
                options={[
                  { value: "", label: "Todos los géneros" },
                  ...(catalogo.data?.generos ?? []).map((genero) => ({
                    value: String(genero.id),
                    label: genero.nombre,
                  })),
                ]}
              />
              <SelectField
                label="Filtrar por estado"
                value={filters.activo}
                onChange={(value) => updateFilter("activo", value)}
                options={[
                  { value: "", label: "Todos los estados" },
                  { value: "true", label: "Activos" },
                  { value: "false", label: "Inactivos" },
                ]}
              />
            </div>

            <Failure error={juegos.error} />
            {juegos.isPending ? <p role="status">Cargando videojuegos…</p> : null}
            {juegos.data ? (
              <>
                <p className="text-sm text-muted">
                  {juegos.data.pagination.count} videojuegos
                </p>
                {juegos.data.data.length === 0 ? (
                  <p>No se encontraron videojuegos.</p>
                ) : (
                  <ul className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                    {juegos.data.data.map((juego) => (
                      <AdminVideojuegoCard
                        key={juego.id}
                        juego={juego}
                        categorias={catalogo.data?.categorias ?? []}
                        generos={catalogo.data?.generos ?? []}
                        plataformas={catalogo.data?.plataformas ?? []}
                        onEdit={() => open({ kind: "edit", juego })}
                        onAddOffer={() => open({ kind: "offer", juego })}
                        onEditOffer={(oferta) =>
                          open({ kind: "offer", juego, oferta })
                        }
                      />
                    ))}
                  </ul>
                )}
                <Pagination
                  current={juegos.data.pagination.page}
                  total={juegos.data.pagination.total_pages}
                  onChange={setPage}
                  label="Paginación de videojuegos administrables"
                />
              </>
            ) : null}
          </section>

          <section aria-labelledby="reporte-videojuegos" className="space-y-4">
            <h2
              id="reporte-videojuegos"
              className="text-xl font-semibold text-content"
            >
              Reporte de catálogo
            </h2>

            {report.error ? (
              <p role="alert" className="text-sm text-danger">
                {report.error.message}
              </p>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard
                label="Categorías activas"
                value={resumen?.categorias ?? 0}
                tone="brand"
              />
              <StatCard label="Géneros activos" value={resumen?.generos ?? 0} />
              <StatCard
                label="Plataformas activas"
                value={resumen?.plataformas ?? 0}
              />
            </div>

            <ChartCard
              title="Resumen de ofertas"
              description="Conteo por estado y disponibilidad en la página actual del reporte."
            >
              {report.isLoading ? (
                <p className="text-sm text-muted">Cargando…</p>
              ) : null}
              <div className="h-72 w-full">
                <ResponsiveContainer>
                  <BarChart data={porEstado}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="var(--ui-divider)"
                    />
                    <XAxis dataKey="name" stroke="var(--ui-muted)" fontSize={12} />
                    <YAxis stroke="var(--ui-muted)" fontSize={12} />
                    <Tooltip />
                    <Bar dataKey="value" fill="var(--ui-primary)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard
              title="Ofertas de videojuegos"
              description="Resultados del reporte de videojuegos."
            >
              <TableViewport label="Reporte de ofertas de videojuegos">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-muted">
                    <tr>
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Título</th>
                      <th className="px-3 py-2">Stock</th>
                      <th className="px-3 py-2">Activo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resultados.map((oferta) => (
                      <tr key={oferta.id} className="border-t border-divider">
                        <td className="px-3 py-2 text-secondary-content">
                          #{oferta.id}
                        </td>
                        <td className="px-3 py-2 text-secondary-content">
                          {oferta.videojuego?.titulo ?? "—"}
                        </td>
                        <td className="px-3 py-2 text-secondary-content">
                          {oferta.stock}
                        </td>
                        <td className="px-3 py-2 text-muted">
                          {oferta.videojuego?.activo === false ? "No" : "Sí"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableViewport>
            </ChartCard>
          </section>
        </>
      ) : null}

      {view.kind !== "list" && !catalogo.data ? (
        catalogo.isPending ? (
          <p role="status">Cargando catálogos…</p>
        ) : (
          <p role="alert" className="text-sm text-danger">
            No se pudieron cargar los catálogos necesarios para el formulario.
          </p>
        )
      ) : null}

      {view.kind === "create" && catalogo.data ? (
        <AdminVideojuegoEditor
          categorias={catalogo.data.categorias}
          generos={catalogo.data.generos}
          plataformas={catalogo.data.plataformas}
          estados={catalogo.data.estados}
          done={juegoGuardado}
          cancel={backToList}
        />
      ) : null}

      {view.kind === "edit" && catalogo.data ? (
        <AdminVideojuegoEditor
          juego={view.juego}
          categorias={catalogo.data.categorias}
          generos={catalogo.data.generos}
          plataformas={catalogo.data.plataformas}
          estados={catalogo.data.estados}
          done={juegoGuardado}
          cancel={backToList}
        />
      ) : null}

      {view.kind === "offer" && catalogo.data ? (
        <AdminOfertaEditor
          videojuego={view.juego}
          oferta={view.oferta}
          plataformas={catalogo.data.plataformas}
          estados={catalogo.data.estados}
          done={ofertaGuardada}
          cancel={backToList}
        />
      ) : null}
    </div>
  );
}
