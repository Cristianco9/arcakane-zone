import { useQuery } from "@tanstack/react-query";
import { Link, Navigate } from "react-router-dom";
import { LoadingFallback } from "../../../app/LoadingFallback";
import { routes } from "../../../app/routes";
import { PageHeader } from "../../../components/layout/PageHeader";
import { Badge } from "../../../components/ui/Badge";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatPrice } from "../../../lib/format";
import { useAuth } from "../../auth/AuthContext";
import { fetchOrders } from "../api";
import { estadoPedido, formatDateTime } from "../estados";

export function OrdersPage() {
  const { user, token } = useAuth();
  const orders = useQuery({
    queryKey: ["pedidos", user?.id],
    queryFn: () => fetchOrders(50, token),
    enabled: Boolean(user),
  });

  if (!user) {
    return <Navigate to={routes.login} replace state={{ from: routes.orders }} />;
  }

  // El carrito activo también es un pedido pendiente: no forma parte del historial.
  const historial = (orders.data ?? []).filter(
    (pedido) => pedido.estado !== "pendiente",
  );

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <PageHeader
        eyebrow="Mi cuenta"
        title="Mis pedidos"
        description="Consulta el estado de tus compras y abre el detalle de cada pedido."
      />

      {orders.isPending ? (
        <LoadingFallback />
      ) : orders.isError ? (
        <EmptyState
          title="No se pudieron cargar tus pedidos"
          description="Revisa tu conexión e inténtalo de nuevo."
          action={
            <Button variant="secondary" onClick={() => void orders.refetch()}>
              Reintentar
            </Button>
          }
        />
      ) : historial.length === 0 ? (
        <EmptyState
          title="Aún no tienes pedidos"
          description="Cuando confirmes una compra aparecerá aquí con su estado."
          action={<ButtonLink to={routes.catalog}>Explorar el catálogo</ButtonLink>}
        />
      ) : (
        <ul className="space-y-4">
          {historial.map((order) => {
            const estado = estadoPedido(order.estado);
            const unidades = order.lines.reduce(
              (sum, line) => sum + line.quantity,
              0,
            );
            return (
              <li
                key={order.id}
                className="rounded-2xl border border-white/10 bg-ink-900/70 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-lg font-bold text-white">
                      Pedido #{order.id}
                    </h2>
                    <Badge tone={estado.tone}>{estado.label}</Badge>
                  </div>
                  <Link
                    to={routes.orderDetail(String(order.id))}
                    className="text-sm font-semibold text-brand-300 transition hover:text-brand-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
                  >
                    Ver detalle →
                  </Link>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {formatDateTime(order.creadoEn)} · {unidades}{" "}
                  {unidades === 1 ? "artículo" : "artículos"}
                </p>
                <p className="mt-3 text-lg font-extrabold text-white">
                  {formatPrice(order.total)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
