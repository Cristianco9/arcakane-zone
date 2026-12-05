import { SelectField } from "../../../components/ui/Fields";

interface CatalogToolbarProps {
  count: number;
  ordering: string;
  orderingOptions: readonly { value: string; label: string }[];
  onOrderingChange: (value: string) => void;
}

export function CatalogToolbar({
  count,
  ordering,
  orderingOptions,
  onOrderingChange,
}: CatalogToolbarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-slate-400" aria-live="polite">
        <span className="font-semibold text-white">{count}</span>{" "}
        {count === 1 ? "resultado" : "resultados"}
      </p>
      <SelectField
        label="Ordenar por"
        value={ordering}
        options={orderingOptions}
        onChange={onOrderingChange}
        className="w-full sm:w-56"
      />
    </div>
  );
}