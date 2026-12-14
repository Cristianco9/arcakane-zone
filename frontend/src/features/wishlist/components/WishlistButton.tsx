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
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        withLabel ? "px-3 py-2" : "h-9 w-9",
        active
          ? "border-secondary bg-secondary-tint text-secondary hover:bg-secondary-tint"
          : "border-divider text-muted hover:border-secondary hover:bg-subtle hover:text-secondary",
        className,
      )}
    >
      <HeartIcon className={cn("h-4 w-4", active && "fill-current")} />
      {withLabel ? <span>{active ? "En favoritos" : "Favorito"}</span> : null}
    </button>
  );
}
