import { useState, type FormEvent } from "react";
import { Button } from "../../../components/ui/Button";
import { saveAccount, type Account, type AccountInput, type Role } from "../api/accounts";
import { useAccountMutation } from "../hooks/useAccounts";
import { Failure, Input, panel } from "./AccountFields";
import { fieldError } from "../api/client";

const accountFieldHints = {
  username: "ana.torres",
  email: "ana@ejemplo.com",
  first_name: "Ana",
  last_name: "Torres",
  telefono: "+57 300 000 0000",
  direccion: "Calle, número, ciudad",
};

const fields = [
  ["username", "Nombre de usuario"], ["email", "Correo electrónico"], ["first_name", "Nombre"],
  ["last_name", "Apellido"], ["telefono", "Teléfono"], ["direccion", "Dirección"],
] as const;

export function AccountEditor({ account, roles, done, cancel }: {
  account?: Account; roles: Role[]; done: () => void; cancel: () => void;
}) {
  const [localError, setLocalError] = useState("");
  const save = useAccountMutation((request, body: AccountInput) => saveAccount(request, account?.id, body), done);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const data = new FormData(event.currentTarget);
    const body: AccountInput = {};
    for (const [key] of fields) {
      const value = String(data.get(key) ?? "").trim();
      if (value !== (account?.[key] ?? "")) body[key] = value;
    }
    const selected = data.getAll("roles").map(Number);
    const previous = account?.roles ?? [];
    const rolesChanged = previous.length !== selected.length || selected.some(id => !previous.includes(id));
    if (!account || rolesChanged) {
      if (!selected.length) { setLocalError("Selecciona al menos un rol."); return; }
      if (roles.some(role => !role.activo && selected.includes(role.id))) {
        setLocalError("Retira los roles inactivos antes de cambiar la asignación."); return;
      }
      body.roles = selected;
    }
    if (!account) {
      body.password = String(data.get("password"));
      body.password_confirm = String(data.get("password_confirm"));
      if (body.password !== body.password_confirm) {
        setLocalError("Las contraseñas no coinciden."); return;
      }
    }
    setLocalError("");
    if (Object.keys(body).length === 0) { cancel(); return; }
    if (window.confirm(account ? `¿Guardar los cambios de ${account.username}?` : `¿Crear la cuenta ${body.username}?`)) save.mutate(body);
  }
  return <form className={panel} onSubmit={submit}>
    <h2 className="text-xl font-semibold">{account ? `Editar a ${account.username}` : "Crear usuario"}</h2>
    <fieldset disabled={save.isPending} className="grid gap-4 sm:grid-cols-2">
      {fields.map(([key, label]) => <Input key={key} name={key} label={label} defaultValue={account?.[key]} placeholder={accountFieldHints[key]}
        type={key === "email" ? "email" : key === "telefono" ? "tel" : "text"}
        required={key === "username"} pattern={key === "username" ? ".*\\S.*" : undefined}
        error={fieldError(save.error, key)} />)}
      {!account && <>
        <Input label="Contraseña" placeholder="Mínimo 8 caracteres" name="password" type="password" autoComplete="new-password" required minLength={8} error={fieldError(save.error, "password")} />
        <Input label="Confirmar contraseña" placeholder="Repite la contraseña" name="password_confirm" type="password" autoComplete="new-password" required error={fieldError(save.error, "password_confirm")} />
      </>}
    </fieldset>
    <fieldset disabled={save.isPending} className="flex flex-wrap gap-4">
      <legend className="mb-2 font-semibold">Roles asignados</legend>
      {roles.filter(role => role.activo || account?.roles.includes(role.id)).map(role =>
        <label key={role.id}><input type="checkbox" name="roles" value={role.id} defaultChecked={account?.roles.includes(role.id)} /> {role.etiqueta}{!role.activo && " (inactivo)"}</label>)}
      {fieldError(save.error, "roles") && <p role="alert">{fieldError(save.error, "roles")}</p>}
    </fieldset>
    {localError && <p role="alert">{localError}</p>}
    <Failure error={save.error} />
    <div className="flex gap-2">
      <Button type="submit" disabled={save.isPending}>{save.isPending ? "Guardando…" : "Guardar usuario"}</Button>
      <Button variant="secondary" disabled={save.isPending} onClick={cancel}>Cancelar</Button>
    </div>
  </form>;
}
