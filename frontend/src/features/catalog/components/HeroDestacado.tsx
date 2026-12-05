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
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-ink-900/70">
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-ink-800">
          {hero.cover ? (
            <img
              src={hero.cover}
              alt={`Portada de ${hero.title}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="h-full w-full bg-gradient-to-br from-brand-500/50 via-ink-800 to-aqua-500/30"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/40 to-transparent"
          />
        </div>
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
          <Badge tone="brand" className="mb-3">Lanzamiento</Badge>
          <h2
            id="hero-heading"
            className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
          >
            {hero.title}
          </h2>
          <p className="mt-2 line-clamp-2 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
            {hero.description}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button variant="commerce" onClick={handleComprar} disabled={!primaryOffer}>
              Comprar ahora
              {startingPrice !== null ? ` · ${formatPrice(startingPrice)}` : ""}
            </Button>
            <Link
              to={routes.productDetail(hero.id)}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:border-brand-300/60 hover:bg-white/10 motion-reduce:transition-none"
            >
              Ver detalles del juego
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          </div>
          {feedback ? (
            <p role="status" className="mt-3 text-sm text-brand-200">
              {feedback}
            </p>
          ) : null}
        </div>
      </div>

      <aside
        aria-label="Más lanzamientos destacados"
        className="rounded-3xl border border-white/10 bg-ink-900/60 p-2"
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
                      ? "bg-brand-500/15 text-white"
                      : "text-slate-300 hover:bg-white/5"
                  }`}
                >
                  <span className="relative h-14 w-12 shrink-0 overflow-hidden rounded-lg bg-ink-800">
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
                        className="block h-full w-full bg-gradient-to-br from-brand-500/40 to-aqua-500/30"
                      />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">
                      {p.title}
                    </span>
                    <span className="block text-xs text-slate-500">{platform}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
    </section>
  );
}