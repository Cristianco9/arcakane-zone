import { useQuery } from "@tanstack/react-query";
import type { AdminRequest } from "../api/client";
import { useAdminSession } from "./useAdminSession";

export function useAdminQuery<T>(
  scope: string,
  key: readonly unknown[],
  load: (request: AdminRequest) => Promise<T>,
  enabled = true,
) {
  const { prefix, run, token } = useAdminSession(scope);
  return useQuery({
    queryKey: [...prefix, ...key],
    queryFn: ({ signal }) => run(load, signal),
    enabled: Boolean(token) && enabled,
    retry: false,
  });
}
