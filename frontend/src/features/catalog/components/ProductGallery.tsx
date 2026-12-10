import { useMemo, useState } from 'react';

import { alFallarPortada, COVER_FALLBACK, coverUrl } from '../cover';
import type { VideojuegoDetalle } from '../types';

const PLACEHOLDER = COVER_FALLBACK;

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

  // La selección se asocia al id del videojuego: al abrir otra ficha se
  // vuelve automáticamente a la imagen principal sin un efecto con setState.
  const [seleccion, setSeleccion] = useState({ id: videojuego.id, indice: 0 });

  if (imagenes.length === 0) {
    return (
      <div
        className="flex aspect-video w-full items-center justify-center rounded-xl bg-slate-800 text-sm text-slate-400"
        aria-label="Sin imágenes disponibles"
      >
        Sin imágenes disponibles
      </div>
    );
  }

  const activa =
    seleccion.id === videojuego.id
      ? Math.min(seleccion.indice, imagenes.length - 1)
      : 0;
  const principal = imagenes[activa] ?? imagenes[0];

  return (
    <div className="space-y-3">
      <img
        src={principal}
        alt={`Portada de ${videojuego.titulo}`}
        className="aspect-video w-full rounded-xl bg-slate-800 object-contain"
        key={principal}
        onError={alFallarPortada}
      />

      {imagenes.length > 1 && (
        <div
          className="grid grid-cols-4 gap-2"
          role="group"
          aria-label="Miniaturas"
        >
          {imagenes.map((url, i) => {
            const seleccionada = i === activa;
            return (
              <button
                key={`${url}-${i}`}
                type="button"
                onClick={() => setSeleccion({ id: videojuego.id, indice: i })}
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
                  onError={alFallarPortada}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}