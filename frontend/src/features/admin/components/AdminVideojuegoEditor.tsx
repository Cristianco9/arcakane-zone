import { useEffect, useState, type FormEvent } from "react";
import { Button } from "../../../components/ui/Button";
import type {
  CatalogOption,
  EstadoPublicacion,
  RegistroIntegralInput,
  VideojuegoAdmin,
  VideojuegoPatch,
} from "../api/catalogo";
import { fieldError, nestedFieldError } from "../api/client";
import { Failure, Input, panel } from "./AccountFields";
import { AdminOfertaFields } from "./AdminOfertaFields";
import { emptyOferta, type OfertaDraft } from "./ofertaDraft";
import { useRegistroIntegral, useUpdateVideojuego } from "../hooks/useAdminCatalogo";
import {
  videojuegoFormSchema,
  zodErrorMap,
  type VideojuegoFormValues,
} from "../validation/videojuego";

interface AdminVideojuegoEditorProps {
  juego?: VideojuegoAdmin;
  categorias: CatalogOption[];
  generos: CatalogOption[];
  plataformas: CatalogOption[];
  estados: EstadoPublicacion[];
  done: (juego: VideojuegoAdmin) => void;
  cancel: () => void;
}

const textareaClass =
  "block w-full rounded-lg border border-slate-600 bg-ink-950 px-3 py-2 text-slate-100 focus-visible:outline-brand-300";

const ofertaCampos = [
  "plataforma",
  "sku",
  "precio_vigente",
  "stock",
  "estado_publicacion",
] as const;

function apiErrorsOferta(error: unknown, index: number) {
  const result: Record<string, string> = {};
  for (const campo of ofertaCampos) {
    const message = nestedFieldError(error, ["ofertas", index, campo]);
    if (message) result[`ofertas.${index}.${campo}`] = message;
  }
  return result;
}

