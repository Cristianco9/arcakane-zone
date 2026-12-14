import { z } from "zod";
import { ApiError } from "../../auth/api/registro";

export function fieldError(error: unknown, name: string) {
  if (!(error instanceof ApiError)) return undefined;
  const details = error.details as Record<string, unknown> | undefined;
  const value = details?.[name];
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.filter((v) => typeof v === "string").join(" ");
}

/**
 * Lee un error de campo anidado (p. ej. ``ofertas.0.plataforma``) del sobre de
 * la API, que puede anidar diccionarios por índice de lista.
 */
export function nestedFieldError(
  error: unknown,
  path: readonly (string | number)[],
) {
  if (!(error instanceof ApiError)) return undefined;
  let value: unknown = error.details;
  for (const key of path) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<string, unknown>)[String(key)];
  }
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value.filter((item) => typeof item === "string").join(" ");
  }
}

export interface AdminRequest {
  token: string;
  signal?: AbortSignal;
}

const failure = z.object({ error: z.object({
  message: z.string(),
  code: z.string().optional(),
  details: z.record(z.string(), z.unknown()).optional(),
}) });

export async function requestAdmin(
  { token, signal }: AdminRequest, path: string,
  options: { params?: Record<string, string | undefined>; method?: "POST" | "PATCH" | "DELETE"; body?: unknown } = {},
): Promise<unknown> {
  const url = new URL("/api/v1" + path, window.location.origin);
  for (const [key, value] of Object.entries(options.params ?? {})) {
    if (value) url.searchParams.set(key, value);
  }
  const headers = new Headers({ Accept: "application/json", Authorization: `Bearer ${token}` });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  const res = await fetch(url, {
    method: options.method, headers, body: JSON.stringify(options.body),
    credentials: "omit", cache: "no-store", signal,
  });
  if (res.status === 204) return null;
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok || !z.object({ success: z.literal(true) }).safeParse(body).success) {
    const error = failure.safeParse(body).data?.error;
    throw new ApiError(error?.message ?? `No se pudo completar la solicitud (HTTP ${res.status}).`,
      res.status, error?.code, error?.details);
  }
  return body;
}
