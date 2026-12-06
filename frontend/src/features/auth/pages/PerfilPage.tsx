import { Link, Navigate, useNavigate } from "react-router-dom";
import { routes } from "@/app/routes";
import { usePreferences } from "@/features/preferences";
import { useAuth } from "../AuthContext";

export function PerfilPage() {
  const { user, logout } = useAuth();
  const { consent, decidirConsentimiento, limpiarContexto } = usePreferences();
  const navigate = useNavigate();

  if (!user) {
    return <Navigate to={routes.login} replace />;
  }

  function handleLogout() {
    logout();
    navigate(routes.home, { replace: true });
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
      <section className="rounded-2xl border border-white/10 bg-ink-900/70 p-6">
        <h1 className="text-2xl font-bold text-white">Mi perfil</h1>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wider text-slate-500">Usuario</dt>
            <dd className="mt-1 text-slate-100">{user.username}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-slate-500">Correo</dt>
            <dd className="mt-1 text-slate-100">{user.email || "—"}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-slate-500">Nombre</dt>
            <dd className="mt-1 text-slate-100">
              {[user.first_name, user.last_name].filter(Boolean).join(" ") || "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-slate-500">Teléfono</dt>
            <dd className="mt-1 text-slate-100">{user.telefono || "—"}</dd>
          </div>
        </dl>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to={routes.catalog}
            className="rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-400"
          >
            Explorar catálogo
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-white/10"
          >
            Cerrar sesión
          </button>
        </div>
      </section>

      <section
        aria-labelledby="privacidad-heading"
        className="mt-6 rounded-2xl border border-white/10 bg-ink-900/70 p-6"
      >
        <h2 id="privacidad-heading" className="text-lg font-bold text-white">
          Privacidad
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Métricas de comportamiento:{" "}
          {consent === "granted"
            ? "aceptadas"
            : consent === "denied"
              ? "rechazadas"
              : "sin decidir"}
          .
          {consent === "granted"
            ? " Se usa un identificador anónimo; no se guardan datos personales."
            : ""}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => decidirConsentimiento("granted")}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-white/10"
          >
            Permitir métricas
          </button>
          <button
            type="button"
            onClick={() => decidirConsentimiento("denied")}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100 hover:bg-white/10"
          >
            Rechazar métricas
          </button>
          <button
            type="button"
            onClick={limpiarContexto}
            className="rounded-xl border border-white/15 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-white/5"
          >
            Borrar contexto guardado
          </button>
        </div>
      </section>
    </main>
  );
}
