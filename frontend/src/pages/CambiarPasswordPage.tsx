import { useState, type FormEvent } from "react";

import { authApi } from "../api/client";
import { TextField } from "../components/TextField";
import { extraerErroresApi } from "../utils/formErrors";

interface PasswordFormState {
  old_password: string;
  new_password: string;
  new_password_confirm: string;
}

const ESTADO_INICIAL: PasswordFormState = {
  old_password: "",
  new_password: "",
  new_password_confirm: "",
};

export function CambiarPasswordPage() {
  const [form, setForm] = useState<PasswordFormState>(ESTADO_INICIAL);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const actualizar = (campo: keyof PasswordFormState, valor: string) => {
    setForm((anterior) => ({ ...anterior, [campo]: valor }));
    setErrores((anterior) => {
      if (!anterior[campo]) {
        return anterior;
      }
      const siguiente = { ...anterior };
      delete siguiente[campo];
      return siguiente;
    });
    setExito(null);
  };

  const enviar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (guardando) {
      return;
    }

    const erroresCliente: Record<string, string> = {};
    if (!form.old_password) {
      erroresCliente.old_password = "Ingresa tu contraseña actual.";
    }
    if (!form.new_password) {
      erroresCliente.new_password = "Ingresa tu nueva contraseña.";
    } else if (form.new_password.length < 8) {
      erroresCliente.new_password =
        "La nueva contraseña debe tener al menos 8 caracteres.";
    }
    if (form.new_password !== form.new_password_confirm) {
      erroresCliente.new_password_confirm = "Las contraseñas nuevas no coinciden.";
    }
    if (Object.keys(erroresCliente).length > 0) {
      setErrores(erroresCliente);
      setErrorGeneral("Revisa los campos marcados.");
      setExito(null);
      return;
    }

    setGuardando(true);
    setErrores({});
    setErrorGeneral(null);
    setExito(null);

    try {
      await authApi.cambiarPassword(form);
      setForm(ESTADO_INICIAL);
      setExito("Contraseña actualizada correctamente.");
    } catch (error) {
      const { general, campos } = extraerErroresApi(error);
      setErrores(campos);
      setErrorGeneral(general ?? "No se pudo cambiar la contraseña.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
          Cambiar contraseña
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Actualiza la contraseña con la que accedes a tu cuenta.
        </p>
      </header>

      {exito && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          {exito}
        </div>
      )}

      {errorGeneral && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {errorGeneral}
        </div>
      )}

      <form
        noValidate
        onSubmit={(event) => void enviar(event)}
        className="max-w-xl rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl shadow-slate-950/30 sm:p-7"
      >
        <div className="space-y-5">
          <TextField
            label="Contraseña actual"
            name="old_password"
            type="password"
            value={form.old_password}
            onChange={(valor) => actualizar("old_password", valor)}
            autoComplete="current-password"
            required
            error={errores.old_password}
          />
          <TextField
            label="Nueva contraseña"
            name="new_password"
            type="password"
            value={form.new_password}
            onChange={(valor) => actualizar("new_password", valor)}
            autoComplete="new-password"
            required
            helpText="Mínimo 8 caracteres. Evita contraseñas demasiado comunes."
            error={errores.new_password}
          />
          <TextField
            label="Confirmar nueva contraseña"
            name="new_password_confirm"
            type="password"
            value={form.new_password_confirm}
            onChange={(valor) => actualizar("new_password_confirm", valor)}
            autoComplete="new-password"
            required
            error={errores.new_password_confirm}
          />
        </div>

        <div className="mt-7 border-t border-slate-800 pt-5">
          <button
            type="submit"
            disabled={guardando}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {guardando && (
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent"
                aria-hidden="true"
              />
            )}
            {guardando ? "Guardando…" : "Cambiar contraseña"}
          </button>
        </div>
      </form>
    </div>
  );
}
