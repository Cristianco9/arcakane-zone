import { SectionHeading } from "../../../components/ui/SectionHeading";
import { useCatalogProduct } from "../../catalog/api";
import { VideojuegoCard } from "../../catalog/components/VideojuegoCard";
import { usePreferences } from "../PreferencesContext";

function RecienteCard({ id }: { id: string }) {
  const { data } = useCatalogProduct(id);
  if (!data) return null;
  return <VideojuegoCard product={data} />;
}

/** Franja con los últimos videojuegos abiertos, resueltos contra el catálogo. */
export function RecentlyViewedSection() {
  const { context } = usePreferences();
  if (context.recientes.length === 0) return null;

  return (
    <section aria-label="Vistos recientemente">
      <SectionHeading
        eyebrow="Tu historial"
        title="Vistos recientemente"
        description="Los últimos títulos que abriste en este navegador."
      />
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {context.recientes.map((id) => (
          <RecienteCard key={id} id={id} />
        ))}
      </div>
    </section>
  );
}
