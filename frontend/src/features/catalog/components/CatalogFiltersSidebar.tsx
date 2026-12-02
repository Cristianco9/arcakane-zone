import { useEffect, useState } from "react";
import { cn } from "../../../lib/cn";
import { ALL_FILTER } from "../catalog";
import type { CatalogCategory, CatalogFilters, CatalogGenre } from "../types";

interface CatalogFiltersSidebarProps {
  categories: readonly CatalogCategory[];
  genres: readonly CatalogGenre[];
  platforms: readonly string[];
  current: Pick<CatalogFilters, "categoria" | "genero" | "plataforma">;
  onApply: (next: Pick<CatalogFilters, "categoria" | "genero" | "plataforma">) => void;
  onClear: () => void;
}

type Group = {
  key: "categoria" | "genero" | "plataforma";
  label: string;
  options: readonly { value: string; label: string }[];
  value: string;
  setValue: (value: string) => void;
};

function FilterGroup({ label, options, value, onChange }: {
  label: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  const groupId = label.toLowerCase().replace(/\s+/g, "-");
  return (
    <fieldset className="border-0 p-0">
      <legend className="mb-2 text-xs font-bold uppercase tracking-widest text-slate-400">
        {label}
      </legend>
      <ul className="space-y-1">
        {options.map((option) => {
          const id = `${groupId}-${option.value}`;
          const selected = value === option.value;
          return (
            <li key={option.value}>
              <label
                htmlFor={id}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition motion-reduce:transition-none",
                  selected
                    ? "bg-brand-500/10 text-brand-100"
                    : "text-slate-300 hover:bg-white/5",
                )}
              >
                <input
                  id={id}
                  type="radio"
                  name={groupId}
                  value={option.value}
                  checked={selected}
                  onChange={() => onChange(option.value)}
                  className="h-4 w-4 accent-brand-500"
                />
                <span>{option.label}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

export function CatalogFiltersSidebar({
  categories,
  genres,
  platforms,
  current,
  onApply,
  onClear,
}: CatalogFiltersSidebarProps) {
  const [draftCategoria, setDraftCategoria] = useState(current.categoria);
  const [draftGenero, setDraftGenero] = useState(current.genero);
  const [draftPlataforma, setDraftPlataforma] = useState(current.plataforma);

  useEffect(() => {
    setDraftCategoria(current.categoria);
    setDraftGenero(current.genero);
    setDraftPlataforma(current.plataforma);
  }, [current.categoria, current.genero, current.plataforma]);

  const groups: Group[] = [
    {
      key: "categoria",
      label: "Categoría",
      value: draftCategoria,
      setValue: setDraftCategoria,
      options: [
        { value: ALL_FILTER, label: "Todas" },
        ...categories.map((c) => ({ value: c.id, label: c.name })),
      ],
    },
    {
      key: "genero",
      label: "Género",
      value: draftGenero,
      setValue: setDraftGenero,
      options: [
        { value: ALL_FILTER, label: "Todos" },
        ...genres.map((g) => ({ value: g.id, label: g.name })),
      ],
    },
    {
      key: "plataforma",
      label: "Plataforma",
      value: draftPlataforma,
      setValue: setDraftPlataforma,
      options: [
        { value: ALL_FILTER, label: "Todas" },
        ...platforms.map((p) => ({ value: p, label: p })),
      ],
    },
  ];

  return (
    <aside aria-label="Filtros del catálogo" className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-white">Filtros</h2>
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-semibold text-slate-400 hover:text-brand-200"
        >
          Limpiar filtros
        </button>
      </div>
      {groups.map((g) => (
        <FilterGroup
          key={g.key}
          label={g.label}
          options={g.options}
          value={g.value}
          onChange={g.setValue}
        />
      ))}
      <button
        type="button"
        onClick={() =>
          onApply({
            categoria: draftCategoria,
            genero: draftGenero,
            plataforma: draftPlataforma,
          })
        }
        className="w-full rounded-xl bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-400"
      >
        Aplicar filtros
      </button>
      <p className="text-[11px] leading-relaxed text-slate-500">
        Nota: la API hoy acepta un solo valor por filtro. La selección múltiple
        queda registrada como mejora de backend.
      </p>
    </aside>
  );
}