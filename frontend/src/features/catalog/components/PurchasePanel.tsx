import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { routes } from '@/app/routes';
import { formatPrice } from '@/lib/format';

import type { Oferta, VideojuegoDetalle } from '../types';
import { PlatformSelector } from './PlatformSelector';
import { StockIndicator } from './StockIndicator';

interface Props {
  videojuego: VideojuegoDetalle;
  children: ReactNode;
  /**
   * Debe llamar a `POST /api/v1/carrito/items/`.
   * Lo inyecta la página (normalmente desde `useCart().addItem`).
   */
  onAdd: (oferta: Oferta) => Promise<void>;
}

export function PurchasePanel({ videojuego, onAdd, children }: Props) {
  const navigate = useNavigate();
  const reduce = useReducedMotion();

  const [ofertaSel, setOfertaSel] = useState<Oferta | null>(
    () => videojuego.ofertas[0] ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [agregado, setAgregado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const precioFormateado = useMemo(() => {
    if (!ofertaSel) return null;
    const n = Number(ofertaSel.precio_vigente);
    return Number.isFinite(n) ? formatPrice(n) : null;
  }, [ofertaSel]);

  const sinStock = !ofertaSel || ofertaSel.stock <= 0;
  const deshabilitado = sinStock || enviando;
  const tap = reduce || deshabilitado ? undefined : { scale: 0.98 };

  async function handleAdd(irAlCarrito: boolean) {
    if (!ofertaSel) return;
    setEnviando(true);
    setError(null);
    setAgregado(false);
    try {
      await onAdd(ofertaSel);
      if (irAlCarrito) navigate(routes.cart);
      else setAgregado(true);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'No se pudo agregar al carrito',
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <aside className="space-y-4 rounded-xl border border-slate-700 bg-slate-900/60 p-6">
      {children}
      <div>
        <span className="mb-2 block text-xs uppercase tracking-wide text-slate-400">
          Plataforma
        </span>
        <PlatformSelector
          ofertas={videojuego.ofertas}
          seleccionadaId={ofertaSel?.id ?? null}
          onChange={(oferta) => {
            setOfertaSel(oferta);
            setAgregado(false);
            setError(null);
          }}
        />
      </div>

      <div>
        <span className="text-xs uppercase tracking-wide text-slate-400">
          Precio
        </span>
        <div className="mt-1 text-3xl font-bold text-white">
          {precioFormateado ?? '—'}
        </div>
      </div>

      {ofertaSel && <StockIndicator stock={ofertaSel.stock} />}

      {agregado && <p role="status" className="text-sm text-emerald-300">Producto añadido al carrito.</p>}

      <AnimatePresence>
        {error && (
          <motion.div
            role="alert"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="rounded-md bg-rose-500/10 p-3 text-sm text-rose-300"
          >
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid gap-2">
        <motion.button
          type="button"
          disabled={deshabilitado}
          whileTap={tap}
          onClick={() => handleAdd(false)}
          className="rounded-lg bg-accent-500 px-4 py-3 font-semibold text-white transition hover:bg-accent-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-300 active:bg-accent-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {enviando ? 'Añadiendo…' : 'Añadir al carrito'}
        </motion.button>
        <motion.button
          type="button"
          disabled={deshabilitado}
          whileTap={tap}
          onClick={() => handleAdd(true)}
          className="rounded-lg border border-accent-300 px-4 py-3 font-semibold text-accent-300 transition hover:bg-accent-500/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-300 active:bg-accent-500/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Comprar ahora
        </motion.button>
      </div>
    </aside>
  );
}