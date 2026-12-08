import { useState } from "react";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Pagination } from "../../catalog/components/Pagination";
import type { SupportRequest } from "../api/support";
import { Failure, panel } from "../components/AccountFields";
import { useSupportRequest, useSupportRequests, useSupportStatus } from "../hooks/useSupport";
import { formatDateTime } from "../lib/format";

function RequestDetail({ request, close, onStatus }: {
  request: SupportRequest;
  close: () => void;
  onStatus: (atendido: boolean) => void;
}) {
  const status = useSupportStatus(onStatus);
  return <section className={panel} aria-labelledby="support-detail-title">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 id="support-detail-title" className="text-xl font-semibold">Solicitud #{request.id}</h2>
        <p className="text-sm text-slate-400"><time dateTime={request.creado_en}>{formatDateTime(request.creado_en)}</time></p>
      </div>
      <Badge tone={request.atendido ? "success" : "warning"}>{request.atendido ? "Atendida" : "Pendiente"}</Badge>
    </div>
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      <div><dt className="text-slate-400">Asunto</dt><dd className="break-words">{request.asunto}</dd></div>
      <div><dt className="text-slate-400">Remitente</dt><dd className="break-words">{request.nombre}</dd></div>
      <div><dt className="text-slate-400">Correo</dt><dd className="break-all">{request.email}</dd></div>
      <div><dt className="text-slate-400">Teléfono</dt><dd>{request.telefono || "Sin teléfono"}</dd></div>
      <div><dt className="text-slate-400">Cuenta vinculada</dt><dd>{request.usuario === null ? "Sin cuenta vinculada" : `#${request.usuario}`}</dd></div>
      <div><dt className="text-slate-400">Estado</dt><dd>{request.atendido ? "Atendida" : "Pendiente"}</dd></div>
    </dl>
    <div>
      <h3 className="text-sm font-semibold text-slate-300">Mensaje</h3>
      <p className="mt-2 whitespace-pre-wrap break-words rounded-lg border border-white/10 bg-ink-950/40 p-3 text-sm text-slate-200">
        {request.mensaje || "Sin mensaje adicional."}
      </p>
    </div>
    <Failure error={status.error} />
    <div className="flex flex-wrap gap-2">
      <Button disabled={status.isPending} onClick={() => status.mutate({ id: request.id, atendido: !request.atendido })}>
        {status.isPending ? "Guardando…" : request.atendido ? "Reabrir solicitud" : "Marcar como atendida"}
      </Button>
      <Button variant="secondary" disabled={status.isPending} onClick={close}>Cerrar detalle</Button>
    </div>
  </section>;
}

export function AdminSupportPage() {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const list = useSupportRequests(page);
  const detail = useSupportRequest(selected);

  function changePage(next: number) {
    setPage(next);
    setSelected(null);
  }

  return <div className="space-y-6">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-medium uppercase tracking-wider text-brand-300">Administración</p>
        <h1 className="mt-1 text-3xl font-extrabold text-white">Soporte</h1>
        <p className="mt-2 text-sm text-slate-400">Solicitudes recibidas desde el formulario de contacto.</p>
        <p className="mt-1 text-xs text-slate-500">La API no expone búsqueda ni filtros de soporte; las solicitudes se listan paginadas.</p>
      </div>
      <Button variant="secondary" disabled={list.isFetching} onClick={() => void list.refetch()}>Actualizar</Button>
    </header>

    {notice && <p role="status">{notice}</p>}
    {selected !== null && detail.isPending && <p role="status">Cargando solicitud…</p>}
    {selected !== null && detail.isError && <>
      <Failure error={detail.error} />
      <Button variant="secondary" onClick={() => void detail.refetch()}>Reintentar</Button>
    </>}
    {selected !== null && detail.data && <RequestDetail key={detail.data.id} request={detail.data} close={() => setSelected(null)} onStatus={atendido => {
      setNotice(atendido ? "Solicitud marcada como atendida." : "Solicitud reabierta.");
    }} />}

    <Failure error={list.error} />
    {list.isPending && <p role="status">Cargando solicitudes…</p>}
    {list.isError && <Button variant="secondary" onClick={() => void list.refetch()}>Reintentar</Button>}
    {list.data && <>
      <p className="text-sm text-slate-400">{list.data.pagination.count} solicitudes</p>
      {list.data.data.length === 0
        ? <EmptyState title="No hay solicitudes" description="Todavía no se han recibido solicitudes de soporte." />
        : <ul className="grid gap-4 lg:grid-cols-2">{list.data.data.map(request => <li key={request.id} className={panel}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="break-words text-lg font-semibold">{request.asunto || "Sin asunto"}</h2>
            <Badge tone={request.atendido ? "success" : "warning"}>{request.atendido ? "Atendida" : "Pendiente"}</Badge>
          </div>
          <p className="break-words">{request.nombre || "Sin nombre"} · <span className="break-all">{request.email}</span></p>
          <p className="text-sm text-slate-400"><time dateTime={request.creado_en}>{formatDateTime(request.creado_en)}</time>
            {request.usuario !== null && <span> · Cuenta #{request.usuario}</span>}
          </p>
          {request.mensaje && <p className="line-clamp-2 break-words text-sm text-slate-300">{request.mensaje}</p>}
          <Button variant="secondary" aria-expanded={selected === request.id}
            onClick={() => setSelected(current => current === request.id ? null : request.id)}>
            {selected === request.id ? "Ocultar detalle" : "Ver detalle"}
          </Button>
        </li>)}</ul>}
      <Pagination current={list.data.pagination.page} total={list.data.pagination.total_pages} onChange={changePage} label="Paginación de soporte" />
    </>}
  </div>;
}
