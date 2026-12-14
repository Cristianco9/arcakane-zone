import { TableViewport } from "@/components/ui/TableViewport";
import { useState } from "react";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Pagination } from "../../catalog/components/Pagination";
import { listarPedidos, type FiltrosPedidos } from "../api/pedidos";
import { control, Failure, Input, panel } from "../components/AccountFields";
import { PedidoDetalle } from "../components/PedidoDetalle";
import { useAdminQuery } from "../hooks/useAdminQuery";
import { formatDateTime, importePedido } from "../lib/format";

const iniciales: FiltrosPedidos = { q: "", fecha: "", estado: "" };

export function AdminPedidosPage() {
  const [filtros, setFiltros] = useState(iniciales);
  const [campos, setCampos] = useState(iniciales);
  const [pagina, setPagina] = useState(1);
  const [seleccion, setSeleccion] = useState<number | null>(null);
  const lista = useAdminQuery("pedidos", ["lista", filtros, pagina],
    req => listarPedidos(req, filtros, pagina), seleccion === null);

  function aplicar(nuevos: FiltrosPedidos) {
    setFiltros(nuevos);
    setPagina(1);
  }
  if (seleccion !== null) return <PedidoDetalle id={seleccion} volver={modificado => {
    if (modificado) setPagina(1);
    setSeleccion(null);
  }} />;

  return <div className="space-y-6">
    <h1 className="text-3xl font-extrabold">Pedidos</h1>
    <form className={panel} onSubmit={e => { e.preventDefault(); aplicar(campos); }}>
      <div className="grid gap-4 sm:grid-cols-3">
        <Input label="Identificador o cliente" type="search" placeholder="Número de pedido o nombre del cliente" value={campos.q}
          onChange={e => setCampos({ ...campos, q: e.target.value })} />
        <Input label="Fecha de creación" type="date" value={campos.fecha}
          onChange={e => setCampos({ ...campos, fecha: e.target.value })} />
        <label>Estado<select className={control} value={campos.estado}
          onChange={e => setCampos({ ...campos, estado: e.target.value })}>
          <option value="">Todos los estados</option>
          <option value="pendiente">Pendiente</option><option value="confirmado">Confirmado</option>
          <option value="pagado">Pagado</option><option value="cancelado">Cancelado</option>
        </select></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Aplicar filtros</Button>
        <Button variant="secondary" onClick={() => { setCampos(iniciales); aplicar(iniciales); }}>Limpiar filtros</Button>
      </div>
    </form>
    {lista.isPending && <p role="status">Cargando pedidos…</p>}
    <Failure error={lista.error} />
    {lista.isError && <Button variant="secondary" onClick={() => void lista.refetch()}>Reintentar</Button>}
    {lista.data && !lista.isError && <>
      {lista.data.data.length === 0
        ? <EmptyState title="No se encontraron pedidos" description="No hay pedidos que coincidan con esta consulta." />
        : <div className={panel}>
          <p>{lista.data.pagination.count} pedidos</p>
          <TableViewport label="Listado administrativo de pedidos"><table className="w-full text-left text-sm">
            <thead><tr>{["Pedido", "Cliente", "Fecha de creación", "Importe", "Estado"].map(col =>
              <th scope="col" key={col} className="px-3 py-2">{col}</th>)}</tr></thead>
            <tbody>{lista.data.data.map(pedido => <tr key={pedido.id} className="border-t border-divider">
              <td className="px-3 py-2"><Button size="sm" variant="ghost" aria-label={`Ver pedido #${pedido.id}`}
                onClick={() => setSeleccion(pedido.id)}>#{pedido.id}</Button></td>
              <td className="px-3 py-2">{pedido.cliente_username}</td>
              <td className="px-3 py-2">{formatDateTime(pedido.creado_en)}</td>
              <td className="px-3 py-2">{importePedido(pedido.total)}</td>
              <td className="px-3 py-2">{pedido.estado}</td>
            </tr>)}</tbody>
          </table></TableViewport>
        </div>}
      <Pagination current={pagina} total={lista.data.pagination.total_pages} onChange={setPagina} label="Paginación de pedidos" />
    </>}
  </div>;
}