export function AdminVideojuegoEditor({
  juego,
  categorias,
  generos,
  plataformas,
  estados,
  done,
  cancel,
}: AdminVideojuegoEditorProps) {
  const estadoPredeterminado =
    estados.find((estado) => estado.codigo === "publicado")?.codigo ??
    estados[0]?.codigo ??
    "";
  const [selectedCategorias, setSelectedCategorias] = useState<number[]>(
    juego?.categorias ?? [],
  );
  const [selectedGeneros, setSelectedGeneros] = useState<number[]>(
    juego?.generos ?? [],
  );
  const [activo, setActivo] = useState(juego?.activo ?? true);
  const [imagen, setImagen] = useState(juego?.imagen_url ?? "");
  const [ofertas, setOfertas] = useState<OfertaDraft[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [localError, setLocalError] = useState("");
  const [dirty, setDirty] = useState(false);
  const [nextKey, setNextKey] = useState(1);

  const registro = useRegistroIntegral(done);
  const actualizacion = useUpdateVideojuego(done);
  const pending = registro.isPending || actualizacion.isPending;
  const error = registro.error ?? actualizacion.error;

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function marcarCambio() {
    setDirty(true);
  }

  function alternar(
    valores: number[],
    setValores: (valor: number[]) => void,
    id: number,
    marcado: boolean,
  ) {
    setValores(
      marcado ? [...valores.filter((item) => item !== id), id] : valores.filter((item) => item !== id),
    );
    marcarCambio();
  }

  function agregarOferta() {
    setOfertas((previous) => [
      ...previous,
      { ...emptyOferta(estadoPredeterminado), key: `oferta-${nextKey}` },
    ]);
    setNextKey((value) => value + 1);
    marcarCambio();
  }

  function quitarOferta(key: string) {
    setOfertas((previous) => previous.filter((oferta) => oferta.key !== key));
    marcarCambio();
  }

  function actualizarOferta(key: string, patch: Partial<OfertaDraft>) {
    setOfertas((previous) =>
      previous.map((oferta) =>
        oferta.key === key ? { ...oferta, ...patch } : oferta,
      ),
    );
    marcarCambio();
  }

  function salir() {
    if (dirty && !window.confirm("Hay cambios sin guardar. ¿Descartarlos?")) return;
    cancel();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const crudo = {
      titulo: String(data.get("titulo") ?? ""),
      desarrollador: String(data.get("desarrollador") ?? ""),
      descripcion: String(data.get("descripcion") ?? ""),
      fecha_lanzamiento: String(data.get("fecha_lanzamiento") ?? ""),
      imagen_url: imagen,
      categorias: selectedCategorias,
      generos: selectedGeneros,
      activo,
      ofertas: ofertas.map((oferta) => ({
        plataforma: oferta.plataforma,
        sku: oferta.sku,
        precio_vigente: oferta.precio_vigente,
        stock: oferta.stock,
        estado_publicacion: oferta.estado_publicacion,
      })),
    };
    const parsed = videojuegoFormSchema.safeParse(crudo);
    if (!parsed.success) {
      setErrors(zodErrorMap(parsed.error));
      setLocalError("Revisa los campos marcados antes de continuar.");
      return;
    }
    setErrors({});
    setLocalError("");
    const values = parsed.data;
    const fecha = values.fecha_lanzamiento || null;

    if (juego) {
      const body: VideojuegoPatch = {
        titulo: values.titulo,
        desarrollador: values.desarrollador,
        descripcion: values.descripcion,
        imagen_url: values.imagen_url,
        fecha_lanzamiento: fecha,
        categorias: values.categorias,
        generos: values.generos,
        activo: values.activo,
      };
      if (!window.confirm(`¿Guardar los cambios de "${juego.titulo}"?`)) return;
      actualizacion.mutate({ id: juego.id, body });
      return;
    }

    const body: RegistroIntegralInput = {
      ...values,
      fecha_lanzamiento: fecha,
      ofertas: values.ofertas.map((oferta) => ({
        ...oferta,
        stock: Number(oferta.stock),
      })),
    };
    const resumen = values.ofertas.length
      ? `Título: ${values.titulo}\nOfertas: ${values.ofertas.length} (${values.ofertas
          .map(
            (oferta) =>
              plataformas.find((plataforma) => plataforma.id === oferta.plataforma)
                ?.nombre ?? "plataforma",
          )
          .join(", ")})`
      : `Título: ${values.titulo}\nSin ofertas`;
    if (!window.confirm(`¿Registrar el videojuego?\n\n${resumen}`)) return;
    registro.mutate(body);
  }

  const offerGlobalError = nestedFieldError(error, ["ofertas"]);

  return (
    <form className={panel} onSubmit={submit} onChange={marcarCambio} noValidate>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">
          {juego ? `Editar ${juego.titulo}` : "Registrar videojuego"}
        </h2>
        <span className="text-xs uppercase tracking-wide text-slate-400">
          Ficha del título
        </span>
      </div>

      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Título"
          name="titulo"
          placeholder="Ej. Chrono Forge"
          defaultValue={juego?.titulo}
          required
          maxLength={200}
          error={errors.titulo ?? fieldError(error, "titulo")}
        />
        <Input
          label="Desarrollador"
          name="desarrollador"
          placeholder="Nombre del estudio"
          defaultValue={juego?.desarrollador}
          maxLength={150}
          error={errors.desarrollador ?? fieldError(error, "desarrollador")}
        />
        <Input
          label="Fecha de lanzamiento"
          name="fecha_lanzamiento"
          type="date"
          defaultValue={juego?.fecha_lanzamiento}
          error={errors.fecha_lanzamiento ?? fieldError(error, "fecha_lanzamiento")}
        />
        <Input
          label="URL de portada"
          name="imagen_url"
          type="url"
          value={imagen}
          placeholder="https://…"
          aria-invalid={Boolean(errors.imagen_url ?? fieldError(error, "imagen_url"))}
          onChange={(event) => {
            setImagen(event.target.value);
            marcarCambio();
          }}
          error={errors.imagen_url ?? fieldError(error, "imagen_url")}
        />
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div>
          <label htmlFor="videojuego-descripcion">Descripción</label>
          <textarea
            id="videojuego-descripcion"
            name="descripcion"
            placeholder="Historia, modos de juego y características"
            className={textareaClass}
            defaultValue={juego?.descripcion}
            rows={4}
            disabled={pending}
            aria-invalid={Boolean(fieldError(error, "descripcion"))}
          />
          {fieldError(error, "descripcion") ? (
            <p role="alert" className="text-sm text-rose-300">
              {fieldError(error, "descripcion")}
            </p>
          ) : null}
        </div>
        {imagen ? (
          <img
            src={imagen}
            alt="Vista previa de la portada"
            className="h-28 w-20 rounded-lg border border-white/10 object-cover"
          />
        ) : null}
      </div>

      <fieldset disabled={pending} className="space-y-2">
        <legend className="font-semibold">Categorías</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {categorias.map((categoria) => (
            <label key={categoria.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="categorias"
                value={categoria.id}
                checked={selectedCategorias.includes(categoria.id)}
                onChange={(event) =>
                  alternar(
                    selectedCategorias,
                    setSelectedCategorias,
                    categoria.id,
                    event.target.checked,
                  )
                }
              />
              {categoria.nombre}
            </label>
          ))}
        </div>
        {(errors.categorias ?? fieldError(error, "categorias")) ? (
          <p role="alert" className="text-sm text-rose-300">
            {errors.categorias ?? fieldError(error, "categorias")}
          </p>
        ) : null}
      </fieldset>

      <fieldset disabled={pending} className="space-y-2">
        <legend className="font-semibold">Géneros</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {generos.map((genero) => (
            <label key={genero.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="generos"
                value={genero.id}
                checked={selectedGeneros.includes(genero.id)}
                onChange={(event) =>
                  alternar(
                    selectedGeneros,
                    setSelectedGeneros,
                    genero.id,
                    event.target.checked,
                  )
                }
              />
              {genero.nombre}
            </label>
          ))}
        </div>
        {(errors.generos ?? fieldError(error, "generos")) ? (
          <p role="alert" className="text-sm text-rose-300">
            {errors.generos ?? fieldError(error, "generos")}
          </p>
        ) : null}
      </fieldset>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="activo"
          checked={activo}
          onChange={(event) => {
            setActivo(event.target.checked);
            marcarCambio();
          }}
        />
        Videojuego activo (visible en el catálogo público)
      </label>

      {!juego ? (
        <section className="space-y-3 rounded-xl border border-brand-400/20 bg-brand-500/5 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold">Ofertas por plataforma</h3>
              <p className="text-sm text-slate-400">
                Cada oferta define el precio, SKU, stock y publicación de una
                plataforma. Puedes registrar el título sin ofertas.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              disabled={pending || !plataformas.length}
              onClick={agregarOferta}
            >
              Agregar oferta
            </Button>
          </div>
          {ofertas.length === 0 ? (
            <p className="text-sm text-slate-400">
              Sin ofertas. Se guardará solo la ficha del videojuego.
            </p>
          ) : null}
          {ofertas.map((oferta, index) => (
            <div
              key={oferta.key}
              className="space-y-3 rounded-lg border border-white/10 bg-ink-950/40 p-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-slate-200">
                  Oferta {index + 1}
                </h4>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={pending}
                  onClick={() => quitarOferta(oferta.key)}
                >
                  Quitar
                </Button>
              </div>
              <AdminOfertaFields
                draft={oferta}
                prefix={`ofertas.${index}`}
                plataformas={plataformas}
                estados={estados}
                errors={{ ...errors, ...apiErrorsOferta(error, index) }}
                disabled={pending}
                onChange={(patch) => actualizarOferta(oferta.key, patch)}
              />
            </div>
          ))}
          {offerGlobalError ? (
            <p role="alert" className="text-sm text-rose-300">
              {offerGlobalError}
            </p>
          ) : null}
        </section>
      ) : null}

      {localError ? (
        <p role="alert" className="text-sm text-rose-300">
          {localError}
        </p>
      ) : null}
      <Failure error={error} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending
            ? "Guardando…"
            : juego
              ? "Guardar cambios"
              : "Registrar videojuego"}
        </Button>
        <Button variant="secondary" disabled={pending} onClick={salir}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

export type { VideojuegoFormValues };
