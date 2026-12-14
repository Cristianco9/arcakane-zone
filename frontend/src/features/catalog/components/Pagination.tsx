import { cn } from "../../../lib/cn";

interface PaginationProps {
  label?: string;
  current: number;
  total: number;
  onChange: (page: number) => void;
}

function buildPages(current: number, total: number): Array<number | "…"> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | "…"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("…");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("…");
  pages.push(total);
  return pages;
}

export function Pagination({ current, total, onChange, label = "Paginación del catálogo" }: PaginationProps) {
  if (total <= 1) return null;
  const pages = buildPages(current, total);

  return (
    <nav aria-label={label} className="mt-8 flex justify-center">
      <ul className="flex flex-wrap items-center gap-1">
        <li>
          <button
            type="button"
            onClick={() => onChange(current - 1)}
            disabled={current <= 1}
            aria-label="Página anterior"
            className="rounded-lg border border-divider px-3 py-2 text-sm text-secondary-content hover:bg-subtle disabled:opacity-40 disabled:hover:bg-transparent"
          >
            ←
          </button>
        </li>
        {pages.map((p, idx) =>
          p === "…" ? (
            <li key={`gap-${idx}`} aria-hidden="true" className="px-2 text-muted">
              …
            </li>
          ) : (
            <li key={p}>
              <button
                type="button"
                onClick={() => onChange(p)}
                aria-current={p === current ? "page" : undefined}
                aria-label={`Ir a la página ${p}`}
                className={cn(
                  "min-w-9 rounded-lg border px-3 py-2 text-sm font-semibold transition motion-reduce:transition-none",
                  p === current
                    ? "border-primary bg-primary-tint text-primary"
                    : "border-divider text-secondary-content hover:bg-subtle",
                )}
              >
                {p}
              </button>
            </li>
          ),
        )}
        <li>
          <button
            type="button"
            onClick={() => onChange(current + 1)}
            disabled={current >= total}
            aria-label="Página siguiente"
            className="rounded-lg border border-divider px-3 py-2 text-sm text-secondary-content hover:bg-subtle disabled:opacity-40 disabled:hover:bg-transparent"
          >
            →
          </button>
        </li>
      </ul>
    </nav>
  );
}
