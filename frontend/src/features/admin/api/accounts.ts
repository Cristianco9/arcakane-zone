import { z } from "zod";
import { requestAdmin, type AdminRequest } from "./client";

export const account = z.object({
  id: z.number().int(), username: z.string(), email: z.string(),
  first_name: z.string(), last_name: z.string(), telefono: z.string(), direccion: z.string(),
  roles: z.array(z.number().int()), is_active: z.boolean(),
});
const role = z.object({
  id: z.number().int(), codigo: z.string(), etiqueta: z.string(), descripcion: z.string(),
  activo: z.boolean(), es_base: z.boolean(), tiene_usuarios: z.boolean(),
});
const roleWrite = role.pick({ id: true, codigo: true, descripcion: true, activo: true }).extend({ nombre: z.string() });
const audit = z.object({
  id: z.number().int(), actor_username: z.string().nullish(), accion_nombre: z.string(),
  fecha_hora: z.iso.datetime({ offset: true }), detalles: z.record(z.string(), z.unknown()),
});
export type Account = z.infer<typeof account>;
export type Role = z.infer<typeof role>;
export type AuditEntry = z.infer<typeof audit>;

function pageOf<T extends z.ZodType>(item: T) {
  return z.object({ data: z.array(item), pagination: z.object({
    count: z.number().int().nonnegative(), page: z.number().int().positive(), total_pages: z.number().int().nonnegative(),
  }) });
}

export async function getAccounts(request: AdminRequest, filters: Record<string, string>) {
  return pageOf(account).parse(await requestAdmin(request, "/usuarios/", { params: filters }));
}
export async function getAccount(request: AdminRequest, id: number) {
  return z.object({ data: account }).parse(await requestAdmin(request, `/usuarios/${id}/`)).data;
}
export async function getRoles(request: AdminRequest) {
  const roles: Role[] = [];
  let page = 1;
  while (true) {
    const result = pageOf(role).parse(await requestAdmin(request, "/roles/", {
      params: { page: String(page), page_size: "100" },
    }));
    roles.push(...result.data);
    if (page >= result.pagination.total_pages) return roles;
    page++;
  }
}
export async function getAudit(request: AdminRequest, id: number, page: number) {
  return pageOf(audit).parse(await requestAdmin(request, `/usuarios/${id}/auditoria/`, { params: { page: String(page) } }));
}

export type AccountInput = Partial<Pick<Account, "username" | "email" | "first_name" | "last_name" | "telefono" | "direccion" | "roles">> &
  { password?: string; password_confirm?: string };
export type RoleInput = { nombre: string; codigo: string; descripcion: string; activo: boolean };
export async function saveAccount(request: AdminRequest, id: number | undefined, body: AccountInput) {
  const result = await requestAdmin(request, id ? `/usuarios/${id}/` : "/usuarios/", { method: id ? "PATCH" : "POST", body });
  z.object({ data: account }).parse(result);
}
export async function changeStatus(request: AdminRequest, user: Account) {
  const action = user.is_active ? "desactivar" : "activar";
  z.object({ data: account }).parse(await requestAdmin(request, `/usuarios/${user.id}/${action}/`, { method: "POST" }));
}
export async function saveRole(request: AdminRequest, id: number | undefined, body: Partial<RoleInput>) {
  const result = await requestAdmin(request, id ? `/roles/${id}/` : "/roles/", { method: id ? "PATCH" : "POST", body });
  z.object({ data: roleWrite }).parse(result);
}
export async function deleteRole(request: AdminRequest, id: number) {
  z.null().parse(await requestAdmin(request, `/roles/${id}/`, { method: "DELETE" }));
}
