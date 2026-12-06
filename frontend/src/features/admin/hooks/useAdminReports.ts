import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/AuthContext";
import { fetchDashboard, fetchInventario, fetchVentas, fetchVideojuegos, type ReportRequest } from "../api/reports";

function useReport<T>(key: string[], load: (request: ReportRequest) => Promise<T>) {
  const { token } = useAuth();
  const client = useQueryClient();
  return useQuery({
    queryKey: ["admin", token, ...key],
    queryFn: async ({ signal }) => {
      if (!token) throw new Error("Se requiere una sesión.");
      try {
        return await load({ token, signal });
      } catch (error) {
        const status = error instanceof Error && "status" in error ? error.status : undefined;
        if (!signal.aborted && (status === 401 || status === 403)) {
          const filter = { queryKey: ["admin-access", token] };
          await client.cancelQueries(filter);
          client.setQueriesData(filter, status);
        }
        throw error;
      }
    },
    retry: false,
    staleTime: 30_000,
  });
}

export function useDashboardReport(params: { desde?: string; hasta?: string } = {}) {
  return useReport(["dashboard", params.desde ?? "", params.hasta ?? ""],
    (request) => fetchDashboard(request, params));
}

export function useVentasReport(params: { desde?: string; hasta?: string }) {
  return useReport(["ventas", params.desde ?? "", params.hasta ?? ""],
    (request) => fetchVentas(request, { ...params, page_size: "100" }));
}

export function useInventarioReport() {
  return useReport(["inventario"], (request) => fetchInventario(request, { page_size: "100" }));
}

export function useVideojuegosReport() {
  return useReport(["videojuegos"], (request) => fetchVideojuegos(request, { page_size: "100" }));
}
