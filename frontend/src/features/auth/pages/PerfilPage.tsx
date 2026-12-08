import { Link, Navigate, useNavigate } from "react-router-dom";
import { routes } from "@/app/routes";
import { usePreferences } from "@/features/preferences";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";

import { Button } from "@/components/ui/Button";
import { actualizarPerfil, obtenerPerfil } from "../api/perfil";
import { useAuth } from "../AuthContext";
import { Avatar } from "../components/Avatar";
import { TextField } from "../components/TextField";
import type { UsuarioSesion } from "../types";
import { extraerErroresApi, mensajeError } from "../utils/errores";
import { TIPOS_IMAGEN_PERMITIDOS, validarFoto } from "../utils/imagen";

export function PerfilPage() {
  const { user, logout } = useAuth();
  const { consent, decidirConsentimiento, limpiarContexto } = usePreferences();
  const navigate = useNavigate();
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

function formDesdeUsuario(user: UsuarioSesion | null): PerfilFormState {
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
  const { user, token, updateUser } = useAuth();
  const [form, setForm] = useState<PerfilFormState>(() =>
    formDesdeUsuario(user),
  );
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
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

  useEffect(() => {
    const controller = new AbortController();
    let activo = true;

    obtenerPerfil(token, controller.signal)
      .then((perfil) => {
        if (!activo) {
          return;
        }
        updateUser(perfil);
        setForm(formDesdeUsuario(perfil));
        setCargando(false);
      })
      .catch((error) => {
        if (!activo || controller.signal.aborted) {
          return;
        }
        setErrorCarga(mensajeError(error, "No se pudo cargar tu perfil."));
        setCargando(false);
      });

    return () => {
      activo = false;
      controller.abort();
    };
  }, [token, updateUser, intento]);

  function reintentar(): void {
    setCargando(true);
    setErrorCarga(null);
    setIntento((valor) => valor + 1);
  }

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
      const actualizado = await actualizarPerfil(token, {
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
      setErrorGeneral(
        general ??
          (Object.keys(campos).length > 0
            ? "Revisa los campos marcados antes de guardar."
            : "No se pudo actualizar el perfil."),
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Mi perfil
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Administra tus datos personales y la foto con la que te identificas.
        </p>
      </header>

      {cargando && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded-2xl border border-white/10 bg-ink-950/60 px-5 py-6 text-sm text-slate-300"
        >
          <span
            className="h-5 w-5 animate-spin rounded-full border-2 border-brand-300 border-t-transparent"
            aria-hidden="true"
          />
          Cargando tu perfil…
        </div>
      )}

      {!cargando && errorCarga && (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-5 py-4 text-sm text-rose-200"
        >
          <p>{errorCarga}</p>
          <Button type="button" variant="secondary" size="sm" onClick={reintentar}>
            Reintentar
          </Button>
        </div>
      )}

      {!cargando && !errorCarga && (
        <>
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
            className="rounded-2xl border border-white/10 bg-ink-950/60 p-5 shadow-xl shadow-black/20 sm:p-7"
          >
            <div className="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-center">
              {fotoPreview ? (
                <img
                  src={fotoPreview}
                  alt="Vista previa de la nueva foto de perfil"
                  className="h-24 w-24 shrink-0 rounded-full object-cover ring-2 ring-brand-500/40 sm:h-28 sm:w-28"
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
                  className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-slate-100 transition hover:border-brand-300/60 hover:bg-white/10 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400 peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-ink-900 motion-reduce:transition-none"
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

            <div className="mt-7 flex flex-col-reverse gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-slate-500">
                Los campos marcados con{" "}
                <span className="text-brand-300">*</span> son obligatorios.
              </p>
              <Button
                type="submit"
                disabled={guardando}
                className="w-full sm:w-auto"
              >
                {guardando && (
                  <span
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                    aria-hidden="true"
                  />
                )}
                {guardando ? "Guardando…" : "Guardar cambios"}
              </Button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}