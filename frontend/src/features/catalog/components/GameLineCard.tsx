import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { formatMoney } from "@/lib/format";
import { alFallarPortada, COVER_FALLBACK, coverUrl } from "../cover";

interface GameLineCardProps {
  item: {
    title: string;
    platform: string;
    quantity: number;
    unitPrice?: number;
    subtotal: number;
    cover?: string | null;
  };
  actions?: ReactNode;
  titleUrl?: string;
  unavailableReason?: string;
}

export function GameLineCard({ item, actions, titleUrl, unavailableReason }: GameLineCardProps) {
  const title = item.title;
  const cover = coverUrl(item.cover) || COVER_FALLBACK;
  const Title = actions ? "h2" : "h3";
  const layout = actions
    ? "grid-cols-[4.5rem_minmax(0,1fr)] sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-5 sm:p-4"
    : "grid-cols-[3.5rem_minmax(0,1fr)] sm:grid-cols-[4.5rem_minmax(0,1fr)]";

  return (
    <li className={`grid items-start gap-3 rounded-2xl border border-divider bg-surface p-3 ${layout}`}>
      <img
        key={cover}
        src={cover}
        alt={cover === COVER_FALLBACK ? "" : `Portada de ${title}`}
        loading="lazy"
        decoding="async"
        onError={alFallarPortada}
        className="aspect-2/3 w-full rounded-lg bg-supporting object-cover sm:rounded-xl"
      />
      <div className="flex min-w-0 flex-col items-start gap-3 self-stretch py-0.5">
        <div className="flex w-full flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 grow basis-24">
            {item.platform && (
              <p className="mb-1 text-xs font-semibold tracking-wide text-primary">{item.platform}</p>
            )}
            <Title className="wrap-anywhere text-base font-bold text-content sm:text-lg">
              {titleUrl ? (
                <Link to={titleUrl} className="rounded-sm hover:text-primary hover:underline">
                  {title}
                </Link>
              ) : title}
            </Title>
            {!actions && (
              <p className="mt-1 text-xs text-secondary-content">
                {item.unitPrice === undefined
                  ? `${item.quantity} ${item.quantity === 1 ? "unidad" : "unidades"}`
                  : `${item.quantity} × ${formatMoney(item.unitPrice)}`}
              </p>
            )}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-base font-extrabold text-content sm:text-lg">{formatMoney(item.subtotal)}</p>
            {actions && item.quantity > 1 && item.unitPrice !== undefined && <p className="text-xs text-muted">{formatMoney(item.unitPrice)} por unidad</p>}
          </div>
        </div>
        {unavailableReason && <p className="text-sm text-danger">{unavailableReason}</p>}
        {actions}
      </div>
    </li>
  );
}
