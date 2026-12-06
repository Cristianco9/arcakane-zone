import { useState, type FormEvent } from "react";
import { Button } from "../../../components/ui/Button";
import type {
  CatalogOption,
  EstadoPublicacion,
  OfertaAdmin,
  OfertaInput,
  VideojuegoAdmin,
} from "../api/catalogo";
import { fieldError } from "../api/client";
import { Failure, panel } from "./AccountFields";
import { AdminOfertaFields } from "./AdminOfertaFields";
import { emptyOferta, type OfertaDraft } from "./ofertaDraft";
import { useCreateOferta, useUpdateOferta } from "../hooks/useAdminCatalogo";
import { ofertaFormSchema, zodErrorMap } from "../validation/videojuego";

interface AdminOfertaEditorProps {
  videojuego: VideojuegoAdmin;
  oferta?: OfertaAdmin;
  plataformas: CatalogOption[];
  estados: EstadoPublicacion[];
  done: (oferta: OfertaAdmin) => void;
  cancel: () => void;
}

const campos = [
  "plataforma",
  "sku",
  "precio_vigente",
  "stock",
  "estado_publicacion",
] as const;

export function AdminOfertaEditor({
  videojuego,
  oferta,
  plataformas,
  estados,
  done,
  cancel,
}: AdminOfertaEditorProps) {
  const estadoPredeterminado =
    oferta?.estado_publicacion ??
    estados.find((estado) => estado.codigo === "publicado")?.codigo ??
    estados[0]?.codigo ??
    "";
  const [draft, setDraft] = useState<OfertaDraft>(() =>
    oferta
      ? {
          key: `oferta-${oferta.id}`,
          plataforma: oferta.plataforma,
          sku: oferta.sku,
          precio_vigente: oferta.precio_vigente,
          stock: String(oferta.stock),
          estado_publicacion: estadoPredeterminado,
        }
      : emptyOferta(estadoPredeterminado),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [localError, setLocalError] = useState("");
  const [dirty, setDirty] = useState(false);

  const creacion = useCreateOferta(done);
  const actualizacion = useUpdateOferta(done);
  const save = oferta ? actualizacion : creacion;
  const pending = creacion.isPending || actualizacion.isPending;
  const error = creacion.error ?? actualizacion.error;

  function cambiar(patch: Partial<OfertaDraft>) {
    setDraft((previous) => ({ ...previous, ...patch }));
    setDirty(true);
  }

  function salir() {
    if (dirty && !window.confirm("Hay cambios sin guardar. ¿Descartarlos?")) return;
    cancel();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const parsed = ofertaFormSchema.safeParse({
      plataforma: draft.plataforma,
      sku: draft.sku,
      precio_vigente: draft.precio_vigente,
      stock: draft.stock,
      estado_publicacion: draft.estado_publicacion,
    });
    if (!parsed.success) {
      setErrors(zodErrorMap(parsed.error));
      setLocalError("Revisa los campos marcados antes de continuar.");
      return;
    }
    setErrors({});
    setLocalError("");
    const body: OfertaInput = {
      ...parsed.data,
      stock: Number(parsed.data.stock),
    };
    const accion = oferta ? "Guardar los cambios de la oferta" : "Agregar la oferta";
    if (!window.confirm(`¿${accion}?`)) return;
    if (oferta) actualizacion.mutate({ id: oferta.id, body });
    else creacion.mutate({ videojuego: videojuego.id, body });
  }

  const erroresApi = { ...errors };
  for (const campo of campos) {
    const message = fieldError(error, campo);
    if (message) erroresApi[`oferta.${campo}`] = message;
  }
  const errorGlobal =
    fieldError(error, "non_field_errors") ?? fieldError(error, "detail");

  return (
    <form className={panel} onSubmit={submit} onChange={() => setDirty(true)} noValidate>
      <h3 className="text-lg font-semibold">
        {oferta ? "Editar oferta" : `Agregar oferta a ${videojuego.titulo}`}
      </h3>
      <AdminOfertaFields
        draft={draft}
        prefix="oferta"
        plataformas={plataformas}
        estados={estados}
        errors={erroresApi}
        disabled={pending}
        onChange={cambiar}
      />
      {localError ? (
        <p role="alert" className="text-sm text-rose-300">
          {localError}
        </p>
      ) : null}
      {errorGlobal ? (
        <p role="alert" className="text-sm text-rose-300">
          {errorGlobal}
        </p>
      ) : null}
      <Failure error={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending || !save.isIdle}>
          {pending ? "Guardando…" : oferta ? "Guardar oferta" : "Agregar oferta"}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={salir}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
