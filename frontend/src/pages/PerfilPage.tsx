import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

import { authApi, type Usuario } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { Avatar } from "../components/Avatar";
import { TextField } from "../components/TextField";
import { extraerErroresApi } from "../utils/formErrors";
import { TIPOS_IMAGEN_PERMITIDOS, validarFoto } from "../utils/imagen";

interface PerfilFormState {
  first_name: string;
  last_name: string;
  email: string;
  telefono: string;
  direccion: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const IDS_CAMPOS: Record<keyof PerfilFormState, string> = {
  first_name: "campo-first_name",
  last_name: "campo-last_name",
  email: "campo-email",
  telefono: "campo-telefono",
  direccion: "campo-direccion",
};

function formDesdeUsuario(user: Usuario | null): PerfilFormState {
  return {
    first_name: user?.first_name ?? "",
    last_name: user?.last_name ?? "",
    email: user?.email ?? "",
    telefono: user?.telefono ?? "",
    direccion: user?.direccion ?? "",
  };
}

function validarFormulario(valores: PerfilFormState): Record<string, string> {
  const errores: Record<string, string> = {};

  if (!valores.first_name.trim()) {
    errores.first_name = "Ingresa tu nombre.";
  }
  if (!valores.last_name.trim()) {
    errores.last_name = "Ingresa tu apellido.";
  }
  if (!valores.email.trim()) {
    errores.email = "Ingresa tu correo electrónico.";
  } else if (!EMAIL_RE.test(valores.email.trim())) {
    errores.email = "Ingresa un correo electrónico válido.";
  }

  return errores;
}

export function PerfilPage() {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState<PerfilFormState>(() =>
    formDesdeUsuario(user),
  );
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const inputFotoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!fotoPreview) {
      return;
    }
    return () => {
      URL.revokeObjectURL(fotoPreview);
    };
  }, [fotoPreview]);

  const actualizarCampo = (campo: keyof PerfilFormState, valor: string) => {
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

  const seleccionarFoto = (event: ChangeEvent<HTMLInputElement>) => {
    const archivo = event.target.files?.[0];
    if (!archivo) {
      return;
    }

    const error = validarFoto(archivo);
    if (error) {
      setFotoFile(null);
      setFotoPreview(null);
      setErrores((anterior) => ({ ...anterior, foto: error }));
      event.target.value = "";
      return;
    }

    setFotoFile(archivo);
    setFotoPreview(URL.createObjectURL(archivo));
    setErrores((anterior) => {
      if (!anterior.foto) {
        return anterior;
      }
      const siguiente = { ...anterior };
      delete siguiente.foto;
      return siguiente;
    });
    setExito(null);
  };

  const enviar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (guardando) {
      return;
    }

    const erroresCliente = validarFormulario(form);
    if (Object.keys(erroresCliente).length > 0) {
      setErrores(erroresCliente);
      setErrorGeneral("Revisa los campos marcados antes de guardar.");
      setExito(null);
      const primerCampo = Object.keys(erroresCliente)[0] as keyof PerfilFormState;
      document.getElementById(IDS_CAMPOS[primerCampo])?.focus();
      return;
    }

    setGuardando(true);
    setErrores({});
    setErrorGeneral(null);
    setExito(null);

    try {
      const actualizado = await authApi.updatePerfil({
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim(),
        telefono: form.telefono.trim(),
        direccion: form.direccion.trim(),
        ...(fotoFile ? { foto: fotoFile } : {}),
      });
      updateUser(actualizado);
      setForm(formDesdeUsuario(actualizado));
      setFotoFile(null);
      setFotoPreview(null);
      if (inputFotoRef.current) {
        inputFotoRef.current.value = "";
      }
      setExito("Perfil actualizado correctamente.");
    } catch (error) {
      const { general, campos } = extraerErroresApi(error);
      setErrores(campos);
      setErrorGeneral(general ?? "No se pudo actualizar el perfil.");
    } finally {
      setGuardando(false);
    }
  };

  if (!user) {
    return (
      <p className="text-sm text-slate-400" role="status">
        Cargando tu perfil…
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl">
          Mi perfil
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Administra tus datos personales y la foto con la que te identificas.
        </p>
      </header>

      {exito && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          <span aria-hidden="true" className="mt-0.5">
            ✓
          </span>
          <span>{exito}</span>
        </div>
      )}

      {errorGeneral && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          <span aria-hidden="true" className="mt-0.5">
            !
          </span>
          <span>{errorGeneral}</span>
        </div>
      )}

      <form
        noValidate
        onSubmit={(event) => void enviar(event)}
        className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 shadow-xl shadow-slate-950/30 sm:p-7"
      >
        <div className="flex flex-col gap-5 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
          {fotoPreview ? (
            <img
              src={fotoPreview}
              alt="Vista previa de la nueva foto de perfil"
              className="h-24 w-24 shrink-0 rounded-full object-cover ring-2 ring-sky-500/40 sm:h-28 sm:w-28"
            />
          ) : (
            <Avatar user={user} size="xl" />
          )}

          <div className="min-w-0">
            <input
              ref={inputFotoRef}
              id="perfil-foto"
              name="foto"
              type="file"
              accept={TIPOS_IMAGEN_PERMITIDOS.join(",")}
              onChange={seleccionarFoto}
              className="peer sr-only"
              aria-describedby={[
                "perfil-foto-ayuda",
                errores.foto ? "perfil-foto-error" : null,
              ]
                .filter(Boolean)
                .join(" ")}
            />
            <label
              htmlFor="perfil-foto"
              className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-sky-500/60 hover:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-sky-400 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-slate-900"
            >
              Cambiar foto
            </label>
            <p id="perfil-foto-ayuda" className="mt-2 text-xs text-slate-500">
              JPG, PNG o WebP. Tamaño máximo: 2 MB.
            </p>
            {errores.foto && (
              <p id="perfil-foto-error" className="mt-1.5 text-sm text-rose-300">
                {errores.foto}
              </p>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <TextField
            label="Nombre"
            name="first_name"
            value={form.first_name}
            onChange={(valor) => actualizarCampo("first_name", valor)}
            autoComplete="given-name"
            placeholder="Tu nombre"
            required
            error={errores.first_name}
          />
          <TextField
            label="Apellido"
            name="last_name"
            value={form.last_name}
            onChange={(valor) => actualizarCampo("last_name", valor)}
            autoComplete="family-name"
            placeholder="Tu apellido"
            required
            error={errores.last_name}
          />
          <TextField
            label="Correo electrónico"
            name="email"
            type="email"
            value={form.email}
            onChange={(valor) => actualizarCampo("email", valor)}
            autoComplete="email"
            placeholder="tucorreo@ejemplo.com"
            required
            error={errores.email}
          />
          <TextField
            label="Teléfono"
            name="telefono"
            type="tel"
            value={form.telefono}
            onChange={(valor) => actualizarCampo("telefono", valor)}
            autoComplete="tel"
            placeholder="+57 300 000 0000"
            error={errores.telefono}
          />
          <div className="sm:col-span-2">
            <TextField
              label="Dirección"
              name="direccion"
              value={form.direccion}
              onChange={(valor) => actualizarCampo("direccion", valor)}
              autoComplete="street-address"
              placeholder="Calle, número, ciudad"
              error={errores.direccion}
            />
          </div>
        </div>

        <div className="mt-7 flex flex-col-reverse gap-3 border-t border-slate-800 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            Los campos marcados con <span className="text-sky-400">*</span> son
            obligatorios.
          </p>
          <button
            type="submit"
            disabled={guardando}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {guardando && (
              <span
                className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent"
                aria-hidden="true"
              />
            )}
            {guardando ? "Guardando…" : "Guardar cambios"}
          </button>
        </div>
      </form>
    </div>
  );
}
