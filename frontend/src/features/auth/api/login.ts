import { apiRequest, ApiError } from "@/lib/http";
import type { SesionAuth } from "../types";

export interface LoginPayload {
  username: string;
  password: string;
}

export async function iniciarSesion(
  payload: LoginPayload,
  signal?: AbortSignal,
): Promise<SesionAuth> {
  return apiRequest<SesionAuth>("/auth/login/", {
    method: "POST",
    body: JSON.stringify(payload),
    signal,
  });
}

// Se mantiene la exportación para los consumidores existentes.
export { ApiError };
