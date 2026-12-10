import { useState, type FormEvent } from "react";
import { Button } from "../../../components/ui/Button";
import { Badge } from "../../../components/ui/Badge";
import { deleteRole, getRoles, saveRole, type Role, type RoleInput } from "../api/accounts";
import { useAccountsQuery, useAccountMutation } from "../hooks/useAccounts";
import { Failure, Input, panel } from "../components/AccountFields";
import { fieldError } from "../api/client";

function RoleEditor({ role, done, cancel }: { role?: Role; done: () => void; cancel: () => void }) {
  const save = useAccountMutation((request, body: Partial<RoleInput>) => saveRole(request, role?.id, body), done);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const form = new FormData(event.currentTarget);
    const body: Partial<RoleInput> = {};
    const name = String(form.get("nombre")).trim();
    const code = String(form.get("codigo")).trim();
    const description = String(form.get("descripcion")).trim();
    const active = form.has("activo");
    if (name !== role?.etiqueta) body.nombre = name;
    if (!role?.es_base && code !== role?.codigo) body.codigo = code;
    if (description !== role?.descripcion) body.descripcion = description;
    if (!role?.es_base && active !== role?.activo) body.activo = active;
    if (!Object.keys(body).length) { cancel(); return; }
    if (window.confirm(`¿Guardar el rol ${name}?`)) save.mutate(body);
  }
  return <form onSubmit={submit} className={panel}>
    <h2 className="text-xl font-semibold">{role ? "Editar rol" : "Crear rol"}</h2>
    <fieldset disabled={save.isPending} className="grid gap-4 sm:grid-cols-2">
      <Input name="nombre" label="Nombre del rol" placeholder="Ej. Gestor de inventario" defaultValue={role?.etiqueta} required maxLength={50} pattern=".*\S.*" error={fieldError(save.error, "nombre")} />
      <Input name="codigo" label="Código" placeholder="Ej. gestor_inventario" defaultValue={role?.codigo} readOnly={role?.es_base} required maxLength={50} pattern="[a-z][a-z0-9_]*" error={fieldError(save.error, "codigo")} />
      <Input name="descripcion" label="Descripción" placeholder="Responsabilidades del rol" defaultValue={role?.descripcion} error={fieldError(save.error, "descripcion")} />
      <label><input type="checkbox" name="activo" defaultChecked={role?.activo ?? true} disabled={role?.es_base} /> Rol activo</label>
    </fieldset>
    <Failure error={save.error} />
    <div className="flex gap-2"><Button type="submit" disabled={save.isPending}>Guardar rol</Button>
      <Button variant="secondary" disabled={save.isPending} onClick={cancel}>Cancelar</Button></div>
  </form>;
}

export function AdminRolesPage() {
  const roles = useAccountsQuery(["roles"], getRoles);
  const [editing, setEditing] = useState<Role | "new" | null>(null);
  const [notice, setNotice] = useState("");
  const remove = useAccountMutation(deleteRole, () => setNotice("Rol eliminado."));
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">Roles</h1>
      {!editing && <Button onClick={() => { setNotice(""); remove.reset(); setEditing("new"); }}>Crear rol</Button>}</header>
    {notice && <p role="status">{notice}</p>}
    {editing ? <RoleEditor key={editing === "new" ? "new" : editing.id} role={editing === "new" ? undefined : editing}
      cancel={() => setEditing(null)} done={() => { setNotice("Rol guardado."); setEditing(null); }} /> :
      <>
        {roles.isPending && <p role="status">Cargando roles…</p>}
        <Failure error={roles.error ?? remove.error} />
        {roles.data?.length === 0 && <p>No hay roles registrados.</p>}
        <ul className="grid gap-4 md:grid-cols-2">{roles.data?.map(role => {
          const reason = role.es_base ? "Rol base" : role.tiene_usuarios ? "Tiene usuarios asignados" : "";
          return <li key={role.id} className={panel}>
            <h2 className="text-lg font-semibold">{role.etiqueta}</h2>
            <p><code>{role.codigo}</code> · <Badge tone={role.activo ? "success" : "neutral"}>{role.activo ? "Activo" : "Inactivo"}</Badge></p>
            {role.descripcion && <p>{role.descripcion}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" disabled={remove.isPending} onClick={() => { setNotice(""); remove.reset(); setEditing(role); }}>Editar</Button>
              <Button variant="secondary" disabled={!!reason || remove.isPending} onClick={() => {
                if (window.confirm(`¿Eliminar definitivamente el rol ${role.etiqueta}?`)) { setNotice(""); remove.mutate(role.id); }
              }}>Eliminar</Button>
              {reason && <span className="text-sm text-slate-400">{reason}</span>}
            </div></li>;
        })}</ul>
      </>}
  </div>;
}
