import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { routes } from "../../../app/routes";
import { formatPrice } from "../../../lib/format";
import { authPaths } from "../../auth/paths";
import { useCart } from "../../cart";
import { getPublishedOffers, getStartingPrice } from "../catalog";
import { alFallarPortada } from "../cover";
import type { Product } from "../types";
import { WishlistButton } from "../../wishlist/components/WishlistButton";

interface VideojuegoCardProps {
  product: Product;
}

export function VideojuegoCard({ product }: VideojuegoCardProps) {
  const { addItem } = useCart();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const [agregando, setAgregando] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const startingPrice = getStartingPrice(product);
  const primaryOffer = getPublishedOffers(product).find((offer) => offer.stock > 0);
  const plataforma = getPublishedOffers(product)[0]?.platform ?? product.category.name;

  async function handleAdd() {
    if (!primaryOffer || agregando) return;
    setAgregando(true);
    setFeedback(null);
    try {
      const result = await addItem(primaryOffer.id, 1);
      if (result.ok) {
        setFeedback("Añadido al carrito.");
      } else if (result.kind === "unauthorized") {
        navigate(authPaths.login, { state: { from: routes.home } });
      } else if (result.kind === "validation") {
        setFeedback(result.errors[0] ?? "No se pudo añadir al carrito.");
      } else {
        setFeedback(result.message);
      }
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message : "No se pudo añadir al carrito.",
      );
    } finally {
      setAgregando(false);
    }
  }

  return (
    <motion.article
      className="flex h-full flex-col rounded-2xl border border-white/10 bg-ink-900/70 p-3 transition duration-300 hover:border-brand-400/50 hover:bg-ink-800/80 motion-reduce:transition-none"
      whileHover={reduce ? undefined : { y: -4 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
    >
      <Link
        to={routes.productDetail(product.id)}
        aria-label={`Ver detalle de ${product.title}`}
        className="group flex flex-1 flex-col"
      >
        <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-ink-800">
          {product.cover ? (
            <img
              src={product.cover}
              alt={`Portada de ${product.title}`}
              loading="lazy"
              onError={alFallarPortada}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105 motion-reduce:transition-none"
            />
          ) : (
            <div
              aria-hidden="true"
              className="h-full w-full bg-gradient-to-br from-brand-500/40 via-ink-800 to-aqua-500/30"
            />
          )}
        </div>

        <div className="flex flex-1 flex-col px-1 pb-1 pt-3">
          <p className="text-[11px] font-medium uppercase tracking-wider text-brand-300">
            {plataforma} · {product.genre.name}
          </p>
          <h3 className="mt-1 line-clamp-2 text-sm font-bold text-white">
            {product.title}
          </h3>
          <p className="mt-auto pt-3 text-base font-extrabold text-white">
            {startingPrice === null ? "Sin precio" : formatPrice(startingPrice)}
          </p>
        </div>
      </Link>

      <div className="mt-3 flex items-center gap-2">
        <motion.button
          type="button"
          onClick={handleAdd}
          disabled={!primaryOffer || agregando}
          whileTap={reduce || !primaryOffer || agregando ? undefined : { scale: 0.98 }}
          aria-label={`Agregar ${product.title} al carrito`}
          className="w-full flex-1 rounded-lg bg-brand-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-brand-400 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
        >
          {agregando ? "Agregando…" : "Agregar"}
        </motion.button>
        <WishlistButton productId={product.id} productTitle={product.title} />
      </div>
      <AnimatePresence>
        {feedback ? (
          <motion.p
            role="status"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="mt-2 text-[11px] text-brand-200"
          >
            {feedback}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </motion.article>
  );
}