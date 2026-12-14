import { apiRequest, ApiError } from "@/lib/http";
import type { RegistroPayload, SesionAuth } from "../types";

export async function registrarUsuario(
  payload: RegistroPayload,
  signal?: AbortSignal,
): Promise<SesionAuth> {
  return apiRequest<SesionAuth>("/auth/registro/", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

// Se mantiene la exportación para los consumidores existentes.
export { ApiError };
export type { ApiEnvelopeError } from "@/lib/http";
