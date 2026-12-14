import { z } from "zod";
import { requestAdmin, type AdminRequest } from "./client";

export const supportRequest = z.object({
  id: z.number().int(),
  nombre: z.string(),
  email: z.string(),
  telefono: z.string(),
  asunto: z.string(),
  mensaje: z.string(),
  usuario: z.number().int().nullable(),
  creado_en: z.iso.datetime({ offset: true }),
  atendido: z.boolean(),
});

export type SupportRequest = z.infer<typeof supportRequest>;

const supportPage = z.object({
  data: z.array(supportRequest),
  pagination: z.object({
    count: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    page_size: z.number().int().positive(),
    total_pages: z.number().int().nonnegative(),
    next: z.string().nullable(),
    previous: z.string().nullable(),
  }),
});

export async function getSupportRequests(request: AdminRequest, page: number) {
  return supportPage.parse(await requestAdmin(request, "/soporte/contactos/", {
    params: { page: String(page), page_size: "20" },
  }));
}

export async function getSupportRequest(request: AdminRequest, id: number) {
  return z.object({ data: supportRequest }).parse(
    await requestAdmin(request, `/soporte/contactos/${id}/`),
  ).data;
}

export async function setSupportAttended(request: AdminRequest, id: number, atendido: boolean) {
  return z.object({ data: supportRequest }).parse(
    await requestAdmin(request, `/soporte/contactos/${id}/`, {
      method: "PATCH",
      body: { atendido },
    }),
  ).data;
}
