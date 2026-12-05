import { useEffect, useState } from 'react';

import { ApiError, getVideojuegoDetalle } from './api';
import type { VideojuegoDetalle } from './types';

export type EstadoDetalle =
  | 'idle'
  | 'loading'
  | 'success'
  | 'error'
  | 'notfound';

interface Resultado {
  data: VideojuegoDetalle | null;
  estado: EstadoDetalle;
  error: string | null;
  recargar: () => void;
}

function esIdValido(id: number | undefined): id is number {
  return id !== undefined && Number.isFinite(id);
}

export function useProductDetail(id: number | undefined): Resultado {
  const idValido = esIdValido(id);
  const [data, setData] = useState<VideojuegoDetalle | null>(null);
  const [estado, setEstado] = useState<EstadoDetalle>(
    idValido ? 'loading' : 'notfound',
  );
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [ultimoId, setUltimoId] = useState(id);

  // Al cambiar de videojuego se reinicia el estado durante el renderizado.
  // Así evitamos un setState síncrono dentro de un efecto.
  if (ultimoId !== id) {
    setUltimoId(id);
    setData(null);
    setError(null);
    setEstado(idValido ? 'loading' : 'notfound');
  }

  useEffect(() => {
    if (id === undefined || Number.isNaN(id)) return;

    const ctrl = new AbortController();

    getVideojuegoDetalle(id, ctrl.signal)
      .then((detalle) => {
        setData(detalle);
        setEstado('success');
      })
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        if (e instanceof ApiError && e.status === 404) {
          setEstado('notfound');
          setData(null);
          return;
        }
        setEstado('error');
        setError(
          e instanceof Error ? e.message : 'Error de red al cargar el videojuego',
        );
      });

    return () => ctrl.abort();
  }, [id, tick]);

  function recargar() {
    setError(null);
    setEstado('loading');
    setTick((n) => n + 1);
  }

  return { data, estado, error, recargar };
}
