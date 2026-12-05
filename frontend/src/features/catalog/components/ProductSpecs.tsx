interface Props {
  fechaLanzamiento: string | null;
  generos: string | null;
  desarrolladora: string | null;
}

function Fila({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-800 py-2 last:border-b-0">
      <dt className="text-slate-400">{label}</dt>
      <dd className="text-right text-slate-200">{value}</dd>
    </div>
  );
}

export function ProductSpecs({ fechaLanzamiento, generos, desarrolladora }: Props) {
  const filas = [
    fechaLanzamiento && { label: 'Lanzamiento', value: fechaLanzamiento },
    generos && { label: 'Género', value: generos },
    desarrolladora && { label: 'Desarrollador', value: desarrolladora },
  ].filter((f): f is { label: string; value: string } => Boolean(f));

  if (filas.length === 0) return null;

  return (
    <section aria-labelledby="specs-heading">
      <h2 id="specs-heading" className="text-xl font-semibold text-white">
        Requisitos y detalles
      </h2>
      <dl className="mt-3 rounded-xl border border-slate-700 p-4 text-sm">
        {filas.map((f) => (
          <Fila key={f.label} label={f.label} value={f.value} />
        ))}
      </dl>
    </section>
  );
}