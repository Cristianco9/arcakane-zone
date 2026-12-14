import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ProductDetailPage } from './ProductDetailPage';
import type { VideojuegoDetalle } from '../types';
import { PreferencesProvider } from '../../preferences';
import { WishlistProvider } from '../../wishlist/WishlistContext';

const addItemMock = vi.fn();
const items: { offerId: string; quantity: number }[] = [];
vi.mock('@/features/cart/CartContext', () => ({
  useCart: () => ({ addItem: addItemMock, cart: { items }, isLoading: false }),
}));

const getDetalleMock = vi.fn();
vi.mock('../api', () => ({
  ApiError: class ApiError extends Error {
    status: number;
    constructor(msg: string, status: number) {
      super(msg);
      this.status = status;
    }
  },
  getVideojuegoDetalle: (...args: unknown[]) => getDetalleMock(...args),
}));

function renderPagina(id = '7') {
  return render(
    <PreferencesProvider>
      <WishlistProvider>
        <MemoryRouter initialEntries={[`/catalogo/${id}`]}>
          <Routes>
            <Route path="/catalogo/:id" element={<ProductDetailPage />} />
            <Route path="/carrito" element={<div>Carrito destino</div>} />
          </Routes>
        </MemoryRouter>
      </WishlistProvider>
    </PreferencesProvider>,
  );
}

const DETALLE: VideojuegoDetalle = {
  id: 7,
  titulo: 'Chrono Forge',
  descripcion: 'Un RPG de viajes en el tiempo.',
  imagen_url: '/covers/reales/1004750.jpg',
  fecha_lanzamiento: '2024-05-10',
  clasificacion_edad: { codigo: '12', nombre: 'PEGI 12' },
  categorias: [{ id: 1, nombre: 'Aventura' }],
  generos: [{ id: 2, nombre: 'RPG' }],
  desarrolladoras: [{ id: 3, nombre: 'Chrono Studio' }],
  distribuidoras: [],
  idiomas: [],
  ofertas: [
    {
      id: 10,
      sku: 'AZ-0007-001',
      precio_vigente: '139900.00',
      stock: 12,
      plataforma: { id: 1, nombre: 'PC' },
      estado_publicacion: 'publicado',
    },
    {
      id: 11,
      sku: 'AZ-0007-002',
      precio_vigente: '159900.00',
      stock: 0,
      plataforma: { id: 2, nombre: 'PS5' },
      estado_publicacion: 'publicado',
    },
    {
      id: 12,
      sku: 'AZ-0007-003',
      precio_vigente: '149900.00',
      stock: 3,
      plataforma: { id: 3, nombre: 'Xbox Series X' },
      estado_publicacion: 'publicado',
    },
  ],
};

beforeEach(() => {
  items.length = 0;
  localStorage.clear();
  addItemMock.mockReset().mockResolvedValue({ ok: true, cart: { items } });
  getDetalleMock.mockReset();
});

