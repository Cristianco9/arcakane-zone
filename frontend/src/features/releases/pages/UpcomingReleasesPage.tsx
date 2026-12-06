import { useMemo } from "react";
import { LoadingFallback } from "../../../app/LoadingFallback";
import { routes } from "../../../app/routes";
import { PageHeader } from "../../../components/layout/PageHeader";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { SectionHeading } from "../../../components/ui/SectionHeading";
import { useCatalogProducts } from "../../catalog/api";
import { FeaturedRelease } from "../components/FeaturedRelease";
import { ReleaseCard } from "../components/ReleaseCard";
import { classifyReleases } from "../releases";

export function UpcomingReleasesPage() {
  const catalog = useCatalogProducts();
  const grupos = useMemo(
    () => classifyReleases(catalog.data ?? []),
    [catalog.data],
  );
  const [destacado, ...restantes] = grupos.proximos;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <PageHeader
        eyebrow="Calendario"
        title="Próximos lanzamientos"
        description="Descubre los títulos que están por llegar a Arkane Zone y cuándo se estrenan."
      />

      {catalog.isPending ? (
        <LoadingFallback />
      ) : catalog.isError ? (
        <EmptyState
          title="No se pudieron cargar los lanzamientos"
          description="Revisa tu conexión e inténtalo de nuevo."
          action={
            <Button variant="secondary" onClick={() => void catalog.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : !destacado ? (
        <EmptyState
          title="No hay próximos lanzamientos"
          description="Por ahora todos los títulos del catálogo ya están disponibles. Vuelve pronto para ver novedades."
          action={<ButtonLink to={routes.catalog}>Explorar el catálogo</ButtonLink>}
        />
      ) : (
        <>
          <section aria-label="Lanzamiento más cercano">
            <FeaturedRelease release={destacado} />
          </section>

          {restantes.length > 0 ? (
            <section aria-label="Más lanzamientos" className="mt-12">
              <SectionHeading
                eyebrow="En camino"
                title="Más lanzamientos"
                description="Ordenados del más cercano al más lejano."
              />
              <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {restantes.map((release) => (
                  <li key={release.product.id}>
                    <ReleaseCard release={release} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      {!catalog.isPending && !catalog.isError && grupos.lanzados.length > 0 ? (
        <section aria-label="Ya disponibles" className="mt-12">
          <SectionHeading
            eyebrow="Ya en tienda"
            title="Ya disponibles"
            description="Títulos recientes que ya puedes explorar en el catálogo."
            action={
              <ButtonLink to={routes.products} variant="secondary" size="sm">
                Ver todos
              </ButtonLink>
            }
          />
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {grupos.lanzados.slice(0, 4).map((release) => (
              <li key={release.product.id}>
                <ReleaseCard release={release} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
