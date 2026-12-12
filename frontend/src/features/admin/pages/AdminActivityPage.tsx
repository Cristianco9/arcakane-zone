import { TableViewport } from "@/components/ui/TableViewport";
import { useId, useState, type FormEvent } from "react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Pagination } from "../../catalog/components/Pagination";
import type { ActivityEvent, ActivityFilters } from "../api/activity";
import { control, Failure, Input, panel } from "../components/AccountFields";
import { fieldError } from "../api/client";
import { useActivity } from "../hooks/useActivity";
import { formatDateTime } from "../lib/format";

interface FilterForm {
  accion: string;
  actor: string;
  tipo_recurso: string;
  recurso_id: string;
  resultado: "" | "exito" | "fallo";
  fecha_inicio: string;
  fecha_fin: string;
}

const emptyForm: FilterForm = {
  accion: "",
  actor: "",
  tipo_recurso: "",
  recurso_id: "",
  resultado: "",
  fecha_inicio: "",
  fecha_fin: "",
};

function toFilters(form: FilterForm): ActivityFilters {
  return {
    accion: form.accion.trim(),
    actor: form.actor.trim(),
    tipo_recurso: form.tipo_recurso.trim(),
    recurso_id: form.recurso_id.trim(),
    resultado: form.resultado,
    fecha_inicio: form.fecha_inicio,
    fecha_fin: form.fecha_fin,
  };
}

const sensitiveKey = /(password|contrase(?:n|ñ)a|token|secret|email|correo|telefono|direcci[oó]n|mensaje|nombre|apellido)/i;

function flattenMetadata(value: unknown, path: string, result: Array<[string, string]>): void {
  if (path && sensitiveKey.test(path)) return;
  if (value === null || value === undefined) {
    result.push([path || "valor", "(sin valor)"]);
    return;
  }
  if (Array.isArray(value)) {
    if (!value.length) result.push([path || "valor", "(vacío)"]);
    else value.forEach((item, index) => flattenMetadata(item, `${path}[${index}]`, result));
    return;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value);
    if (!entries.length) result.push([path || "valor", "(vacío)"]);
    else entries.forEach(([key, item]) => flattenMetadata(item, path ? `${path}.${key}` : key, result));
    return;
  }
  result.push([path || "valor", typeof value === "boolean" ? (value ? "Sí" : "No") : String(value)]);
}

function safeMetadata(metadata: Record<string, unknown>): Array<[string, string]> {
  const result: Array<[string, string]> = [];
  flattenMetadata(metadata, "", result);
  return result;
}

function FilterSelect({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return <div>
    <label htmlFor={id} className="text-sm text-secondary-content">{label}</label>
    <select id={id} value={value} onChange={event => onChange(event.target.value)} className={control}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  </div>;
}

function EventDetail({ event, close }: { event: ActivityEvent; close: () => void }) {
  const metadata = safeMetadata(event.metadatos);
  return <section className={panel} aria-labelledby="activity-detail-title">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="activity-detail-title" className="text-xl font-semibold">Detalle del evento #{event.id}</h2>
        <p className="text-sm text-muted"><time dateTime={event.fecha_hora}>{formatDateTime(event.fecha_hora)}</time></p>
      </div>
      <Button variant="ghost" onClick={close}>Cerrar detalle</Button>
    </div>
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      <div><dt className="text-muted">Actor</dt><dd>{event.actor_username ?? "Sistema"}{event.actor !== null ? ` (#${event.actor})` : ""}</dd></div>
      <div><dt className="text-muted">Acción</dt><dd><code>{event.accion}</code></dd></div>
      <div><dt className="text-muted">Tipo de recurso</dt><dd>{event.tipo_recurso}</dd></div>
      <div><dt className="text-muted">Identificador del recurso</dt><dd>#{event.recurso_id}</dd></div>
      <div><dt className="text-muted">Resultado</dt><dd>
        <Badge tone={event.resultado === "exito" ? "success" : "warning"}>{event.resultado === "exito" ? "Éxito" : "Fallo"}</Badge>
      </dd></div>
    </dl>
    <div>
      <h3 className="text-sm font-semibold text-secondary-content">Metadatos seguros</h3>
      {metadata.length
        ? <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-2">{metadata.map(([key, value]) =>
          <div key={key} className="rounded-lg border border-divider bg-elevated px-3 py-2">
            <dt className="break-all text-xs text-muted">{key}</dt>
            <dd className="break-words text-secondary-content">{value}</dd>
          </div>)}</dl>
        : <p className="mt-2 text-sm text-muted">Sin metadatos adicionales.</p>}
    </div>
  </section>;
}

