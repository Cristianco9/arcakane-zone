import { TableViewport } from "@/components/ui/TableViewport";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { formatPrice } from "../../../lib/format";
import type {
  CatalogOption,
  OfertaAdmin,
  VideojuegoAdmin,
} from "../api/catalogo";
import { panel } from "./AccountFields";

interface AdminVideojuegoCardProps {
  juego: VideojuegoAdmin;
  categorias: CatalogOption[];
  generos: CatalogOption[];
  plataformas: CatalogOption[];
  onEdit: () => void;
  onAddOffer: () => void;
  onEditOffer: (oferta: OfertaAdmin) => void;
}

function nombreDe(opciones: CatalogOption[], id: number) {
  return opciones.find((opcion) => opcion.id === id)?.nombre ?? `#${id}`;
}

function precio(value: string) {
  const numero = Number(value);
  return Number.isFinite(numero) ? formatPrice(numero) : value;
}

export function AdminVideojuegoCard({
  juego,
  categorias,
  generos,
  plataformas,
  onEdit,
  onAddOffer,
  onEditOffer,
}: AdminVideojuegoCardProps) {
  const portada = juego.imagen_url || juego.portada;

  return (
    <li className={`min-w-0 ${panel}`}>
      <div className="flex flex-col gap-4 sm:flex-row">
        {portada ? (
          <img
            src={portada}
            alt={`Portada de ${juego.titulo}`}
            className="h-32 w-24 shrink-0 rounded-lg border border-divider object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex h-32 w-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-divider text-xs text-muted"
          >
            Sin portada
          </div>
        )}

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="min-w-0 wrap-anywhere text-lg font-semibold text-content">
              {juego.titulo}
            </h2>
            <Badge tone={juego.activo ? "success" : "neutral"}>
              {juego.activo ? "Activo" : "Inactivo"}
            </Badge>
          </div>

          <p className="text-sm text-muted">
            {juego.desarrollador || "Sin desarrollador"}
            {juego.fecha_lanzamiento
              ? ` · Lanzamiento ${juego.fecha_lanzamiento}`
              : ""}
          </p>

          <div className="flex flex-wrap gap-1">
            {juego.categorias.map((id) => (
              <Badge key={`categoria-${id}`} tone="brand">
                {nombreDe(categorias, id)}
              </Badge>
            ))}
            {juego.generos.map((id) => (
              <Badge key={`genero-${id}`} tone="aqua">
                {nombreDe(generos, id)}
              </Badge>
            ))}
            {!juego.categorias.length && !juego.generos.length ? (
              <span className="text-sm text-muted">
                Sin categorías ni géneros.
              </span>
            ) : null}
          </div>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-secondary-content">
              Ofertas por plataforma
            </h3>
            {juego.ofertas.length === 0 ? (
              <p className="text-sm text-muted">
                Sin ofertas registradas para este título.
              </p>
            ) : (
              <TableViewport label="Ofertas por plataforma">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-muted">
                    <tr>
                      <th className="px-2 py-1">Plataforma</th>
                      <th className="px-2 py-1">SKU</th>
                      <th className="px-2 py-1">Precio</th>
                      <th className="px-2 py-1">Stock</th>
                      <th className="px-2 py-1">Estado</th>
                      <th className="px-2 py-1">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {juego.ofertas.map((oferta) => (
                      <tr key={oferta.id} className="border-t border-divider">
                        <td className="px-2 py-1 text-secondary-content">
                          {oferta.plataforma_nombre ||
                            nombreDe(plataformas, oferta.plataforma)}
                        </td>
                        <td className="px-2 py-1 text-secondary-content">{oferta.sku}</td>
                        <td className="px-2 py-1 text-secondary-content">
                          {precio(oferta.precio_vigente)}
                        </td>
                        <td className="px-2 py-1 text-secondary-content">
                          {oferta.stock}
                        </td>
                        <td className="px-2 py-1 text-secondary-content">
                          {oferta.estado_publicacion}
                        </td>
                        <td className="px-2 py-1">
                          <Button
                            variant="ghost"
                            onClick={() => onEditOffer(oferta)}
                          >
                            Editar oferta
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableViewport>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onEdit}>
              Editar videojuego
            </Button>
            <Button variant="secondary" onClick={onAddOffer}>
              Agregar oferta
            </Button>
          </div>
        </div>
      </div>
    </li>
  );
}
