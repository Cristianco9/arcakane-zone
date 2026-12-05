import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiError } from "../../auth/api/registro";
import type { AdminRequest } from "../api/client";
import { useAdminSession } from "./useAdminSession";

function useAccountSession() {
  return useAdminSession("accounts");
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
