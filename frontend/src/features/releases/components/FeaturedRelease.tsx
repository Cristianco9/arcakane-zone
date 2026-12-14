import { Link } from "react-router-dom";
import { routes } from "../../../app/routes";
import { Badge } from "../../../components/ui/Badge";
import { ButtonLink } from "../../../components/ui/Button";
import { alFallarPortada } from "../../catalog/cover";
import { formatReleaseDate, tieneDetalle, type ClassifiedRelease } from "../releases";

/** Lanzamiento más cercano, con más espacio y jerarquía que una tarjeta. */
export function FeaturedRelease({ release }: { release: ClassifiedRelease }) {
  const { product, fecha } = release;

  const portada = (
    <div className="relative aspect-[4/3] bg-supporting md:aspect-auto md:h-full md:min-h-[300px]">
      {product.cover ? (
        <img
          src={product.cover}
          alt={`Portada de ${product.title}`}
          onError={alFallarPortada}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="h-full w-full bg-supporting"
        />
      )}
    </div>
  );

  return (
    <article className="overflow-hidden rounded-3xl border border-divider bg-surface md:grid md:grid-cols-[minmax(0,300px)_1fr]">
      {tieneDetalle(product) ? (
        <Link
          to={routes.productDetail(product.id)}
          aria-label={`Ver detalle de ${product.title}`}
          className="block"
        >
          {portada}
        </Link>
      ) : (
        portada
      )}

      <div className="flex flex-col p-6 sm:p-8">
        <Badge tone="brand" className="self-start">
          El siguiente en llegar
        </Badge>
        <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-content sm:text-3xl">
          {product.title}
        </h3>
        <p className="mt-1 text-sm text-muted">
          {product.developer || "Arcakane Zone"}
        </p>
        <p className="mt-4 text-sm text-secondary-content">
          Fecha de lanzamiento:{" "}
          <strong className="font-semibold text-content">
            {formatReleaseDate(fecha)}
          </strong>
        </p>
        {product.description ? (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-muted">
            {product.description}
          </p>
        ) : null}
        <div className="mt-auto pt-6">
          <ButtonLink to={routes.productDetail(product.id)} size="sm">
            Ver detalle
          </ButtonLink>
        </div>
      </div>
    </article>
  );
}
