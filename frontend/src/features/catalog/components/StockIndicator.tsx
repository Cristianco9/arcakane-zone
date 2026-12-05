interface Props {
  stock: number;
  /** Umbral para mostrar "pocas unidades". Por defecto 5. */
  umbralPocas?: number;
}

export function StockIndicator({ stock, umbralPocas = 5 }: Props) {
  if (stock <= 0) {
    return (
      <p
        role="status"
        aria-live="polite"
        className="text-sm font-semibold text-rose-400"
      >
        Sin stock
      </p>
    );
  }

  if (stock < umbralPocas) {
    return (
      <p
        role="status"
        aria-live="polite"
        className="text-sm font-semibold text-amber-400"
      >
        ¡Pocas unidades! ({stock} {stock === 1 ? 'disponible' : 'disponibles'})
      </p>
    );
  }

  return (
    <p
      role="status"
      aria-live="polite"
      className="text-sm font-semibold text-emerald-400"
    >
      En stock ({stock} disponibles)
    </p>
  );
}