describe('ProductDetailPage (WF-03)', () => {
  it('muestra título, precio y stock inicial', async () => {
    getDetalleMock.mockResolvedValue(DETALLE);
    renderPagina();

    expect(await screen.findByRole('heading', { name: 'Chrono Forge' })).toBeInTheDocument();
    expect(screen.getByText('En stock (12 disponibles)')).toBeInTheDocument();
    expect(screen.getByText('PEGI 12')).toBeInTheDocument();
    expect(screen.getByText('Aventura')).toBeInTheDocument();
    expect(screen.getByText('RPG')).toBeInTheDocument();
    expect(screen.getByText('Chrono Studio')).toBeInTheDocument();
  });

  it('cambiar de plataforma actualiza precio y stock sin recargar', async () => {
    getDetalleMock.mockResolvedValue(DETALLE);
    const user = userEvent.setup();
    renderPagina();

    await screen.findByRole('heading', { name: 'Chrono Forge' });
    expect(getDetalleMock).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('radio', { name: /Xbox Series X/i }));
    expect(screen.getByText('¡Pocas unidades! (3 disponibles)')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /PC/i }));
    expect(screen.getByText('En stock (12 disponibles)')).toBeInTheDocument();

    // Sin recargar: el fetch de detalle se llamó una sola vez.
    expect(getDetalleMock).toHaveBeenCalledTimes(1);
  });

  it('deshabilita botones cuando la oferta seleccionada está sin stock', async () => {
    getDetalleMock.mockResolvedValue({
      ...DETALLE,
      ofertas: [DETALLE.ofertas[1]], // solo PS5 sin stock
    });
    renderPagina();

    await screen.findByRole('heading', { name: 'Chrono Forge' });
    expect(screen.getByText('Sin stock')).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Cantidad' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Aumentar cantidad' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Añadir al carrito/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Comprar ahora/i })).toBeDisabled();
  });

  it('agregar al carrito llama a la API y queda en la misma página', async () => {
    getDetalleMock.mockResolvedValue(DETALLE);
    const user = userEvent.setup();
    renderPagina();

    await screen.findByRole('heading', { name: 'Chrono Forge' });
    expect(screen.getByRole('button', { name: 'Disminuir cantidad' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Aumentar cantidad' }));
    await user.click(screen.getByRole('button', { name: 'Aumentar cantidad' }));
    await user.click(screen.getByRole('button', { name: 'Disminuir cantidad' }));
    await user.click(screen.getByRole('button', { name: /Añadir al carrito/i }));

    await waitFor(() =>
      expect(addItemMock).toHaveBeenCalledWith({ ofertaId: 10, cantidad: 2 }),
    );
    expect(screen.queryByText('Carrito destino')).not.toBeInTheDocument();
  });

  it('comprar ahora agrega y navega al carrito', async () => {
    items.push({ offerId: '10', quantity: 8 });
    getDetalleMock.mockResolvedValue(DETALLE);
    const user = userEvent.setup();
    renderPagina();

    await screen.findByRole('heading', { name: 'Chrono Forge' });
    const campo = screen.getByRole('spinbutton', { name: 'Cantidad' });
    await user.clear(campo);
    await user.type(campo, '4');
    expect(campo).toHaveAttribute('max', '4');
    expect(screen.getByRole('button', { name: 'Aumentar cantidad' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /Comprar ahora/i }));

    await waitFor(() =>
      expect(addItemMock).toHaveBeenCalledWith({ ofertaId: 10, cantidad: 4 }),
    );
    expect(await screen.findByText('Carrito destino')).toBeInTheDocument();
  });

  it.each(['', '0', '-1', '1.5', '13', 'abc'])('impide comprar con la cantidad «%s»', async (valor) => {
    getDetalleMock.mockResolvedValue(DETALLE);
    const user = userEvent.setup();
    renderPagina();
    const campo = await screen.findByRole('spinbutton', { name: 'Cantidad' });
    await user.clear(campo);
    if (valor) await user.type(campo, valor);
    expect(campo).toHaveAccessibleDescription('Introduce un número entero entre 1 y 12.');
    expect(campo).toBeInvalid();
    expect(screen.getByRole('button', { name: 'Aumentar cantidad' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Comprar ahora/i })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /Añadir al carrito/i }));
    expect(addItemMock).not.toHaveBeenCalled();
  });

  it('actualiza el stock tras un rechazo del carrito y permite corregir la cantidad', async () => {
    const oferta = DETALLE.ofertas[0];
    getDetalleMock.mockResolvedValueOnce(DETALLE).mockResolvedValue({
      ...DETALLE, ofertas: [{ ...oferta, stock: 1 }],
    });
    addItemMock.mockResolvedValueOnce({ ok: false, kind: 'validation', errors: ['Stock insuficiente'] });
    const user = userEvent.setup();
    renderPagina();
    await user.click(await screen.findByRole('button', { name: 'Aumentar cantidad' }));
    await user.click(screen.getByRole('button', { name: /Comprar ahora/i }));
    expect(await screen.findByText('Stock insuficiente')).toBeInTheDocument();
    expect(await screen.findByText('¡Pocas unidades! (1 disponible)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Comprar ahora/i })).toBeDisabled();
    const campo = screen.getByRole('spinbutton', { name: 'Cantidad' });
    await user.clear(campo);
    await user.type(campo, '1');
    await user.click(screen.getByRole('button', { name: /Comprar ahora/i }));
    expect(await screen.findByText('Carrito destino')).toBeInTheDocument();
    expect(addItemMock).toHaveBeenLastCalledWith({ ofertaId: 10, cantidad: 1 });
  });

  it('muestra estado no encontrado con 404', async () => {
    const { ApiError } = await import('../api');
    getDetalleMock.mockRejectedValue(new ApiError('No existe', 404));
    renderPagina();

    expect(
      await screen.findByRole('heading', { name: 'Videojuego no encontrado' }),
    ).toBeInTheDocument();
  });

  it('muestra estado de error de red', async () => {
    getDetalleMock.mockRejectedValue(new Error('Network down'));
    renderPagina();

    expect(
      await screen.findByRole('heading', { name: /No se pudo cargar/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Network down')).toBeInTheDocument();
  });

  it('muestra mensaje junto al panel si el carrito falla', async () => {
    getDetalleMock.mockResolvedValue(DETALLE);
    addItemMock.mockRejectedValueOnce(new Error('Stock insuficiente'));
    const user = userEvent.setup();
    renderPagina();

    await screen.findByRole('heading', { name: 'Chrono Forge' });
    await user.click(screen.getByRole('button', { name: /Añadir al carrito/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Stock insuficiente');
  });

  it('agrega y quita el título de favoritos desde el detalle', async () => {
    getDetalleMock.mockResolvedValue(DETALLE);
    const user = userEvent.setup();
    renderPagina();

    await screen.findByRole('heading', { name: 'Chrono Forge' });
    const agregar = screen.getByRole('button', {
      name: 'Agregar Chrono Forge a favoritos',
    });
    expect(agregar).toHaveAttribute('aria-pressed', 'false');

    await user.click(agregar);

    expect(
      screen.getByRole('button', { name: 'Quitar Chrono Forge de favoritos' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });
});
