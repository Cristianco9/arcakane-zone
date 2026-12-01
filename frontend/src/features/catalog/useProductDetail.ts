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

export function useProductDetail(id: number | undefined): Resultado {
  const [data, setData] = useState<VideojuegoDetalle | null>(null);
  const [estado, setEstado] = useState<EstadoDetalle>('idle');
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (id === undefined || Number.isNaN(id)) {
      setEstado('idle');
      setData(null);
      setError(null);
      return;
    }

    const ctrl = new AbortController();
    setEstado('loading');
    setError(null);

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

  return { data, estado, error, recargar: () => setTick((n) => n + 1) };
}