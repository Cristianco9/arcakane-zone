import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { routes } from "../../../app/routes";
import { ArrowRightIcon } from "../../../components/icons";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { formatPrice } from "../../../lib/format";
import { authPaths } from "../../auth/paths";
import { useCart } from "../../cart";
import { getPublishedOffers, getStartingPrice } from "../catalog";
import type { Product } from "../types";

interface HeroDestacadoProps {
  products: readonly Product[];
}

export function HeroDestacado({ products }: HeroDestacadoProps) {
  const [selectedId, setSelectedId] = useState<string>(products[0]?.id ?? "");
  const [feedback, setFeedback] = useState<string | null>(null);
  const { addItem } = useCart();
  const navigate = useNavigate();

  if (products.length === 0) return null;

  const hero = products.find((p) => p.id === selectedId) ?? products[0];
  if (!hero) return null;

  const startingPrice = getStartingPrice(hero);
  const primaryOffer = getPublishedOffers(hero)[0];

  async function handleComprar() {
    if (!primaryOffer) return;
    const result = await addItem(primaryOffer.id, 1);
    if (result.ok) {
      setFeedback("Añadido al carrito.");
      window.setTimeout(() => setFeedback(null), 2500);
    } else if (result.kind === "unauthorized") {
      navigate(authPaths.login, { state: { from: routes.home } });
    } else if (result.kind === "validation") {
      setFeedback(result.errors[0] ?? "No se pudo añadir al carrito.");
    }
  }

  return (
    <section
      aria-labelledby="hero-heading"
      className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"
    >
      <div className="min-w-0 overflow-hidden rounded-3xl border border-divider bg-surface">
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-supporting sm:aspect-[2/1]">
          {hero.cover ? (
            <img
              src={hero.cover}
              alt={`Portada de ${hero.title}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="h-full w-full bg-supporting"
            />
          )}
        </div>
        <div className="p-5 sm:p-7">
          <Badge tone="brand" className="mb-3">Lanzamiento</Badge>
          <h2
            id="hero-heading"
            className="wrap-anywhere text-2xl font-bold tracking-tight text-content sm:text-3xl"
          >
            {hero.title}
          </h2>
          <p className="mt-2 max-w-xl wrap-anywhere text-sm leading-relaxed text-secondary-content sm:text-base">
            {hero.description}
          </p>
          <div className="mt-4 flex flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Button variant="commerce" className="w-full sm:w-auto" onClick={handleComprar} disabled={!primaryOffer}>
              Comprar ahora
              {startingPrice !== null ? ` · ${formatPrice(startingPrice)}` : ""}
            </Button>
            <Link
              to={routes.productDetail(hero.id)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-control bg-subtle sm:w-auto px-4 py-2.5 text-sm font-semibold text-secondary-content transition hover:border-primary hover:bg-hover motion-reduce:transition-none"
            >
              Ver detalles del juego
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
          {feedback ? (
            <p role="status" className="mt-3 text-sm text-primary">
              {feedback}
            </p>
          ) : null}
        </div>
      </div>

      <aside
        aria-label="Más lanzamientos destacados"
        className="rounded-3xl border border-divider bg-surface p-2"
      >
        <ul className="flex flex-col gap-1">
          {products.slice(0, 4).map((p) => {
            const selected = p.id === hero.id;
            const platform = getPublishedOffers(p)[0]?.platform ?? p.category.name;
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  aria-pressed={selected}
                  className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left transition motion-reduce:transition-none ${
                    selected
                      ? "bg-primary-tint text-content"
                      : "text-secondary-content hover:bg-subtle"
                  }`}
                >
                  <span className="relative h-14 w-12 shrink-0 overflow-hidden rounded-lg bg-supporting">
                    {p.cover ? (
                      <img
                        src={p.cover}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="block h-full w-full bg-supporting"
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {p.title}
                    </span>
                    <span className="block text-xs text-muted">{platform}</span>
                  </span>
                  {selected && <span aria-hidden="true" className="text-primary">✓</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
    </section>
  );
}