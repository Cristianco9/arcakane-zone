import { Link } from "react-router-dom";
import { routes } from "../../../app/routes";
import { Badge } from "../../../components/ui/Badge";
import { alFallarPortada } from "../../catalog/cover";
import {
  formatReleaseDate,
  tieneDetalle,
  type ClassifiedRelease,
} from "../releases";

export function ReleaseCard({ release }: { release: ClassifiedRelease }) {
  const { product, fecha, kind } = release;
  const proximo = kind === "proximo";

  const contenido = (
    <>
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-supporting">
        {product.cover ? (
          <img
            src={product.cover}
            alt={`Portada de ${product.title}`}
            loading="lazy"
            onError={alFallarPortada}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105 motion-reduce:transition-none"
          />
        ) : (
          <div
            aria-hidden="true"
            className="h-full w-full bg-supporting"
          />
        )}
        <span className="absolute left-2 top-2">
          <Badge tone={proximo ? "brand" : "success"}>
            {proximo ? "Próximo" : "Ya disponible"}
          </Badge>
        </span>
      </div>

      <div className="flex flex-1 flex-col px-1 pb-1 pt-3">
        <h3 className="line-clamp-2 text-sm font-bold text-content">
          {product.title}
        </h3>
        <p className="mt-1 text-xs text-muted">
          {product.developer || "Arcakane Zone"}
        </p>
        <p className="mt-auto pt-3 text-xs font-semibold uppercase tracking-wider text-primary">
          {proximo ? "Llega el" : "Estrenado el"} {formatReleaseDate(fecha)}
        </p>
      </div>
    </>
  );

  const clases =
    "group flex h-full flex-col rounded-2xl border border-divider bg-surface p-3 transition duration-300 hover:border-primary hover:bg-supporting motion-reduce:transition-none";

  if (!tieneDetalle(product)) {
    return <article className={clases}>{contenido}</article>;
  }

  return (
    <article className="h-full">
      <Link
        to={routes.productDetail(product.id)}
        aria-label={`Ver detalle de ${product.title}`}
        className={clases}
      >
        {contenido}
      </Link>
    </article>
  );
}
