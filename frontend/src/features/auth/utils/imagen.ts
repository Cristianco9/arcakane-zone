export const TIPOS_IMAGEN_PERMITIDOS = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const TAMANO_MAXIMO_FOTO = 2 * 1024 * 1024;

/** Valida tipo y tamaño de la imagen antes de enviarla al backend. */
export function validarFoto(archivo: File): string | null {
  if (
    !TIPOS_IMAGEN_PERMITIDOS.includes(
      archivo.type as (typeof TIPOS_IMAGEN_PERMITIDOS)[number],
    )
  ) {
    return "Formato no válido. Usa una imagen JPG, PNG o WebP.";
  }
  if (archivo.size > TAMANO_MAXIMO_FOTO) {
    return "La imagen supera el tamaño máximo de 2 MB.";
  }
  return null;
}
