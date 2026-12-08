import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "../../auth/api/registro";
import { useAuth } from "../../auth/AuthContext";
import type { AdminRequest } from "../api/client";

/**
 * Comparte el ciclo de sesión administrativa entre las consultas y mutaciones
 * del panel. Ante un 401 se invalida la verificación de acceso; ante un 403 se
 * vuelve a comprobar si la sesión conserva el rol de administrador.
 */
export function useAdminSession(scope: string) {
  const { token } = useAuth();
  const client = useQueryClient();
  const prefix = ["admin", token, scope] as const;

  async function run<T>(action: (request: AdminRequest) => Promise<T>, signal?: AbortSignal) {
    if (!token) throw new Error("Se requiere una sesión administrativa.");
    try {
      return await action({ token, signal });
    } catch (error) {
      if (!signal?.aborted && error instanceof ApiError) {
        const filter = { queryKey: ["admin-access", token] };
        if (error.status === 401) {
          await client.cancelQueries(filter);
          client.setQueriesData(filter, 401);
        } else if (error.status === 403) {
          // Una operación puede estar prohibida aunque el actor siga siendo administrador.
          void client.invalidateQueries(filter);
        }
      }
      throw error;
    }
  }

  return { token, client, prefix, run };
}
