import { Link, useLocation } from "react-router-dom";
import { routes } from "../../../app/routes";

interface LocationState {
  from?: string;
  notice?: string;
}

export function LoginPage() {
  const location = useLocation();
  const state = (location.state ?? {}) as LocationState;

  return (
    <div className="mx-auto w-full max-w-md px-4 py-16 sm:px-6">
      <section className="rounded-2xl border border-white/10 bg-ink-900/70 p-6">
        <h1 className="text-xl font-bold text-white">Iniciar sesión</h1>
        {state.notice ? (
          <p role="status" className="mt-3 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            {state.notice}
          </p>
        ) : null}
        <p className="mt-4 text-sm text-slate-400">
          El formulario de inicio de sesión estará disponible próximamente. Mientras tanto, puedes
          explorar el catálogo como invitado.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to={state.from ?? routes.home}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-white/10"
          >
            Volver
          </Link>
          <Link
            to={routes.home}
            className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-400"
          >
            Ir al inicio
          </Link>
        </div>
      </section>
    </div>
  );
}