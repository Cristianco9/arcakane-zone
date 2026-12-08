import { Button } from "../../../components/ui/Button";
import { usePreferences } from "../PreferencesContext";

/** Aviso no modal de consentimiento; solo aparece hasta tomar una decisión. */
export function ConsentBanner() {
  const { consent, decidirConsentimiento } = usePreferences();

  if (consent !== null) return null;

  return (
    <section
      aria-label="Preferencias de privacidad"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink-950/95 px-4 py-4 shadow-2xl shadow-black/40 backdrop-blur-xl"
    >
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
          Usamos un identificador anónimo en tu navegador para medir el uso del
          sitio. Puedes aceptarlo o rechazarlo, y cambiarlo después desde tu
          perfil.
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
