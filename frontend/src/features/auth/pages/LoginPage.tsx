import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { routes } from "../../../app/routes";
import { ApiError, iniciarSesion } from "../api/login";
import { useAuth } from "../AuthContext";

interface LocationState {
  from?: string;
  notice?: string;
}

interface FormState {
  username: string;
  password: string;
}

type FieldErrors = Partial<Record<keyof FormState, string[]>>;

const EMPTY: FormState = { username: "", password: "" };

function validateClient(form: FormState): FieldErrors {
  const errores: FieldErrors = {};
  if (!form.username.trim()) {
    errores.username = ["Ingresa tu usuario o correo."];
  }
  if (!form.password) {
    errores.password = ["Ingresa tu contraseña."];
  }
  return errores;
}

function normalizarDetalles(details: unknown): FieldErrors {
  if (!details || typeof details !== "object") return {};
  const out: FieldErrors = {};
  for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
    if (Array.isArray(value) && value.every((v) => typeof v === "string")) {
      out[key as keyof FormState] = value as string[];
    } else if (typeof value === "string") {
      out[key as keyof FormState] = [value];
    }
  }
  return out;
}

function mensajeError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      return err.message || "Usuario o contraseña incorrectos.";
    }
    if (err.status === 429) {
      return (
        err.message ||
        "Demasiados intentos. Espera un momento antes de volver a intentarlo."
      );
    }
    return err.message || "No se pudo iniciar sesión.";
  }
  if (err instanceof Error) return err.message;
  return "Error de red al iniciar sesión. Reintenta.";
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as LocationState;
  const { user, setSession } = useAuth();

  const [form, setForm] = useState<FormState>(EMPTY);
  const [errores, setErrores] = useState<FieldErrors>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  if (user) {
    return <Navigate to={state.from || routes.perfil} replace />;
  }

  function setCampo<K extends keyof FormState>(campo: K, valor: FormState[K]) {
    setForm((prev) => ({ ...prev, [campo]: valor }));
    setErrores((prev) => ({ ...prev, [campo]: undefined }));
    setErrorGeneral(null);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorGeneral(null);

    const cliente = validateClient(form);
    if (Object.keys(cliente).length > 0) {
      setErrores(cliente);
      return;
    }

    setEnviando(true);
    try {
      const sesion = await iniciarSesion({
        username: form.username.trim(),
        password: form.password,
      });
      setSession(sesion);
      navigate(state.from || routes.perfil, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const detalles = normalizarDetalles(err.details);
        if (Object.keys(detalles).length > 0) {
          setErrores(detalles);
        }
        if (Object.keys(detalles).length === 0 || err.status === 401 || err.status === 429) {
          setErrorGeneral(mensajeError(err));
        }
      } else {
        setErrorGeneral(mensajeError(err));
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-[calc(100svh-8rem)] w-full max-w-md items-center px-4 py-10 sm:px-6">
      <section
        aria-labelledby="login-title"
        className="w-full space-y-6 rounded-xl border border-slate-700 bg-slate-900/70 p-8 shadow-lg"
      >
        <header className="space-y-1 text-center">
          <h1 id="login-title" className="text-2xl font-bold text-white">
            Iniciar sesión
          </h1>
          <p className="text-sm text-slate-400">
            Ingresa a tu cuenta para continuar en Arcakane Zone.
          </p>
        </header>

        {state.notice ? (
          <p
            role="status"
            className="rounded-md border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200"
          >
            {state.notice}
          </p>
        ) : null}

        {errorGeneral ? (
          <div
            role="alert"
            className="rounded-md bg-rose-500/10 p-3 text-sm text-rose-300"
          >
            {errorGeneral}
          </div>
        ) : null}

        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <Campo
            id="username"
            placeholder="usuario o correo@ejemplo.com"
            label="Usuario o correo"
            value={form.username}
            onChange={(v) => setCampo("username", v)}
            errores={errores.username}
            autoComplete="username"
          />

          <Campo
            id="password"
            placeholder="Introduce tu contraseña"
            label="Contraseña"
            type="password"
            value={form.password}
            onChange={(v) => setCampo("password", v)}
            errores={errores.password}
            autoComplete="current-password"
          />

          <div className="text-right">
            <Link
              to={routes.forgotPassword}
              className="text-sm font-medium text-cyan-400 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              ¿Olvidaste tu contraseña?
            </Link>
          </div>

          <button
            type="submit"
            disabled={enviando}
            className="w-full rounded-lg bg-cyan-500 px-4 py-3 font-semibold text-slate-950 transition hover:bg-cyan-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {enviando ? "Entrando…" : "Entrar"}
          </button>
        </form>

        <p className="text-center text-sm text-slate-400">
          ¿No tienes cuenta?{" "}
          <Link
            to={routes.registro}
            className="font-semibold text-cyan-400 underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            Regístrate
          </Link>
        </p>
      </section>
    </main>
  );
}

interface CampoProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (valor: string) => void;
  errores?: string[];
  type?: "text" | "password";
  autoComplete?: string;
}

function Campo({
  id,
  label,
  placeholder,
  value,
  onChange,
  errores,
  type = "text",
  autoComplete,
}: CampoProps) {
  const invalido = Boolean(errores && errores.length > 0);
  const errorId = `${id}-error`;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-slate-300">
        {label}
      </label>
      <input
        id={id}
        name={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={invalido}
        aria-describedby={invalido ? errorId : undefined}
        className={`w-full rounded-lg border bg-slate-950 px-3 py-2 text-slate-100 placeholder-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
          invalido ? "border-rose-500" : "border-slate-700"
        }`}
      />
      {invalido ? (
        <p id={errorId} role="alert" className="text-xs text-rose-400">
          {errores!.join(" ")}
        </p>
      ) : null}
    </div>
  );
}
