import { Button } from "../../../components/ui/Button";
import { usePreferences } from "../PreferencesContext";

/** Aviso no modal de consentimiento; solo aparece hasta tomar una decisión. */
export function ConsentBanner() {
  const { consent, decidirConsentimiento } = usePreferences();

  if (consent !== null) return null;

  return (
    <section
      aria-label="Preferencias de privacidad"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-elevated px-4 py-4 shadow-2xl shadow-black/40 backdrop-blur-xl"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm leading-relaxed text-secondary-content">
          Puedes aceptar o rechazar las métricas anónimas del sitio. Tu elección
          se guarda en este navegador.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => decidirConsentimiento("denied")}
          >
            Rechazar
          </Button>
          <Button size="sm" onClick={() => decidirConsentimiento("granted")}>
            Aceptar métricas
          </Button>
        </div>
      </div>
    </section>
  );
}
