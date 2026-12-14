import { z } from "zod";

const urlPortada = z
  .string()
  .trim()
  .max(200, "La URL no puede superar 200 caracteres.")
  .refine(
    (value) => value === "" || /^https?:\/\/\S+$/i.test(value),
    "Ingresa una URL http(s) válida o déjala vacía.",
  );

export const ofertaFormSchema = z.object({
  plataforma: z.number().int().positive("Selecciona una plataforma."),
  sku: z
    .string()
    .trim()
    .min(1, "El SKU es obligatorio.")
    .max(50, "El SKU no puede superar 50 caracteres."),
  precio_vigente: z
    .string()
    .trim()
    .min(1, "El precio es obligatorio.")
    .refine(
      (value) =>
        /^\d+(\.\d{1,2})?$/.test(value) && Number(value) >= 0,
      "Usa un precio válido mayor o igual a 0 (máximo 2 decimales).",
    ),
  stock: z
    .string()
    .trim()
    .min(1, "El stock inicial es obligatorio.")
    .refine(
      (value) => /^\d+$/.test(value),
      "El stock debe ser un entero mayor o igual a 0.",
    ),
  estado_publicacion: z
    .string()
    .trim()
    .min(1, "Selecciona un estado de publicación."),
});

export const videojuegoFormSchema = z
  .object({
    titulo: z
      .string()
      .trim()
      .min(1, "El título es obligatorio.")
      .max(200, "El título no puede superar 200 caracteres."),
    desarrollador: z
      .string()
      .trim()
      .max(150, "El desarrollador no puede superar 150 caracteres."),
    descripcion: z.string().trim(),
    fecha_lanzamiento: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || /^\d{4}-\d{2}-\d{2}$/.test(value),
        "Usa una fecha con formato AAAA-MM-DD.",
      ),
    imagen_url: urlPortada,
    categorias: z
      .array(z.number().int().positive())
      .min(1, "Selecciona al menos una categoría."),
    generos: z
      .array(z.number().int().positive())
      .min(1, "Selecciona al menos un género."),
    activo: z.boolean(),
    ofertas: z.array(ofertaFormSchema),
  })
  .superRefine((value, context) => {
    const plataformas = new Map<number, number>();
    const skus = new Map<string, number>();
    value.ofertas.forEach((oferta, index) => {
      const plataformaPrevia = plataformas.get(oferta.plataforma);
      if (plataformaPrevia !== undefined) {
        context.addIssue({
          code: "custom",
          path: ["ofertas", index, "plataforma"],
          message: "No repitas la misma plataforma en dos ofertas.",
        });
      } else {
        plataformas.set(oferta.plataforma, index);
      }

      const sku = oferta.sku.trim().toUpperCase();
      if (!sku) return;
      const skuPrevio = skus.get(sku);
      if (skuPrevio !== undefined) {
        context.addIssue({
          code: "custom",
          path: ["ofertas", index, "sku"],
          message: "El SKU debe ser único entre las ofertas.",
        });
      } else {
        skus.set(sku, index);
      }
    });
  });

export type OfertaFormValues = z.infer<typeof ofertaFormSchema>;
export type VideojuegoFormValues = z.infer<typeof videojuegoFormSchema>;

/** Convierte un error de Zod en un mapa ``ruta.con.puntos -> mensaje``. */
export function zodErrorMap(error: z.ZodError): Record<string, string> {
  const map: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.map(String).join(".");
    if (key && !(key in map)) map[key] = issue.message;
  }
  return map;
}
