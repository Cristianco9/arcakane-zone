import { useId, type InputHTMLAttributes } from "react";
import { z } from "zod";
import { fieldError } from "../api/client";
import { ApiError } from "../../auth/api/registro";

export const control = "block w-full rounded-lg border border-slate-600 bg-ink-950 px-3 py-2 text-slate-100 focus-visible:outline-brand-300";
export const panel = "space-y-4 rounded-xl border border-white/10 bg-ink-950/50 p-4 sm:p-6";



export function Failure({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof ApiError ? error.message : error instanceof z.ZodError
    ? "La respuesta del servidor tiene un formato inesperado." : "No se pudo conectar con el servidor.";
  return <p role="alert" className="text-rose-300">{fieldError(error, "non_field_errors") ?? fieldError(error, "detail") ?? message}</p>;
}

export function Input({ label, error, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const id = useId();
  return <div>
    <label htmlFor={id}>{label}</label>
    <input {...props} className={control} id={id} aria-invalid={!!error} aria-describedby={error ? id + "-error" : undefined} />
    {error && <p id={id + "-error"} role="alert" className="text-sm text-rose-300">{error}</p>}
  </div>;
}
