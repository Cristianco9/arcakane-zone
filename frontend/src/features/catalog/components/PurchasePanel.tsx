import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { routes } from '@/app/routes';
import type { CartItem } from '@/features/cart/types';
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
  onAdd: (oferta: Oferta, cantidad: number) => Promise<void>;
  items: CartItem[];
  actualizando: boolean;
}

export function PurchasePanel({ videojuego, onAdd, children, items, actualizando }: Props) {
  const navigate = useNavigate();
  const reduce = useReducedMotion();

  const [ofertaId, setOfertaId] = useState(videojuego.ofertas[0]?.id);
  const ofertaSel = videojuego.ofertas.find(({ id }) => id === ofertaId);
  const [entrada, setEntrada] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [agregado, setAgregado] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const precioFormateado = useMemo(() => {
    if (!ofertaSel) return null;
    const n = Number(ofertaSel.precio_vigente);
    return Number.isFinite(n) ? formatPrice(n) : null;
  }, [ofertaSel]);

  const enCarrito = items.find((item) => String(item.offerId) === String(ofertaId))?.quantity ?? 0;
  const disponibles = Math.max(0, (ofertaSel?.stock ?? 0) - enCarrito);
  const cantidad = Number(entrada);
  const valida = /^\d+$/.test(entrada) && Number.isSafeInteger(cantidad)
    && cantidad >= 1 && cantidad <= disponibles;
  const bloqueado = enviando || actualizando || disponibles === 0;
  const deshabilitado = bloqueado || !valida;
  const mostrarValidacion = disponibles > 0 && !valida;
  const tap = reduce || deshabilitado ? undefined : { scale: 0.98 };

  function cambiarCantidad(valor: string) {
    setEntrada(valor);
    setAgregado(false);
    setError(null);
  }

  async function handleAdd(irAlCarrito: boolean) {
    if (!ofertaSel || deshabilitado) return;
    setEnviando(true);
    setError(null);
    setAgregado(false);
    try {
      await onAdd(ofertaSel, cantidad);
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
      <fieldset disabled={enviando || actualizando}>
        <span className="mb-2 block text-xs uppercase tracking-wide text-slate-400">
          Plataforma
        </span>
        <PlatformSelector
          ofertas={videojuego.ofertas}
          seleccionadaId={ofertaSel?.id ?? null}
          onChange={(oferta) => {
            setOfertaId(oferta.id);
            cambiarCantidad('1');
          }}
        />
      </fieldset>

      <div>
        <span className="text-xs uppercase tracking-wide text-slate-400">
          Precio
        </span>
        <div className="mt-1 text-3xl font-bold text-white">
          {precioFormateado ?? '—'}
        </div>
      </div>

      {ofertaSel && <StockIndicator stock={ofertaSel.stock} />}
      {enCarrito > 0 && ofertaSel && (
        <p className="text-sm text-slate-300">
          Ya tienes {enCarrito} en el carrito. Puedes añadir {disponibles} más.
        </p>
      )}
      <div>
        <label htmlFor="cantidad" className="block text-sm font-medium text-white">Cantidad</label>
        <div className="mt-2 flex gap-2">
          <button type="button" aria-label="Disminuir cantidad" disabled={bloqueado || !valida || cantidad <= 1}
            className="size-11 rounded-lg border border-slate-600 disabled:opacity-50"
            onClick={() => cambiarCantidad(String(cantidad - 1))}>−</button>
          <input id="cantidad" type="number" inputMode="numeric" min={1} max={disponibles || undefined} step={1}
            disabled={bloqueado} value={disponibles ? entrada : ''}
            aria-invalid={mostrarValidacion} aria-describedby={mostrarValidacion ? 'cantidad-error' : undefined}
            onChange={(event) => cambiarCantidad(event.target.value)}
            className="w-20 min-w-0 rounded-lg border border-slate-600 bg-slate-900 px-2 text-center text-white" />
          <button type="button" aria-label="Aumentar cantidad" disabled={deshabilitado || cantidad >= disponibles}
            className="size-11 rounded-lg border border-slate-600 disabled:opacity-50"
            onClick={() => cambiarCantidad(String(cantidad + 1))}>+</button>
        </div>
        {mostrarValidacion && (
          <p id="cantidad-error" role="alert" className="mt-2 text-sm text-rose-300">
            Introduce un número entero entre 1 y {disponibles}.
          </p>
        )}
      </div>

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
