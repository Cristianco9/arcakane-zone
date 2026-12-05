import { useQuery } from "@tanstack/react-query";
import { fetchDashboard, fetchInventario, fetchVentas, fetchVideojuegos } from "../api/reports";

export function useDashboardReport() {
  return useQuery({
    queryKey: ["admin", "dashboard"],
    queryFn: fetchDashboard,
    staleTime: 30_000,
  });
}

export function useVentasReport(params: { desde?: string; hasta?: string }) {
  return useQuery({
    queryKey: ["admin", "ventas", params.desde ?? "", params.hasta ?? ""],
    queryFn: () => fetchVentas({ ...params, page_size: "100" }),
    staleTime: 30_000,
  });
}

export function useInventarioReport() {
  return useQuery({
    queryKey: ["admin", "inventario"],
    queryFn: () => fetchInventario({ page_size: "100" }),
    staleTime: 30_000,
  });
}

export function useVideojuegosReport() {
  return useQuery({
    queryKey: ["admin", "videojuegos"],
    queryFn: () => fetchVideojuegos({ page_size: "100" }),
    staleTime: 30_000,
  });
}