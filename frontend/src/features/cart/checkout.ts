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

const shippingAndPaymentFields = z.object({
  recipient_name: requiredText(150),
  email: z.string().trim().max(254).email("Introduce un correo electrónico válido."),
  phone: z.string().trim().max(30).refine(
    (value) => /^\+?[0-9 ().-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, "")),
    "Introduce un teléfono válido de 7 a 15 dígitos.",
  ),
  country: z.literal("Colombia"),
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

export const testCards = {
  visa: "4242 4242 4242 4242",
  mastercard: "5555 5555 5555 4444",
};

const cardBrand = z.enum(["visa", "mastercard"]);

function matchesCardBrand(number: string, brand: z.infer<typeof cardBrand>) {
  if (brand === "visa") {
    return /^4\d+$/.test(number) && [13, 16, 19].includes(number.length);
  }

  const prefix = Number(number.slice(0, 4));
  return /^\d{16}$/.test(number) && (/^5[1-5]/.test(number) || (prefix >= 2221 && prefix <= 2720));
}

function passesLuhn(number: string) {
  let sum = 0;
  for (let index = number.length - 1; index >= 0; index--) {
    const digit = Number(number[index]);
    const doubled = (number.length - index) % 2 === 0 ? digit * 2 : digit;
    sum += doubled > 9 ? doubled - 9 : doubled;
  }
  return sum % 10 === 0;
}

function validExpiry(value: string) {
  const match = /^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const today = new Date();
  const year = 2000 + Number(match[2]);
  return year * 12 + Number(match[1]) >= today.getFullYear() * 12 + today.getMonth() + 1;
}

export const checkoutFields = shippingAndPaymentFields.extend({
  card_brand: z.string().optional(),
  cardholder: z.string().optional(),
  card_number: z.string().optional(),
  card_expiry: z.string().optional(),
  card_cvc: z.string().optional(),
}).superRefine((fields, context) => {
  if (fields.payment_method !== "card_simulated") return;
  const brand = cardBrand.safeParse(fields.card_brand);
  const number = (fields.card_number ?? "").replace(/[\s-]/g, "");
  if (!brand.success) {
    context.addIssue({ code: "custom", path: ["card_brand"], message: "Selecciona Visa o Mastercard." });
  } else if (!number || !matchesCardBrand(number, brand.data)) {
    context.addIssue({ code: "custom", path: ["card_number"], message: "Revisa la longitud y la marca del número de tarjeta." });
  } else if (!passesLuhn(number)) {
    context.addIssue({ code: "custom", path: ["card_number"], message: "Revisa los dígitos del número de tarjeta." });
  }
  if (!fields.cardholder?.trim()) {
    context.addIssue({ code: "custom", path: ["cardholder"], message: "Completa el nombre del titular." });
  }
  if (!validExpiry(fields.card_expiry ?? "")) {
    context.addIssue({ code: "custom", path: ["card_expiry"], message: "Introduce una fecha vigente en formato MM/AA." });
  }
  if (!/^\d{3}$/.test(fields.card_cvc ?? "")) {
    context.addIssue({ code: "custom", path: ["card_cvc"], message: "Introduce un código de seguridad de 3 dígitos." });
  }
});

export type CheckoutFields = z.infer<typeof checkoutFields>;

export const checkoutFieldErrors = z.record(z.string(), z.array(z.string()));
export const checkoutConflict = z.object({ ajustes: z.array(cartWarning) });

const location = z.object({ codigo: z.string(), nombre: z.string().min(1) });
const locations = z.object({
  departamentos: z.array(location.extend({ municipios: z.array(location).min(1) })).min(1),
});

export async function fetchCheckoutLocations(token: string, signal?: AbortSignal) {
  const response = await apiRequest<unknown>("/checkout/ubicaciones/", { token, signal });
  return locations.parse(response).departamentos;
}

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
    body: JSON.stringify({
      ...shippingAndPaymentFields.parse(fields),
      ...(fields.payment_method === "card_simulated" && { card_brand: cardBrand.parse(fields.card_brand) }),
      cart_id: cartId,
      revision,
    }),
  });
  const confirmation = confirmationSchema.safeParse(response);
  if (!confirmation.success) {
    throw new Error("No pudimos leer la confirmación. Puedes reintentar o consultar tus pedidos.");
  }
  return confirmation.data;
}
