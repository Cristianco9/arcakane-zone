import { useQuery } from "@tanstack/react-query";
import { Link, Navigate, useLocation, useParams } from "react-router-dom";
import { LoadingFallback } from "../../../app/LoadingFallback";
import { routes } from "../../../app/routes";
import { Badge } from "../../../components/ui/Badge";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { formatPrice } from "../../../lib/format";
import { useAuth } from "../../auth/AuthContext";
import { fetchOrder } from "../api";
import { estadoPedido, formatDateTime } from "../estados";

interface ConfirmationState {
  confirmado?: boolean;
}

export function OrderDetailPage() {
  const { user, token } = useAuth();
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const confirmado =
    (location.state as ConfirmationState | null)?.confirmado === true;

  const order = useQuery({
    queryKey: ["pedido", user?.id, id],
    queryFn: () => fetchOrder(id ?? "", token),
    enabled: Boolean(user) && Boolean(id),
  });

  if (!user) {
    return (
      <Navigate
        to={routes.login}
        replace
        state={{ from: id ? routes.orderDetail(id) : routes.orders }}
      />
    );
  }

  if (order.isPending) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
        <LoadingFallback />
      </main>
    );
  }

  if (order.isError) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <EmptyState
          title="No se pudo cargar el pedido"
          description="Revisa tu conexión e inténtalo de nuevo."
          action={
            <Button variant="secondary" onClick={() => void order.refetch()}>
              Reintentar
            </Button>
          }
        />
      </main>
    );
  }

  if (!order.data) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <EmptyState
          title="Pedido no encontrado"
          description="El pedido no existe o no pertenece a tu cuenta."
          action={<ButtonLink to={routes.orders}>Ver mis pedidos</ButtonLink>}
        />
      </main>
    );
  }

  const pedido = order.data;
  const estado = estadoPedido(pedido.estado);

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      {confirmado ? (
        <section
          role="status"
          className="mb-8 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-5"
        >
          <h2 className="text-lg font-bold text-emerald-200">
            ¡Compra confirmada!
          </h2>
          <p className="mt-1 text-sm text-emerald-100/80">
            Tu pedido #{pedido.id} quedó registrado en tu cuenta.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to={routes.orders}
              className="rounded-xl bg-emerald-500/20 px-4 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 motion-reduce:transition-none"
            >
              Ver todos mis pedidos
            </Link>
            <Link
              to={routes.catalog}
              className="rounded-xl border border-emerald-300/30 px-4 py-2 text-sm font-semibold text-emerald-100 transition hover:bg-emerald-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 motion-reduce:transition-none"
            >
              Seguir comprando
            </Link>
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-extrabold text-white">
            Pedido #{pedido.id}
          </h1>
          <Badge tone={estado.tone}>{estado.label}</Badge>
        </div>
        <Link
          to={routes.orders}
          className="text-sm text-slate-400 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
        >
          ← Mis pedidos
        </Link>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        Creado el {formatDateTime(pedido.creadoEn)}
      </p>

      <ul className="mt-6 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-ink-900/60">
        {pedido.lines.map((line) => (
          <li
            key={line.id}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div>
              <p className="text-sm font-semibold text-white">{line.title}</p>
              <p className="text-xs text-slate-500">
                {line.platform || "—"} · x{line.quantity} ·{" "}
                {formatPrice(line.unitPrice)} c/u
              </p>
            </div>
            <span className="text-sm font-bold text-white">
              {formatPrice(line.subtotal)}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-4 text-right text-lg font-extrabold text-white">
        Total: {formatPrice(pedido.total)}
      </p>
      <p className="mt-6 text-xs text-slate-500">
        Sin pasarela de pago: esta orden se registra directamente en tu cuenta.
      </p>
    </main>
  );
}
