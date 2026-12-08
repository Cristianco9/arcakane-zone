import type { ReactNode } from "react";
import { LoadingFallback } from "../../../app/LoadingFallback";
import { routes } from "../../../app/routes";
import { ButtonLink } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { SectionHeading } from "../../../components/ui/SectionHeading";
import {
  ContinueWhereYouLeftOff,
  RecentlyViewedSection,
} from "../../preferences";
import { HeroDestacado } from "../components/HeroDestacado";
import { VideojuegoCard } from "../components/VideojuegoCard";
import { useHeroCandidates, useMasVendidos, useNovedades } from "../useHomeData";

function CardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {children}
    </div>
  );
}

export function HomePage() {
  const novedades = useNovedades();
  const masVendidos = useMasVendidos();
  const heroCandidates = useHeroCandidates();

  if (novedades.isPending || masVendidos.isPending || heroCandidates.isPending) {
    return <LoadingFallback />;
  }

  if (novedades.isError || masVendidos.isError || heroCandidates.isError) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          title="No se pudo cargar el catálogo"
          description="Inténtalo de nuevo en unos instantes. Los datos se leen desde la API."
        />
      </div>
    );
  }

  const heroProducts = heroCandidates.data ?? [];
  const novedadesProducts = novedades.data ?? [];
  const masVendidosProducts = masVendidos.data ?? [];

  if (heroProducts.length === 0) {
    return (
      <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <EmptyState
          title="Aún no hay videojuegos publicados"
          description="Cuando el catálogo tenga títulos disponibles los verás aquí."
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-12 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
      <HeroDestacado products={heroProducts} />

      <ContinueWhereYouLeftOff />

      <section aria-labelledby="novedades-heading">
        <SectionHeading
          eyebrow="Recién llegados"
          title="Novedades"
          description="Los títulos más recientes del catálogo."
          action={
            <ButtonLink to={routes.products} variant="secondary" size="sm">
              Ver todo
            </ButtonLink>
          }
        />
        <h2 id="novedades-heading" className="sr-only">Novedades</h2>
        <div className="mt-6">
          {novedadesProducts.length > 0 ? (
            <CardGrid>
              {novedadesProducts.slice(0, 5).map((p) => (
                <VideojuegoCard key={p.id} product={p} />
              ))}
            </CardGrid>
          ) : (
            <EmptyState
              title="Sin novedades por ahora"
              description="Vuelve pronto para ver los lanzamientos más recientes."
            />
          )}
        </div>
      </section>

      <section aria-labelledby="mas-vendidos-heading">
        <SectionHeading
          eyebrow="Los favoritos"
          title="Más vendidos"
          description="Selección provisional: la API aún no expone un criterio de ventas."
          action={
            <ButtonLink to={routes.catalog} variant="secondary" size="sm">
              Ver todo
            </ButtonLink>
          }
        />
        <h2 id="mas-vendidos-heading" className="sr-only">Más vendidos</h2>
        <div className="mt-6">
          {masVendidosProducts.length > 0 ? (
            <CardGrid>
              {masVendidosProducts.slice(0, 5).map((p) => (
                <VideojuegoCard key={p.id} product={p} />
              ))}
            </CardGrid>
          ) : (
            <EmptyState
              title="Sin datos de ventas por ahora"
              description="Estamos reuniendo los datos. Vuelve pronto."
            />
          )}
        </div>
      </section>

      <RecentlyViewedSection />
    </div>
  );
}