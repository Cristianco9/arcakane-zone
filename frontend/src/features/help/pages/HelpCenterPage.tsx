import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { routes } from "../../../app/routes";
import { ArrowRightIcon, CloseIcon, SearchIcon } from "../../../components/icons";
import { PageHeader } from "../../../components/layout/PageHeader";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { cn } from "../../../lib/cn";
import { FaqAccordion } from "../components/FaqAccordion";
import {
  HELP_CATEGORIES,
  HELP_QUESTIONS,
  type HelpCategoryId,
} from "../content";

type CategoryFilter = HelpCategoryId | "todas";

const ALL_CATEGORIES = "todas" as const;

const categoryLabels = new Map(HELP_CATEGORIES.map((category) => [category.id, category.label]));

const QUICK_LINKS = [
  {
    label: "Explorar catálogo",
    description: "Filtra por categoría, género y plataforma.",
    to: routes.catalog,
  },
  {
    label: "Ver productos",
    description: "Conoce los títulos y sus plataformas disponibles.",
    to: routes.products,
  },
  {
    label: "Ir al carrito",
    description: "Revisa tus juegos, cantidades y totales.",
    to: routes.cart,
  },
  {
    label: "Iniciar sesión",
    description: "Accede a tu cuenta y al carrito.",
    to: routes.login,
  },
  {
    label: "Mi perfil",
    description: "Consulta tus datos y cierra sesión.",
    to: routes.perfil,
  },
] as const;

/** Compara textos sin distinguir mayúsculas ni tildes. */
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

interface CategoryButtonProps {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}

function CategoryButton({ active, onClick, children }: CategoryButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-sm font-medium transition motion-reduce:transition-none",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300",
        active
          ? "border-brand-400/60 bg-brand-500/15 text-brand-100"
          : "border-white/10 bg-white/5 text-slate-300 hover:border-brand-300/50 hover:bg-white/10 hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

export function HelpCenterPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>(ALL_CATEGORIES);
  const normalizedQuery = normalize(query);

  const results = useMemo(() => {
    return HELP_QUESTIONS.filter((item) => {
      if (category !== ALL_CATEGORIES && item.category !== category) return false;
      if (!normalizedQuery) return true;

      const searchable = normalize(
        [
          item.question,
          item.answer,
          categoryLabels.get(item.category) ?? "",
          ...(item.keywords ?? []),
        ].join(" "),
      );
      return searchable.includes(normalizedQuery);
    });
  }, [category, normalizedQuery]);

  const groups = useMemo(
    () =>
      HELP_CATEGORIES.map((group) => ({
        ...group,
        questions: results.filter((question) => question.category === group.id),
      })).filter((group) => group.questions.length > 0),
    [results],
  );

  const hasFilters = normalizedQuery.length > 0 || category !== ALL_CATEGORIES;
  const total = results.length;
  const resultLabel =
    total === 1 ? "1 pregunta encontrada" : `${total} preguntas encontradas`;
  const trimmedQuery = query.trim();
  const emptyDescription = trimmedQuery
    ? `No encontramos preguntas para “${trimmedQuery}”${
        category !== ALL_CATEGORIES
          ? ` en ${categoryLabels.get(category) ?? "esta categoría"}`
          : ""
      }. Prueba con otra palabra o limpia los filtros.`
    : "No hay preguntas para la categoría seleccionada. Limpia los filtros para ver todo el contenido.";

  function clearFilters() {
    setQuery("");
    setCategory(ALL_CATEGORIES);
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="Centro de ayuda"
        title="Preguntas frecuentes"
        description="Encuentra respuestas sobre tu cuenta, el catálogo, el carrito, los pedidos y la seguridad de Arkane Zone."
      />

      <section
        aria-labelledby="help-filters-title"
        className="rounded-2xl border border-white/10 bg-ink-950/60 p-5 shadow-lg shadow-black/20 sm:p-6"
      >
        <h2 id="help-filters-title" className="text-lg font-bold text-white">
          Busca una respuesta
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Filtra por palabra o por categoría. La búsqueda se hace en tu navegador.
        </p>

        <div className="mt-4">
          <label
            htmlFor="help-search"
            className="block text-sm font-semibold text-slate-200"
          >
            Buscar en las preguntas frecuentes
          </label>
          <div className="relative mt-2">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="help-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Ej. carrito, stock, contraseña…"
              autoComplete="off"
              className="w-full rounded-xl border border-white/10 bg-ink-900/80 py-2.5 pl-9 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-brand-400/70 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Limpiar búsqueda"
                title="Limpiar búsqueda"
                className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            ) : null}
          </div>
        </div>

        <div
          role="group"
          aria-label="Filtrar por categoría"
          className="mt-4 flex flex-wrap gap-2"
        >
          <CategoryButton
            active={category === ALL_CATEGORIES}
            onClick={() => setCategory(ALL_CATEGORIES)}
          >
            Todas
          </CategoryButton>
          {HELP_CATEGORIES.map((item) => (
            <CategoryButton
              key={item.id}
              active={category === item.id}
              onClick={() => setCategory(item.id)}
            >
              {item.label}
            </CategoryButton>
          ))}
        </div>
      </section>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p role="status" aria-live="polite" className="text-sm text-slate-400">
          {resultLabel}
        </p>
        {hasFilters ? (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Limpiar filtros
          </Button>
        ) : null}
      </div>

      {groups.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="Sin resultados"
            description={emptyDescription}
            action={<Button onClick={clearFilters}>Limpiar filtros</Button>}
          />
        </div>
      ) : (
        <div className="mt-6 space-y-10">
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`help-category-${group.id}`}>
              <div className="mb-3">
                <h2
                  id={`help-category-${group.id}`}
                  className="text-xl font-bold tracking-tight text-white sm:text-2xl"
                >
                  {group.label}
                </h2>
                <p className="mt-1 text-sm text-slate-400">{group.description}</p>
              </div>
              <FaqAccordion questions={group.questions} />
            </section>
          ))}
        </div>
      )}

      <section
        aria-labelledby="help-links-title"
        className="mt-12 rounded-2xl border border-white/10 bg-ink-950/60 p-5 shadow-lg shadow-black/20 sm:p-6"
      >
        <h2 id="help-links-title" className="text-xl font-bold text-white">
          Enlaces útiles
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Continúa desde la página que necesites.
        </p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {QUICK_LINKS.map((link) => (
            <li key={link.to}>
              <Link
                to={link.to}
                className="group flex h-full items-start justify-between gap-4 rounded-xl border border-white/10 bg-white/5 p-4 transition hover:border-brand-300/60 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
              >
                <span>
                  <span className="block text-sm font-semibold text-white">
                    {link.label}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-slate-400">
                    {link.description}
                  </span>
                </span>
                <ArrowRightIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand-300 transition group-hover:translate-x-0.5 motion-reduce:transition-none" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
