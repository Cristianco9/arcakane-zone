import { HeartIcon } from "../../../components/icons";
import { cn } from "../../../lib/cn";
import { useWishlist } from "../WishlistContext";

interface WishlistButtonProps {
  productId: string;
  productTitle: string;
  /** Muestra el texto junto al corazón además del estado visual. */
  withLabel?: boolean;
  className?: string;
}

export function WishlistButton({
  productId,
  productTitle,
  withLabel = false,
  className,
}: WishlistButtonProps) {
  const { has, toggle } = useWishlist();
  const active = has(productId);
  const label = active
    ? `Quitar ${productTitle} de favoritos`
    : `Agregar ${productTitle} a favoritos`;

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      title={label}
      onClick={() => toggle(productId)}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg border text-xs font-semibold transition motion-reduce:transition-none",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300",
        withLabel ? "px-3 py-2" : "h-9 w-9",
        active
          ? "border-rose-400/50 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25"
          : "border-white/10 text-slate-400 hover:border-rose-300/50 hover:bg-white/5 hover:text-rose-200",
        className,
      )}
    >
      <HeartIcon className={cn("h-4 w-4", active && "fill-current")} />
      {withLabel ? <span>{active ? "En favoritos" : "Favorito"}</span> : null}
    </button>
  );
}
