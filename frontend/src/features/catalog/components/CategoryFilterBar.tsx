import { cn } from "../../../lib/cn";
import { ALL_FILTER } from "../catalog";
import type { CatalogCategory } from "../types";

interface CategoryFilterBarProps {
  categories: readonly CatalogCategory[];
  selectedId: string;
  counts: Record<string, number>;
  onChange: (categoryId: string) => void;
}

export function CategoryFilterBar({
  categories,
  selectedId,
  counts,
  onChange,
}: CategoryFilterBarProps) {
  const options = [
    { id: ALL_FILTER, label: "Todas", count: Object.values(counts).reduce((sum, n) => sum + n, 0) },
    ...categories.map((category) => ({
      id: category.id,
      label: category.name,
      count: counts[category.id] ?? 0,
    })),
  ];

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por categoría">
      {options.map((option) => {
        const isSelected = selectedId === option.id;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onChange(option.id)}
            className={cn(
              "rounded-full border px-4 py-2 text-sm font-medium transition motion-reduce:transition-none",
              isSelected
                ? "border-primary bg-primary-tint text-primary underline underline-offset-4"
                : "border-divider bg-subtle text-muted hover:border-divider hover:text-content",
            )}
          >
            {option.label}
            <span className="ml-2 text-xs text-muted">{option.count}</span>
          </button>
        );
      })}
    </div>
  );
}
