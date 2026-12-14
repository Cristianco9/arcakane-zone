import { useMutation } from "@tanstack/react-query";
import type { AdminRequest } from "../api/client";
import {
  createOferta,
  createRegistroIntegral,
  getCatalogoAdmin,
  listVideojuegos,
  updateOferta,
  updateVideojuego,
  type OfertaAdmin,
  type OfertaInput,
  type OfertaPatch,
  type RegistroIntegralInput,
  type VideojuegoAdmin,
  type VideojuegoFiltros,
  type VideojuegoPatch,
} from "../api/catalogo";
import { useAdminQuery } from "./useAdminQuery";
import { useAdminSession } from "./useAdminSession";

export function useCatalogoAdmin() {
  return useAdminQuery("catalogo", ["catalogos"], getCatalogoAdmin);
}

export function useVideojuegosAdmin(filtros: VideojuegoFiltros, page: number) {
  return useAdminQuery(
    "catalogo",
    [
      "videojuegos",
      filtros.q ?? "",
      filtros.categoria ?? "",
      filtros.genero ?? "",
      filtros.activo ?? "",
      page,
    ],
    (request) => listVideojuegos(request, { ...filtros, page }),
  );
}

function useCatalogoMutation<T, R>(
  action: (request: AdminRequest, input: T) => Promise<R>,
  onSaved: (result: R) => void,
) {
  const { client, run, token } = useAdminSession("catalogo");
  return useMutation({
    mutationFn: (input: T) => run((request) => action(request, input)),
    gcTime: 0,
    onSuccess: async (result) => {
      // Refresca el catálogo administrable y los reportes del panel.
      await client.invalidateQueries({ queryKey: ["admin", token] });
      onSaved(result);
    },
  });
}

export function useRegistroIntegral(onSaved: (juego: VideojuegoAdmin) => void) {
  return useCatalogoMutation(
    (request, body: RegistroIntegralInput) =>
      createRegistroIntegral(request, body),
    onSaved,
  );
}

export function useUpdateVideojuego(
  onSaved: (juego: VideojuegoAdmin) => void,
) {
  return useCatalogoMutation(
    (request, input: { id: number; body: VideojuegoPatch }) =>
      updateVideojuego(request, input.id, input.body),
    onSaved,
  );
}

export function useCreateOferta(onSaved: (oferta: OfertaAdmin) => void) {
  return useCatalogoMutation(
    (request, input: { videojuego: number; body: OfertaInput }) =>
      createOferta(request, input.videojuego, input.body),
    onSaved,
  );
}

export function useUpdateOferta(onSaved: (oferta: OfertaAdmin) => void) {
  return useCatalogoMutation(
    (request, input: { id: number; body: OfertaPatch }) =>
      updateOferta(request, input.id, input.body),
    onSaved,
  );
}
