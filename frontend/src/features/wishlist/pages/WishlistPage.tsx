import { useMemo } from "react";
import { routes } from "../../../app/routes";
import { LoadingFallback } from "../../../app/LoadingFallback";
import { PageHeader } from "../../../components/layout/PageHeader";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { useCatalogCategories, useCatalogProducts } from "../../catalog/api";
import { VideojuegoCard } from "../../catalog/components/VideojuegoCard";
import type { Product } from "../../catalog/types";
import { useWishlist } from "../WishlistContext";

export function WishlistPage() {
  const { ids } = useWishlist();
  // useCatalogProducts espera a las categorías; si esa consulta falla, la del
  // catálogo queda deshabilitada, así que su error debe mostrarse aquí.
  const categorias = useCatalogCategories();
  const catalog = useCatalogProducts();
  const cargando = (catalog.isPending || categorias.isPending) && !categorias.isError;
  const error = catalog.isError || categorias.isError;

  const products = useMemo<Product[]>(() => {
    const byId = new Map((catalog.data ?? []).map((product) => [product.id, product]));
    // Los ids guardados que ya no existen en el catálogo se ignoran:
    // se conservan por si el título vuelve a publicarse.
    return ids.flatMap((id) => {
      const product = byId.get(id);
      return product ? [product] : [];
    });
  }, [catalog.data, ids]);

  const sinCatalogo = ids.length > 0 && products.length === 0 && catalog.isSuccess;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <PageHeader
        eyebrow="Tu cuenta"
        title="Favoritos"
        description="Los títulos que guardaste para volver a ellos cuando quieras. La lista se conserva en este navegador."
      />

      <div className="mt-8">
        {ids.length === 0 ? (
          <EmptyState
            title="Tu lista de deseos está vacía"
            description="Guarda juegos con el corazón desde el catálogo o la ficha de cada título y aparecerán aquí."
            action={
              <ButtonLink to={routes.catalog}>Explorar el catálogo</ButtonLink>
            }
          />
        ) : cargando ? (
          <LoadingFallback />
        ) : error ? (
          <EmptyState
            title="No se pudieron cargar tus favoritos"
            description="No fue posible consultar el catálogo en este momento. Revisa tu conexión e inténtalo de nuevo."
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  void categorias.refetch();
                  void catalog.refetch();
                }}
              >
                Reintentar
              </Button>
            }
          />
        ) : sinCatalogo ? (
          <EmptyState
            title="Tus favoritos ya no están disponibles"
            description="Los títulos guardados no aparecen en el catálogo actual. Puedes descubrir otros juegos mientras tanto."
            action={<ButtonLink to={routes.catalog}>Explorar el catálogo</ButtonLink>}
          />
        ) : (
          <>
            <p role="status" className="text-sm text-slate-400">
              {products.length === 1
                ? "1 juego guardado"
                : `${products.length} juegos guardados`}
            </p>
            <ul className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {products.map((product) => (
                <li key={product.id}>
                  <VideojuegoCard product={product} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
