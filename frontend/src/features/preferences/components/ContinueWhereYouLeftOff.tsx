import { ButtonLink } from "../../../components/ui/Button";
import { usePreferences } from "../PreferencesContext";

function etiquetaDeRuta(ruta: string): string {
  if (ruta.startsWith("/productos/")) return "la ficha de un juego";
  if (ruta === "/productos") return "la página de productos";
  if (ruta.startsWith("/catalogo")) return "el catálogo";
  return "una sección de la tienda";
}

/** Retoma la última sección pública visitada sin forzar redirecciones. */
export function ContinueWhereYouLeftOff() {
  const { context } = usePreferences();
  const ruta = context.ultimaRuta;
  if (!ruta) return null;
  const etiqueta = etiquetaDeRuta(ruta);

  return (
    <section
      aria-labelledby="continuar-heading"
      className="rounded-2xl border border-primary bg-primary-tint p-5"
    >
      <p
        id="continuar-heading"
        className="text-xs font-bold uppercase tracking-[0.22em] text-primary"
      >
        Continúa donde lo dejaste
      </p>
      <p className="mt-2 text-sm text-secondary-content">
        Tu última sección visitada fue {etiqueta}.
      </p>
      <ButtonLink
        to={ruta}
        size="sm"
        className="mt-4"
        aria-label={`Retomar ${etiqueta}`}
      >
        Retomar
      </ButtonLink>
    </section>
  );
}
