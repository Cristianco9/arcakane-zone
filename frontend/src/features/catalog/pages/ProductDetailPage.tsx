import { useEffect } from 'react';
import { useParams } from 'react-router-dom';

import { useCart } from '@/features/cart/CartContext';
import { usePreferences } from '@/features/preferences';
import { WishlistButton } from '@/features/wishlist/components/WishlistButton';

import { ProductGallery } from '../components/ProductGallery';
import { ProductSpecs } from '../components/ProductSpecs';
import { PurchasePanel } from '../components/PurchasePanel';
import type { Oferta } from '../types';
import { useProductDetail } from '../useProductDetail';

function formatearFecha(iso: string | null): string | null {
  if (!iso) return null;
  const fecha = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime())) return iso;
  return fecha.toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const idNumerico = id !== undefined ? Number(id) : undefined;
  const { data, estado, error, recargar } = useProductDetail(
    Number.isFinite(idNumerico) ? idNumerico : undefined,
  );
  const cart = useCart();
  const { registrarVisita } = usePreferences();

  // Alimenta "Vistos recientemente" solo con fichas cargadas correctamente.
  useEffect(() => {
    if (data) registrarVisita(String(data.id));
  }, [data, registrarVisita]);

  async function handleAdd(oferta: Oferta, cantidad: number) {
    const resultado = await cart.addItem({ ofertaId: oferta.id, cantidad });
    if (resultado.ok) return;

    if (resultado.kind === 'unauthorized') {
      throw new Error('Inicia sesión para agregar productos al carrito.');
    }
    if (resultado.kind === 'validation') {
      recargar();
      throw new Error(resultado.errors[0] ?? 'No se pudo agregar el producto al carrito.');
    }
    throw new Error(resultado.message);
  }

  if ((estado === 'loading' && !data) || estado === 'idle') {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10" aria-busy="true">
        <p className="text-secondary-content">Cargando videojuego…</p>
      </main>
    );
  }

  if (estado === 'notfound') {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-content">Videojuego no encontrado</h1>
        <p className="mt-2 text-muted">
          El título no existe o ya no está disponible.
        </p>
      </main>
    );
  }

  if (estado === 'error' || !data) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center" role="alert">
        <h1 className="text-xl font-bold text-danger">
          No se pudo cargar el videojuego
        </h1>
        <p className="mt-2 text-muted">{error ?? 'Error desconocido'}</p>
        <button
          type="button"
          onClick={recargar}
          className="mt-6 rounded-lg border border-primary px-4 py-2 text-primary hover:bg-primary-tint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          Reintentar
        </button>
      </main>
    );
  }

  const generos = data.generos.map((g) => g.nombre).join(', ') || null;
  const desarrolladora = data.desarrolladoras.map(({ nombre }) => nombre).join(', ') || data.desarrollador || null;
  const lanzamiento = formatearFecha(data.fecha_lanzamiento);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
          <ProductGallery videojuego={data} />
        </div>

        <div className="space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <PurchasePanel
            key={data.id}
            videojuego={data}
            onAdd={handleAdd}
            items={cart.cart.items}
            actualizando={estado === 'loading' || cart.isLoading}
          >
            <header className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h1 className="text-3xl font-bold text-content">{data.titulo}</h1>
                <WishlistButton
                  productId={String(data.id)}
                  productTitle={data.titulo}
                  withLabel
                />
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                {data.clasificacion_edad && (
                  <span className="rounded bg-supporting px-2 py-1 text-secondary-content">
                    {data.clasificacion_edad.nombre}
                  </span>
                )}
                {data.categorias.map((c) => (
                  <span
                    key={c.id}
                    className="rounded bg-supporting px-2 py-1 text-secondary-content"
                  >
                    {c.nombre}
                  </span>
                ))}
              </div>
            </header>
          </PurchasePanel>

        </div>

        <div className="space-y-6 lg:col-start-1 lg:row-start-2">
          <section aria-labelledby="acerca-heading">
            <h2 id="acerca-heading" className="text-xl font-semibold text-content">
              Acerca del juego
            </h2>
            <p className="mt-2 whitespace-pre-line text-secondary-content">
              {data.descripcion || 'Sin descripción disponible.'}
            </p>
          </section>

          <ProductSpecs
            fechaLanzamiento={lanzamiento}
            generos={generos}
            desarrolladora={desarrolladora}
          />
        </div>
      </div>
    </main>
  );
}
