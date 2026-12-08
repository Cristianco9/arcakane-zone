import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { LoadingFallback } from "../../../app/LoadingFallback";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/layout/PageHeader";
import { usePreferences } from "../../preferences";
import {
  ALL_FILTER,
  ORDERING_OPTIONS,
  buildFiltersSearchParams,
  parseFilters,
} from "../catalog";
import { CatalogFiltersSidebar } from "../components/CatalogFiltersSidebar";
import { CatalogToolbar } from "../components/CatalogToolbar";
import { Pagination } from "../components/Pagination";
import { VideojuegoCard } from "../components/VideojuegoCard";
import { useCatalogFilterOptions, useCatalogProductsFiltered } from "../useCatalogList";
import type { CatalogFilters } from "../types";

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const filters = parseFilters(searchParams);
  const { context, guardarFiltros, registrarBusqueda } = usePreferences();
  const restaurado = useRef(false);

  const options = useCatalogFilterOptions();
  const list = useCatalogProductsFiltered(filters);

  // Recupera los filtros guardados solo si la URL no trae ninguno.
  useEffect(() => {
    if (restaurado.current) return;
    restaurado.current = true;
    if (searchParams.toString() === "" && context.filtros) {
      setSearchParams(
        buildFiltersSearchParams({ ...context.filtros, page: 1 }),
        { replace: true },
      );
    }
  }, [context.filtros, searchParams, setSearchParams]);

  // Mantiene el contexto al día con lo que el usuario está viendo.
  useEffect(() => {
    guardarFiltros({
      q: filters.q,
      categoria: filters.categoria,
      genero: filters.genero,
      plataforma: filters.plataforma,
      ordering: filters.ordering,
    });
    if (filters.q.trim()) registrarBusqueda(filters.q);
  }, [
    filters.q,
    filters.categoria,
    filters.genero,
    filters.plataforma,
    filters.ordering,
    guardarFiltros,
    registrarBusqueda,
  ]);

  function updateFilters(next: Partial<CatalogFilters>) {
    const merged: CatalogFilters = { ...filters, ...next };
    if (!("page" in next)) merged.page = 1;
    setSearchParams(buildFiltersSearchParams(merged), { replace: true });
  }

  if (options.isPending || list.isPending) {
    return <LoadingFallback />;
  }

  if (options.isError || list.isError) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          title="No se pudo cargar el catálogo"
          description="Inténtalo de nuevo en unos instantes. Los datos se leen desde la API."
        />
      </div>
    );
  }

  const filterOptions = options.data ?? { categories: [], genres: [], platforms: [] };
  const { products, pagination } = list.data ?? {
    products: [],
    pagination: {
      count: 0,
      page: 1,
      page_size: 12,
      total_pages: 1,
      next: null,
      previous: null,
    },
  };

  const activeFilters =
    filters.categoria !== ALL_FILTER ||
    filters.genero !== ALL_FILTER ||
    filters.plataforma !== ALL_FILTER;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <PageHeader
        eyebrow="Catálogo"
        title={filters.q ? `Resultados para “${filters.q}”` : "Explora el catálogo"}
        description="Filtra por categoría, género y plataforma; ordena el listado y navega entre páginas."
      />

      {context.busquedas.length > 0 ? (
        <div
          role="group"
          aria-label="Búsquedas recientes"
          className="mt-6 flex flex-wrap items-center gap-2"
        >
          <span className="text-xs font-bold uppercase tracking-widest text-slate-500">
            Búsquedas recientes
          </span>
          {context.busquedas.map((termino) => (
            <button
              key={termino}
              type="button"
              onClick={() => updateFilters({ q: termino })}
              className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-slate-300 transition hover:border-brand-300/50 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
            >
              {termino}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,240px)_minmax(0,1fr)]">
        <div className="rounded-2xl border border-white/10 bg-ink-900/60 p-4">
          <CatalogFiltersSidebar
            categories={filterOptions.categories}
            genres={filterOptions.genres}
            platforms={filterOptions.platformOptions ?? filterOptions.platforms}
            current={{
              categoria: filters.categoria,
              genero: filters.genero,
              plataforma: filters.plataforma,
            }}
            onApply={(next) => updateFilters(next)}
            onClear={() =>
              updateFilters({
                categoria: ALL_FILTER,
                genero: ALL_FILTER,
                plataforma: ALL_FILTER,
                q: "",
              })
            }
          />
        </div>

        <section aria-label="Listado del catálogo">
          <CatalogToolbar
            count={pagination.count}
            ordering={filters.ordering}
            orderingOptions={ORDERING_OPTIONS}
            onOrderingChange={(value) => updateFilters({ ordering: value })}
          />

          <div className="mt-6">
            {products.length > 0 ? (
              <>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {products.map((product) => (
                    <VideojuegoCard key={product.id} product={product} />
                  ))}
                </div>
                <Pagination
                  current={pagination.page}
                  total={pagination.total_pages}
                  onChange={(page) => updateFilters({ page })}
                />
              </>
            ) : (
              <EmptyState
                title="Sin resultados"
                description={
                  activeFilters || filters.q
                    ? "Ningún título coincide con los filtros aplicados. Prueba a ampliarlos."
                    : "Todavía no hay títulos publicados en el catálogo."
                }
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}