import { useState } from "react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { SearchField, SelectField } from "../../../components/ui/Fields";
import { useAuth } from "../../auth/AuthContext";
import { Pagination } from "../../catalog/components/Pagination";
import { changeStatus, getAccount, getAccounts, getRoles, type Account, type Role } from "../api/accounts";
import { AccountAudit } from "../components/AccountAudit";
import { AccountEditor } from "../components/AccountEditor";
import { Failure, panel } from "../components/AccountFields";
import { useAccountMutation, useAccountsQuery } from "../hooks/useAccounts";

function EditAccount({ id, roles, cancel, done }: { id: number; roles: Role[]; cancel: () => void; done: () => void }) {
  const query = useAccountsQuery(["detail", id], request => getAccount(request, id));
  if (query.isPending) return <p role="status">Cargando cuenta…</p>;
  if (query.isError) return <><Failure error={query.error} /><Button onClick={cancel}>Volver al listado</Button></>;
  return <AccountEditor account={query.data} roles={roles} cancel={cancel} done={done} />;
}

type View = { kind: "list" | "create" } | { kind: "edit" | "audit"; account: Account };

export function AdminUsersPage() {
  const { user } = useAuth();
  const [view, setView] = useState<View>({ kind: "list" });
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ q: "", rol: "", activo: "" });
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState("");
  const roles = useAccountsQuery(["roles"], getRoles);
  const users = useAccountsQuery(["users", filters, page], request =>
    getAccounts(request, { ...filters, page: String(page), page_size: "20" }));
  const state = useAccountMutation(changeStatus, () => { setPage(1); setNotice("Estado de la cuenta actualizado."); });
  function updateFilter(name: keyof typeof filters, value: string) {
    setPage(1);
    setFilters(previous => ({ ...previous, [name]: value }));
  }
  function open(next: View) { setView(next); setNotice(""); state.reset(); }
  const cancel = () => open({ kind: "list" });
  function saved() { cancel(); setPage(1); setNotice("Cuenta guardada."); }

  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold">Usuarios</h1>
      {view.kind === "list" && <Button disabled={!roles.data || state.isPending} onClick={() => open({ kind: "create" })}>Crear usuario</Button>}
    </header>
    {notice && <p role="status">{notice}</p>}
    <Failure error={roles.error} />
    {view.kind === "audit" && <AccountAudit account={view.account} close={cancel} />}
    {view.kind === "create" && roles.data && <AccountEditor roles={roles.data} cancel={cancel} done={saved} />}
    {view.kind === "edit" && roles.data && <EditAccount id={view.account.id} roles={roles.data} cancel={cancel} done={saved} />}
    {view.kind === "list" && <>
      <div className="grid gap-3 sm:grid-cols-3">
        <form className="flex items-center gap-2" role="search" onSubmit={event => {
          event.preventDefault();
          updateFilter("q", search.trim());
        }}>
          <SearchField label="Buscar por nombre, usuario o correo" placeholder="Nombre, usuario o correo" value={search} onChange={setSearch} />
          <Button type="submit" variant="secondary">Buscar</Button>
        </form>
        <SelectField label="Filtrar por rol" value={filters.rol} onChange={v => updateFilter("rol", v)}
          options={[{ value: "", label: "Todos los roles" }, ...(roles.data ?? []).map(role => ({ value: String(role.id), label: role.etiqueta }))]} />
        <SelectField label="Filtrar por estado" value={filters.activo} onChange={v => updateFilter("activo", v)}
          options={[{ value: "", label: "Todos los estados" }, { value: "true", label: "Activos" }, { value: "false", label: "Inactivos" }]} />
      </div>
      <Failure error={users.error ?? state.error} />
      {users.isPending && <p role="status">Cargando usuarios…</p>}
      {users.data && <>
        <p className="text-sm text-slate-400">{users.data.pagination.count} cuentas</p>
        {users.data.data.length === 0 && <p>No se encontraron usuarios.</p>}
        <ul className="grid gap-4 lg:grid-cols-2">{users.data.data.map(account =>
          <li key={account.id} className={panel}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="break-all text-lg font-semibold">{[account.first_name, account.last_name].filter(Boolean).join(" ") || account.username}</h2>
              <Badge tone={account.is_active ? "success" : "neutral"}>{account.is_active ? "Activo" : "Inactivo"}</Badge>
            </div>
            <p className="break-all">@{account.username} · {account.email || "Sin correo"}</p>
            <div className="flex flex-wrap gap-1">{account.roles.map(id => <Badge key={id} tone="brand">{roles.data?.find(role => role.id === id)?.etiqueta ?? `Rol ${id}`}</Badge>)}
              {!account.roles.length && "Sin roles asignados"}</div>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={state.isPending || !roles.data} onClick={() => open({ kind: "edit", account })}>Editar</Button>
              <Button variant="secondary" disabled={state.isPending || (account.is_active && user?.id === account.id)} onClick={() => {
                const action = account.is_active ? "Desactivar" : "Activar";
                if (window.confirm(`¿${action} la cuenta ${account.username}?`)) { setNotice(""); state.mutate(account); }
              }}>{account.is_active ? "Desactivar" : "Activar"}</Button>
              <Button variant="ghost" disabled={state.isPending} onClick={() => open({ kind: "audit", account })}>Historial</Button>
            </div>
          </li>)}</ul>
        <Pagination current={users.data.pagination.page} total={users.data.pagination.total_pages} onChange={setPage} label="Paginación de usuarios" />
      </>}
    </>}
  </div>;
}
