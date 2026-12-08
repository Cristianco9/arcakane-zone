import { ApiError } from "@/lib/http";

export interface ErroresFormulario {
  /** Mensaje para mostrar como alerta general del formulario. */
  general: string | null;
  /** Errores asociados a un campo concreto. */
  campos: Record<string, string>;
}

function textoDeDetalle(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map(textoDeDetalle).filter(Boolean).join(" ");
  }
  if (typeof value === "string") {
    return value;
  }
  if (value === null || value === undefined) {
    return "";
  }
  return String(value);
}

/**
 * Convierte el sobre de error del backend en errores por campo.
 *
 * DRF devuelve `error.details` como `{ campo: ["mensaje"] }`; los errores
 * generales llegan como `detail` o `non_field_errors`.
 */
export function extraerErroresApi(error: unknown): ErroresFormulario {
  if (!(error instanceof ApiError)) {
    return {
      general:
        "No se pudo completar la solicitud. Inténtalo de nuevo en unos instantes.",
      campos: {},
    };
  }

  const campos: Record<string, string> = {};
  let general: string | null = null;

  if (
    error.details &&
    typeof error.details === "object" &&
    !Array.isArray(error.details)
  ) {
    for (const [campo, valor] of Object.entries(
      error.details as Record<string, unknown>,
    )) {
      const mensaje = textoDeDetalle(valor);
      if (!mensaje) {
        continue;
      }
      if (campo === "detail" || campo === "non_field_errors") {
        general = mensaje;
      } else {
        campos[campo] = mensaje;
      }
    }
  }

  if (!general && Object.keys(campos).length === 0) {
    general = error.message;
  }

  return { general, campos };
}

/** Mensaje legible para errores de carga o de red. */
export function mensajeError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return error.message || fallback;
  }
  if (error instanceof Error) {
    return error.message || fallback;
  }
  return fallback;
}
