import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';

import { routes } from '@/app/routes';

import { ApiError, registrarUsuario } from '../api/registro';
import { useAuth } from '../AuthContext';
import type { RegistroFieldErrors, RegistroPayload } from '../types';

type FormState = RegistroPayload;

const EMPTY: FormState = {
  first_name: '',
  last_name: '',
  username: '',
  email: '',
  telefono: '',
  password: '',
  password_confirm: '',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ClientErrors = RegistroFieldErrors;

function validateClient(form: FormState): ClientErrors {
  const errores: ClientErrors = {};

  if (!form.first_name.trim()) errores.first_name = ['El nombre es obligatorio.'];
  if (!form.last_name.trim()) errores.last_name = ['El apellido es obligatorio.'];
  if (!form.username.trim()) errores.username = ['El usuario es obligatorio.'];
  if (!form.email.trim()) {
    errores.email = ['El correo es obligatorio.'];
  } else if (!EMAIL_RE.test(form.email)) {
    errores.email = ['Ingresá un correo válido.'];
  }
  if (!form.password) {
    errores.password = ['La contraseña es obligatoria.'];
  } else if (form.password.length < 8) {
    errores.password = ['La contraseña debe tener al menos 8 caracteres.'];
  }
  if (!form.password_confirm) {
    errores.password_confirm = ['Confirmá la contraseña.'];
  } else if (form.password !== form.password_confirm) {
    errores.password_confirm = ['Las contraseñas no coinciden.'];
  }

  return errores;
}

function normalizarDetalles(details: unknown): RegistroFieldErrors {
  if (!details || typeof details !== 'object') return {};
  const out: RegistroFieldErrors = {};
  for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
    if (Array.isArray(value) && value.every((v) => typeof v === 'string')) {
      out[key as keyof RegistroPayload] = value as string[];
    } else if (typeof value === 'string') {
      out[key as keyof RegistroPayload] = [value];
    }
  }
  return out;
}

export function RegistroPage() {
  const navigate = useNavigate();
  const { user, setSession } = useAuth();
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errores, setErrores] = useState<ClientErrors>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Si ya hay sesión, redirigir al perfil (criterio de aceptación).
  if (user) {
    return <Navigate to={routes.perfil} replace />;
  }

  function setCampo<K extends keyof FormState>(campo: K, valor: FormState[K]) {
    setForm((prev) => ({ ...prev, [campo]: valor }));
    setErrores((prev) => ({ ...prev, [campo]: undefined }));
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
      const sesion = await registrarUsuario(form);
      // AJUSTE: si tu AuthContext expone `login(user, token)` en vez de
      // `setSession`, reemplazá esta línea por:
      //   login(sesion.usuario, sesion.token);
      setSession(sesion);
      navigate(routes.catalog, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const detalles = normalizarDetalles(err.details);
        if (Object.keys(detalles).length > 0) {
          setErrores(detalles);
        } else {
          setErrorGeneral(err.message);
        }
      } else {
        setErrorGeneral(
          err instanceof Error
            ? err.message
            : 'Error de red al crear la cuenta. Reintentá.',
        );
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md items-center px-4 py-10">
      <div className="w-full space-y-6 rounded-xl border border-control bg-surface p-8 shadow-lg">
        <header className="space-y-1 text-center">
          <h1 className="text-2xl font-bold text-content">Crear cuenta</h1>
          <p className="text-sm text-muted">
            Unite a Arcakane Zone y empezá tu colección.
          </p>
        </header>

        {errorGeneral && (
          <div
            role="alert"
            className="rounded-md bg-danger-tint p-3 text-sm text-danger"
          >
            {errorGeneral}
          </div>
        )}

        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo
              id="first_name"
              placeholder="Ana"
              label="Nombre"
              value={form.first_name}
              onChange={(v) => setCampo('first_name', v)}
              errores={errores.first_name}
              autoComplete="given-name"
            />
            <Campo
              id="last_name"
              placeholder="Torres"
              label="Apellido"
              value={form.last_name}
              onChange={(v) => setCampo('last_name', v)}
              errores={errores.last_name}
              autoComplete="family-name"
            />
          </div>

          <Campo
            id="username"
            placeholder="ana.torres"
            label="Usuario"
            value={form.username}
            onChange={(v) => setCampo('username', v)}
            errores={errores.username}
            autoComplete="username"
          />
          <Campo
            id="email"
            placeholder="ana@ejemplo.com"
            label="Correo electrónico"
            type="email"
            value={form.email}
            onChange={(v) => setCampo('email', v)}
            errores={errores.email}
            autoComplete="email"
          />
          <Campo
            id="telefono"
            placeholder="+57 300 000 0000"
            label="Teléfono"
            type="tel"
            value={form.telefono}
            onChange={(v) => setCampo('telefono', v)}
            errores={errores.telefono}
            autoComplete="tel"
            opcional
          />
          <Campo
            id="password"
            placeholder="Mínimo 8 caracteres"
            label="Contraseña"
            type="password"
            value={form.password}
            onChange={(v) => setCampo('password', v)}
            errores={errores.password}
            autoComplete="new-password"
          />
          <Campo
            id="password_confirm"
            placeholder="Repite la contraseña"
            label="Confirmar contraseña"
            type="password"
            value={form.password_confirm}
            onChange={(v) => setCampo('password_confirm', v)}
            errores={errores.password_confirm}
            autoComplete="new-password"
          />

          <button
            type="submit"
            disabled={enviando}
            className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-on-primary transition hover:bg-primary-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-60"
          >
            {enviando ? 'Creando cuenta…' : 'Registrarme'}
          </button>
        </form>

        <p className="text-center text-sm text-muted">
          ¿Ya tienes cuenta?{' '}
          <Link
            to={routes.login}
            className="font-semibold text-primary underline-offset-2 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            Inicia sesión
          </Link>
        </p>
      </div>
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
  type?: 'text' | 'email' | 'tel' | 'password';
  autoComplete?: string;
  opcional?: boolean;
}

function Campo({
  id,
  label,
  placeholder,
  value,
  onChange,
  errores,
  type = 'text',
  autoComplete,
  opcional = false,
}: CampoProps) {
  const invalido = Boolean(errores && errores.length > 0);
  const errorId = `${id}-error`;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-secondary-content">
        {label}
        {opcional && <span className="ml-1 text-muted">(opcional)</span>}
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
        className={`w-full rounded-lg border bg-elevated px-3 py-2 text-secondary-content placeholder:text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
          invalido ? 'border-danger' : 'border-control'
        }`}
      />
      {invalido && (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {errores!.join(' ')}
        </p>
      )}
    </div>
  );
}