export function AdminActivityPage() {
  const [draft, setDraft] = useState<FilterForm>(emptyForm);
  const [filters, setFilters] = useState<ActivityFilters>(toFilters(emptyForm));
  const [page, setPage] = useState(1);
  const [validation, setValidation] = useState("");
  const [selected, setSelected] = useState<ActivityEvent | null>(null);
  const query = useActivity({ ...filters, page: String(page), page_size: "20" });

  function update(name: keyof FilterForm, value: string) {
    setDraft(previous => ({ ...previous, [name]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.fecha_inicio && draft.fecha_fin && draft.fecha_inicio > draft.fecha_fin) {
      setValidation("La fecha final debe ser igual o posterior a la fecha inicial.");
      return;
    }
    if (draft.actor && !/^[1-9]\d*$/.test(draft.actor.trim())) {
      setValidation("El actor debe ser un identificador positivo.");
      return;
    }
    setValidation("");
    setPage(1);
    setSelected(null);
    setFilters(toFilters(draft));
  }

  function reset() {
    setDraft(emptyForm);
    setValidation("");
    setPage(1);
    setSelected(null);
    setFilters(toFilters(emptyForm));
  }

  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-medium uppercase tracking-wider text-primary">Administración</p>
        <h1 className="mt-1 text-3xl font-extrabold text-content">Centro de actividad</h1>
        <p className="mt-2 text-sm text-muted">Bitácora transversal de operaciones administrativas desde la API.</p>
      </div>
      <Button variant="secondary" disabled={query.isFetching} onClick={() => void query.refetch()}>Actualizar</Button>
    </header>

    <form onSubmit={submit} className={panel} aria-label="Buscar y filtrar actividad">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Input label="Acción" value={draft.accion} maxLength={100} onChange={event => update("accion", event.target.value)}
          placeholder="Ej. cuentas.rol_creado" error={fieldError(query.error, "accion")} />
        <Input label="Actor (ID)" value={draft.actor} type="number" min={1} step={1} inputMode="numeric"
          onChange={event => update("actor", event.target.value)} placeholder="Identificador del usuario"
          error={fieldError(query.error, "actor")} />
        <Input label="Tipo de recurso" value={draft.tipo_recurso} maxLength={100}
          onChange={event => update("tipo_recurso", event.target.value)} placeholder="Ej. cuentas.usuario"
          error={fieldError(query.error, "tipo_recurso")} />
        <Input label="ID del recurso" value={draft.recurso_id} maxLength={100}
          onChange={event => update("recurso_id", event.target.value)} placeholder="Ej. 42"
          error={fieldError(query.error, "recurso_id")} />
        <FilterSelect label="Resultado" value={draft.resultado} onChange={value => update("resultado", value)}
          options={[{ value: "", label: "Todos los resultados" }, { value: "exito", label: "Éxito" }, { value: "fallo", label: "Fallo" }]} />
        <Input label="Desde" type="date" value={draft.fecha_inicio} onChange={event => update("fecha_inicio", event.target.value)}
          error={fieldError(query.error, "fecha_inicio")} />
        <Input label="Hasta" type="date" value={draft.fecha_fin} onChange={event => update("fecha_fin", event.target.value)}
          error={fieldError(query.error, "fecha_fin")} />
      </div>
      {validation && <p role="alert" className="text-sm text-danger">{validation}</p>}
      <Failure error={query.error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Aplicar filtros</Button>
        <Button variant="ghost" onClick={reset}>Limpiar filtros</Button>
      </div>
    </form>

    {selected && <EventDetail event={selected} close={() => setSelected(null)} />}

    {query.isPending && <p role="status">Cargando actividad…</p>}
    {query.isError && <Button variant="secondary" onClick={() => void query.refetch()}>Reintentar</Button>}
    {query.data && <>
      <p className="text-sm text-muted">{query.data.pagination.count} eventos</p>
      {query.data.data.length === 0
        ? <EmptyState title="No hay eventos" description="No se encontraron operaciones administrativas con los filtros seleccionados." />
        : <TableViewport label="Registro de actividad administrativa" className="rounded-xl border border-divider">
          <table className="min-w-full text-left text-sm">
            <caption className="sr-only">Bitácora administrativa</caption>
            <thead className="text-muted">
              <tr>
                <th scope="col" className="px-3 py-3">Fecha y hora</th>
                <th scope="col" className="px-3 py-3">Actor</th>
                <th scope="col" className="px-3 py-3">Acción</th>
                <th scope="col" className="px-3 py-3">Recurso</th>
                <th scope="col" className="px-3 py-3">Resultado</th>
                <th scope="col" className="px-3 py-3">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {query.data.data.map(event => <tr key={event.id} className="border-t border-divider">
                <td className="px-3 py-3 whitespace-nowrap"><time dateTime={event.fecha_hora}>{formatDateTime(event.fecha_hora)}</time></td>
                <td className="px-3 py-3">{event.actor_username ?? "Sistema"}{event.actor !== null && <span className="text-muted"> #{event.actor}</span>}</td>
                <td className="px-3 py-3"><code className="break-all">{event.accion}</code></td>
                <td className="px-3 py-3"><span className="break-all">{event.tipo_recurso}</span><span className="block text-muted">#{event.recurso_id}</span></td>
                <td className="px-3 py-3"><Badge tone={event.resultado === "exito" ? "success" : "warning"}>{event.resultado === "exito" ? "Éxito" : "Fallo"}</Badge></td>
                <td className="px-3 py-3">
                  <Button size="sm" variant="ghost" aria-expanded={selected?.id === event.id}
                    onClick={() => setSelected(current => current?.id === event.id ? null : event)}>
                    {selected?.id === event.id ? "Ocultar" : "Ver detalle"}
                  </Button>
                </td>
              </tr>)}
            </tbody>
          </table>
        </TableViewport>}
      <Pagination current={query.data.pagination.page} total={query.data.pagination.total_pages} onChange={setPage} label="Paginación de actividad" />
    </>}
  </div>;
}
