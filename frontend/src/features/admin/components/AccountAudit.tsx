import { useState } from "react";
import { z } from "zod";
import { Button } from "../../../components/ui/Button";
import { Pagination } from "../../catalog/components/Pagination";
import { getAudit, type Account, type AuditEntry } from "../api/accounts";
import { useAccountsQuery } from "../hooks/useAccounts";
import { Failure, panel } from "./AccountFields";

const labels: Record<string, string> = {
  username: "Usuario", email: "Correo", first_name: "Nombre", last_name: "Apellido",
  telefono: "Teléfono", direccion: "Dirección", is_active: "Estado", roles: "Roles",
};
// Solo se muestran valores que no exponen datos personales de contacto.
const visibleValues = new Set(["username", "first_name", "last_name"]);
function auditValue(key: string, value: unknown): string | undefined {
  if (key === "is_active" && typeof value === "boolean") return value ? "Activo" : "Inactivo";
  if (key === "roles") {
    const roles = z.array(z.string()).safeParse(value);
    if (roles.success) return roles.data.join(", ") || "Sin roles";
  }
  if (visibleValues.has(key) && typeof value === "string") return value.trim() || "(vacío)";
}
function changes(entry: AuditEntry) {
  const personal = z.record(z.string(), z.unknown()).safeParse(entry.detalles.datos).data;
  return Object.entries({ ...entry.detalles, ...personal }).flatMap(([key, value]) => {
    if (!Object.hasOwn(labels, key)) return [];
    const change = z.object({ antes: z.unknown(), despues: z.unknown() }).safeParse(value);
    const before = change.success ? auditValue(key, change.data.antes) : undefined;
    const after = auditValue(key, change.success ? change.data.despues : value);
    const detail = before !== undefined && after !== undefined ? `${before} → ${after}` : after ?? before;
    return [detail ? `${labels[key]} · ${detail}` : `${labels[key]} registrado o modificado`];
  });
}

export function AccountAudit({ account, close }: { account: Account; close: () => void }) {
  const [page, setPage] = useState(1);
  const query = useAccountsQuery(["audit", account.id, page], request => getAudit(request, account.id, page));
  return <section className={panel} aria-labelledby="audit-title">
    <h2 id="audit-title" className="text-xl font-semibold">Historial de {account.username}</h2>
    {query.isPending && <p role="status">Cargando historial…</p>}
    <Failure error={query.error} />
    {query.data && <>
      {!query.data.data.length && <p>Esta cuenta todavía no tiene cambios registrados.</p>}
      <ol className="space-y-4">{query.data.data.map(entry => <li key={entry.id}>
        <strong>{entry.accion_nombre}</strong>
        <p>{entry.actor_username ?? "Sistema"} · <time dateTime={entry.fecha_hora}>{new Date(entry.fecha_hora).toLocaleString("es-CO")}</time></p>
        <ul>{changes(entry).map(detail => <li key={detail}>{detail}</li>)}</ul>
      </li>)}</ol>
      <Pagination current={page} total={query.data.pagination.total_pages} onChange={setPage} label="Paginación del historial" />
    </>}
    <Button variant="secondary" onClick={close}>Cerrar historial</Button>
  </section>;
}
