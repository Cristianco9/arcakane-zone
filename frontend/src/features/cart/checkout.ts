import { z } from "zod";
import { apiRequest } from "@/lib/http";
import { normalizeCart } from "./api";

const amount = z.string().regex(/^\d+\.\d{2}$/);
const paymentOption = z.object({
  code: z.string().min(1),
  label: z.string().min(1),
  instructions: z.string().min(1),
});
const cartWarning = z.object({ mensaje: z.string() });
const reviewSchema = z.object({
  cart: z.object({
    id: z.number().int().positive().nullable(),
    total: amount,
    total_items: z.number().int().nonnegative(),
    detalles: z.array(z.looseObject({
      id: z.number().int(),
      cantidad: z.number().int().positive(),
      precio_unitario: amount,
      disponible: z.boolean(),
    })),
    advertencias: z.array(cartWarning),
  }),
  revision: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  payment_methods: z.array(paymentOption).min(1),
});
const confirmationSchema = z.object({
  order_id: z.number().int().positive(),
  total: amount,
  payment_status: z.enum(["pending", "paid", "cancelled"]),
  payment_method: paymentOption,
});

const requiredText = (max: number) =>
  z.string().trim().min(1, "Completa este campo.").max(max);

export const checkoutFields = z.object({
  recipient_name: requiredText(150),
  email: z.string().trim().max(254).email("Introduce un correo electrónico válido."),
  phone: z.string().trim().max(30).refine(
    (value) => /^\+?[0-9 ().-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, "")),
    "Introduce un teléfono válido de 7 a 15 dígitos.",
  ),
  country: requiredText(100),
  region: requiredText(100),
  city: requiredText(100),
  street_address: requiredText(250),
  address_details: z.string().trim().max(150),
  delivery_instructions: z.string().trim().max(500),
  postal_code: z.string().trim().max(20).refine(
    (value) => value === "" || /^[A-Za-z0-9][A-Za-z0-9 -]*$/.test(value),
    "Introduce un código postal válido.",
  ),
  payment_method: z.string().min(1, "Selecciona un método de pago."),
});

export type CheckoutFields = z.infer<typeof checkoutFields>;

export const checkoutFieldErrors = z.record(z.string(), z.array(z.string()));
export const checkoutConflict = z.object({ ajustes: z.array(cartWarning) });

export async function fetchCheckout(token: string, signal?: AbortSignal) {
  const review = reviewSchema.parse(await apiRequest<unknown>("/checkout/", { token, signal }));
  return {
    cart: normalizeCart(review.cart),
    cartId: review.cart.id,
    revision: review.revision,
    paymentMethods: review.payment_methods,
    warnings: review.cart.advertencias.map(({ mensaje }) => mensaje),
  };
}

export async function submitCheckout(
  token: string,
  cartId: number,
  revision: string,
  fields: CheckoutFields,
) {
  const response = await apiRequest<unknown>("/checkout/", {
    method: "POST",
    token,
    body: JSON.stringify({ ...fields, cart_id: cartId, revision }),
  });
  const confirmation = confirmationSchema.safeParse(response);
  if (!confirmation.success) {
    throw new Error("No pudimos leer la confirmación. Puedes reintentar o consultar tus pedidos.");
  }
  return confirmation.data;
}
