import type { Oferta } from '../types';

interface Props {
  ofertas: Oferta[];
  seleccionadaId: number | null;
  onChange: (oferta: Oferta) => void;
}

export function PlatformSelector({ ofertas, seleccionadaId, onChange }: Props) {
  if (ofertas.length === 0) {
    return (
      <p className="text-sm text-slate-400">
        No hay plataformas disponibles para este título.
      </p>
    );
  }

  return (
    <div role="radiogroup" aria-label="Plataforma" className="space-y-2">
      {ofertas.map((oferta) => {
        const selected = oferta.id === seleccionadaId;
        const agotada = oferta.stock <= 0;
        return (
          <button
            key={oferta.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-disabled={agotada}
            disabled={agotada}
            onClick={() => onChange(oferta)}
            className={`flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:cursor-not-allowed disabled:opacity-50 ${
              selected
                ? 'border-cyan-400 bg-cyan-500/10'
                : 'border-slate-700 hover:border-slate-500'
            }`}
          >
            <span className="font-medium text-white">
              {oferta.plataforma.nombre}
              {agotada && (
                <span className="ml-2 text-xs font-normal text-rose-400">
                  (sin stock)
                </span>
              )}
            </span>
            <span className="text-xs text-slate-400">SKU: {oferta.sku}</span>
          </button>
        );
      })}
    </div>
  );
}