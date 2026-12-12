import { useId } from "react";
import type { CatalogOption, EstadoPublicacion } from "../api/catalogo";
import type { OfertaDraft } from "./ofertaDraft";

interface AdminOfertaFieldsProps {
  draft: OfertaDraft;
  prefix: string;
  plataformas: CatalogOption[];
  estados: EstadoPublicacion[];
  errors: Record<string, string>;
  disabled?: boolean;
  onChange: (patch: Partial<OfertaDraft>) => void;
}

const inputClass =
  "block w-full rounded-lg border border-control bg-elevated px-3 py-2 text-secondary-content focus-visible:outline-focus";

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="text-sm text-danger">
      {message}
    </p>
  );
}

export function AdminOfertaFields({
  draft,
  prefix,
  plataformas,
  estados,
  errors,
  disabled,
  onChange,
}: AdminOfertaFieldsProps) {
  const base = useId();
  const id = (name: string) => `${base}-${prefix}-${name}`;
  const error = (name: string) => errors[`${prefix}.${name}`];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <div>
        <label htmlFor={id("plataforma")}>Plataforma</label>
        <select
          id={id("plataforma")}
          className={inputClass}
          value={draft.plataforma || ""}
          disabled={disabled}
          aria-invalid={Boolean(error("plataforma"))}
          aria-describedby={error("plataforma") ? id("plataforma-error") : undefined}
          onChange={(event) => onChange({ plataforma: Number(event.target.value) })}
        >
          <option value="">Selecciona plataforma</option>
          {plataformas.map((plataforma) => (
            <option key={plataforma.id} value={plataforma.id}>
              {plataforma.nombre}
              {plataforma.activo ? "" : " (inactiva)"}
            </option>
          ))}
        </select>
        <FieldError id={id("plataforma-error")} message={error("plataforma")} />
      </div>

      <div>
        <label htmlFor={id("sku")}>SKU</label>
        <input
          id={id("sku")}
          className={inputClass}
          value={draft.sku}
          placeholder="Ej. AZ-001-PC"
          disabled={disabled}
          required
          maxLength={50}
          aria-invalid={Boolean(error("sku"))}
          aria-describedby={error("sku") ? id("sku-error") : undefined}
          onChange={(event) => onChange({ sku: event.target.value })}
        />
        <FieldError id={id("sku-error")} message={error("sku")} />
      </div>

      <div>
        <label htmlFor={id("precio")}>Precio vigente</label>
        <input
          id={id("precio")}
          className={inputClass}
          value={draft.precio_vigente}
          placeholder="Ej. 49900.00"
          disabled={disabled}
          required
          inputMode="decimal"
          aria-invalid={Boolean(error("precio_vigente"))}
          aria-describedby={error("precio_vigente") ? id("precio-error") : undefined}
          onChange={(event) => onChange({ precio_vigente: event.target.value })}
        />
        <FieldError id={id("precio-error")} message={error("precio_vigente")} />
      </div>

      <div>
        <label htmlFor={id("stock")}>Stock inicial</label>
        <input
          id={id("stock")}
          className={inputClass}
          value={draft.stock}
          placeholder="Ej. 12"
          disabled={disabled}
          required
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          aria-invalid={Boolean(error("stock"))}
          aria-describedby={error("stock") ? id("stock-error") : undefined}
          onChange={(event) => onChange({ stock: event.target.value })}
        />
        <FieldError id={id("stock-error")} message={error("stock")} />
      </div>

      <div>
        <label htmlFor={id("estado")}>Estado de publicación</label>
        <select
          id={id("estado")}
          className={inputClass}
          value={draft.estado_publicacion}
          disabled={disabled}
          aria-invalid={Boolean(error("estado_publicacion"))}
          aria-describedby={
            error("estado_publicacion") ? id("estado-error") : undefined
          }
          onChange={(event) =>
            onChange({ estado_publicacion: event.target.value })
          }
        >
          <option value="">Selecciona estado</option>
          {estados.map((estado) => (
            <option key={estado.codigo} value={estado.codigo}>
              {estado.nombre}
            </option>
          ))}
        </select>
        <FieldError id={id("estado-error")} message={error("estado_publicacion")} />
      </div>
    </div>
  );
}
