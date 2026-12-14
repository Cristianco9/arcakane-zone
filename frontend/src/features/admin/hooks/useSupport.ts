import { useMutation } from "@tanstack/react-query";
import { getSupportRequest, getSupportRequests, setSupportAttended } from "../api/support";
import { useAdminQuery } from "./useAdminQuery";
import { useAdminSession } from "./useAdminSession";

export function useSupportRequests(page: number) {
  return useAdminQuery("support", ["requests", page], request => getSupportRequests(request, page));
}

export function useSupportRequest(id: number | null) {
  return useAdminQuery(
    "support",
    ["request", id],
    request => getSupportRequest(request, id ?? 0),
    id !== null,
  );
}

export function useSupportStatus(done: (atendido: boolean) => void) {
  const { client, prefix, run, token } = useAdminSession("support");
  return useMutation({
    mutationFn: ({ id, atendido }: { id: number; atendido: boolean }) =>
      run(request => setSupportAttended(request, id, atendido)),
    gcTime: 0,
    onSuccess: async updated => {
      await Promise.all([
        client.invalidateQueries({ queryKey: prefix }),
        client.invalidateQueries({ queryKey: ["admin", token, "activity"] }),
        client.invalidateQueries({ queryKey: ["admin-access", token] }),
      ]);
      done(updated.atendido);
    },
  });
}
