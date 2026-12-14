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
import { useEscaparate } from "../useHomeData";

function CardGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {children}
    </div>
  );
}

export function HomePage() {
  const escaparate = useEscaparate();

  if (escaparate.isPending) {
    return <LoadingFallback />;
  }

  if (escaparate.isError) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <EmptyState
          title="No se pudo cargar el catálogo"
          description="Inténtalo de nuevo en unos instantes. Los datos se leen desde la API."
        />
      </div>
    );
  }

  const { destacados, novedades } = escaparate.data;
  const heroProducts = destacados.length ? destacados : novedades;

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
          {novedades.length > 0 ? (
            <CardGrid>
              {novedades.slice(0, 5).map((p) => (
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
          title="Destacados"
          description="Selección según ventas y disponibilidad."
          action={
            <ButtonLink to={routes.catalog} variant="secondary" size="sm">
              Ver todo
            </ButtonLink>
          }
        />
        <h2 id="mas-vendidos-heading" className="sr-only">Destacados</h2>
        <div className="mt-6">
          {destacados.length > 0 ? (
            <CardGrid>
              {destacados.slice(0, 5).map((p) => (
                <VideojuegoCard key={p.id} product={p} />
              ))}
            </CardGrid>
          ) : (
            <EmptyState
              title="Sin destacados por ahora"
              description="Estamos reuniendo los datos. Vuelve pronto."
            />
          )}
        </div>
      </section>

      <RecentlyViewedSection />
    </div>
  );
}