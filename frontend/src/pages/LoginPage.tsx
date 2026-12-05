import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthContext";
import { TextField } from "../components/TextField";
import { extraerErroresApi } from "../utils/formErrors";

interface LocationState {
  from?: string;
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destino =
    (location.state as LocationState | null)?.from ?? "/cuenta/perfil";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(destino, { replace: true });
    }
  }, [user, destino, navigate]);

  const enviar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (enviando) {
      return;
    }

    const erroresCliente: Record<string, string> = {};
    if (!username.trim()) {
      erroresCliente.username = "Ingresa tu usuario.";
    }
    if (!password) {
      erroresCliente.password = "Ingresa tu contraseña.";
    }
    if (Object.keys(erroresCliente).length > 0) {
      setErrores(erroresCliente);
      setErrorGeneral("Revisa los campos marcados.");
      return;
    }

    setEnviando(true);
    setErrores({});
    setErrorGeneral(null);

    try {
      await login(username.trim(), password);
      navigate(destino, { replace: true });
    } catch (error) {
      const { general, campos } = extraerErroresApi(error);
      setErrores(campos);
      setErrorGeneral(general ?? "No se pudo iniciar sesión.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
      <div className="w-full max-w-md">
        <Link
          to="/login"
          className="mb-8 flex items-center justify-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          <span
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500 font-bold text-slate-950 shadow-lg shadow-sky-500/20"
            aria-hidden="true"
          >
            AZ
          </span>
          <span className="text-lg font-semibold tracking-wide">
            Arcakane Zone
          </span>
        </Link>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 shadow-2xl shadow-slate-950/50 sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            Iniciar sesión
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Accede para administrar tu perfil y tus pedidos.
          </p>

          {errorGeneral && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
            >
              {errorGeneral}
            </div>
          )}

          <form
            noValidate
            onSubmit={(event) => void enviar(event)}
            className="mt-6 space-y-5"
          >
            <TextField
              label="Usuario"
              name="username"
              value={username}
              onChange={setUsername}
              autoComplete="username"
              placeholder="Tu nombre de usuario"
              required
              error={errores.username}
            />
            <TextField
              label="Contraseña"
              name="password"
              type="password"
              value={password}
              onChange={setPassword}
              autoComplete="current-password"
              placeholder="Tu contraseña"
              required
              error={errores.password}
            />

            <button
              type="submit"
              disabled={enviando}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {enviando && (
                <span
                  className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent"
                  aria-hidden="true"
                />
              )}
              {enviando ? "Ingresando…" : "Ingresar"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
