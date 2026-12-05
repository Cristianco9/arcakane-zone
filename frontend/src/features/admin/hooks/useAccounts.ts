import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/AuthContext";
import { ApiError } from "../../auth/api/registro";
import type { AdminRequest } from "../api/client";

function useAccountSession() {
  const { token } = useAuth();
  const client = useQueryClient();
  const prefix = ["admin", token, "accounts"] as const;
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

export function useAccountsQuery<T>(key: readonly unknown[], load: (request: AdminRequest) => Promise<T>) {
  const { prefix, run, token } = useAccountSession();
  return useQuery({ queryKey: [...prefix, ...key], queryFn: ({ signal }) => run(load, signal), enabled: !!token, retry: false });
}

export function useAccountMutation<T>(save: (request: AdminRequest, input: T) => Promise<void>, done: () => void) {
  const { client, prefix, run, token } = useAccountSession();
  return useMutation({
    mutationFn: (input: T) => run((request) => save(request, input)),
    gcTime: 0,
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        return client.invalidateQueries({ queryKey: prefix });
      }
    },
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: prefix }),
        client.invalidateQueries({ queryKey: ["admin", token, "dashboard"] }),
        client.invalidateQueries({ queryKey: ["admin-access", token] }),
      ]);
      done();
    },
  });
}
