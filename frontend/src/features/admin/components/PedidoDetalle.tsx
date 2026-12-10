import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "../../../components/ui/Button";
import { ApiError } from "../../auth/api/registro";
import { fieldError } from "../api/client";
import { cancelarPedido, consultarHistorial, consultarPedido } from "../api/pedidos";
import { useAdminQuery } from "../hooks/useAdminQuery";
import { useAdminSession } from "../hooks/useAdminSession";
import { formatDateTime, importePedido } from "../lib/format";
import { Failure, Input, panel } from "./AccountFields";

export function PedidoDetalle({ id, volver }: { id: number; volver: (modificado: boolean) => void }) {
  const { prefix, run, client } = useAdminSession("pedidos");
  const detalle = useAdminQuery("pedidos", ["detalle", id], req => consultarPedido(req, id));
  const historial = useAdminQuery("pedidos", ["historial", id], req => consultarHistorial(req, id));
  const [confirmando, setConfirmando] = useState(false);
  const [nota, setNota] = useState("");
  const cancelar = useMutation({
    mutationFn: () => run(req => cancelarPedido(req, id, nota.trim())),
    onSuccess: async actualizado => {
      client.setQueryData([...prefix, "detalle", id], actualizado);
      setConfirmando(false);
      await client.invalidateQueries({ queryKey: prefix });
    },
    onError: async error => {
      if (error instanceof ApiError && error.status === 409) {
        setConfirmando(false);
        await client.invalidateQueries({ queryKey: prefix });
      }
    },
  });
  const pedido = detalle.data;

  return <section className="space-y-5">
    <Button variant="secondary" onClick={() => volver(cancelar.isSuccess || cancelar.isError)} disabled={cancelar.isPending}>Volver a pedidos</Button>
    <h1 className="text-3xl font-extrabold">Pedido #{id}</h1>
    {detalle.isPending && <p role="status">Cargando pedido…</p>}
    <Failure error={detalle.error} />
    {pedido && !detalle.isError && <>
      <div className={panel}>
        <p>{pedido.cliente_username} · {formatDateTime(pedido.creado_en)}</p>
        <p>Estado actual: <strong>{pedido.estado}</strong></p>
        <h2 className="text-lg font-semibold">Videojuegos</h2>
        {pedido.detalles.length === 0 && <p>El pedido no tiene videojuegos.</p>}
        <ul className="divide-y divide-white/10">{pedido.detalles.map(linea =>
          <li className="flex flex-wrap justify-between gap-3 py-2" key={linea.id}>
            <div><strong>{linea.titulo_snapshot}</strong><p>{linea.plataforma_snapshot}</p></div>
            <p>{linea.cantidad} × {importePedido(linea.precio_unitario)} = {importePedido(linea.subtotal)}</p>
          </li>)}</ul>
        <p className="font-semibold">Total: {importePedido(pedido.total)}</p>
      </div>
      <section className={panel}>
        <h2 className="text-lg font-semibold">Historial de estados</h2>
        {historial.isPending && <p role="status">Cargando historial…</p>}
        <Failure error={historial.error} />
        {!historial.isError && historial.data?.length === 0 && <p>Sin cambios registrados.</p>}
        {!historial.isError && <ol className="space-y-3">{historial.data?.map((fila, i) =>
          <li key={i}><strong>{fila.desde ?? "Creación"} → {fila.hacia}</strong>
            <p>{formatDateTime(fila.fecha)} · {fila.actor.usuario ?? fila.actor.tipo}</p>
            {fila.observacion && <p>{fila.observacion}</p>}
          </li>)}</ol>}
      </section>
      <Failure error={cancelar.error} />
      {fieldError(cancelar.error, "estado") && <p role="alert">{fieldError(cancelar.error, "estado")}</p>}
      {cancelar.isSuccess && <p role="status">Pedido #{id} cancelado.</p>}
      {["pendiente", "confirmado", "pagado"].includes(pedido.estado) && (confirmando
        ? <section className={panel} aria-label="Confirmación de cancelación">
            <h2 className="text-lg font-semibold">¿Cancelar el pedido #{id}?</h2>
            <p>{pedido.estado === "pendiente" ? "La cancelación es definitiva."
              : "La cancelación es definitiva. Se repondrá el inventario y se registrará el ajuste correspondiente."}</p>
            <Input label="Observación (opcional)" placeholder="Motivo de la cancelación" value={nota} disabled={cancelar.isPending}
              error={fieldError(cancelar.error, "observacion")} onChange={e => setNota(e.target.value)} />
            <div className="flex flex-wrap gap-2">
              <Button disabled={cancelar.isPending} onClick={() => cancelar.mutate()}>Confirmar cancelación</Button>
              <Button variant="secondary" disabled={cancelar.isPending} onClick={() => setConfirmando(false)}>Conservar pedido</Button>
            </div>
          </section>
        : <Button variant="secondary" onClick={() => setConfirmando(true)}>Cancelar pedido</Button>)}
    </>}
  </section>;
}
