import { useEffect, useMemo, useState } from 'react';

import { coverUrl } from '../cover';
import type { VideojuegoDetalle } from '../types';

const PLACEHOLDER = '/covers/catalog-placeholder.svg';

interface Props {
  videojuego: VideojuegoDetalle;
}

export function ProductGallery({ videojuego }: Props) {
  const imagenes = useMemo(() => {
    const lista = [
      videojuego.imagen_url,
      ...(videojuego.miniaturas ?? []),
    ].filter((url): url is string => Boolean(url));
    return lista.map((url) => coverUrl(url) || PLACEHOLDER);
  }, [videojuego.imagen_url, videojuego.miniaturas]);

  const [activa, setActiva] = useState(0);

  // Si cambian las imágenes (otra ficha), volver a la principal.
  useEffect(() => {
    setActiva(0);
  }, [videojuego.id]);

  if (imagenes.length === 0) {
    return (
      <div
        className="flex aspect-[3/4] w-full items-center justify-center rounded-xl bg-slate-800 text-sm text-slate-400"
        aria-label="Sin imágenes disponibles"
      >
        Sin imágenes disponibles
      </div>
    );
  }

  const principal = imagenes[activa] ?? imagenes[0];

  return (
    <div className="space-y-3">
      <img
        src={principal}
        alt={`Portada de ${videojuego.titulo}`}
        className="aspect-[3/4] w-full rounded-xl bg-slate-800 object-cover"
        onError={(e) => {
          e.currentTarget.src = PLACEHOLDER;
        }}
      />

      {imagenes.length > 1 && (
        <div
          className="grid grid-cols-4 gap-2"
          role="list"
          aria-label="Miniaturas"
        >
          {imagenes.slice(0, 4).map((url, i) => {
            const seleccionada = i === activa;
            return (
              <button
                key={`${url}-${i}`}
                type="button"
                role="listitem"
                onClick={() => setActiva(i)}
                aria-label={`Ver imagen ${i + 1} de ${videojuego.titulo}`}
                aria-pressed={seleccionada}
                className={`aspect-square overflow-hidden rounded-lg border-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  seleccionada
                    ? 'border-cyan-400'
                    : 'border-transparent hover:border-slate-500'
                }`}
              >
                <img
                  src={url}
                  alt=""
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.src = PLACEHOLDER;
                  }}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}