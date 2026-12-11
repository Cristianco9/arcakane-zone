import { useCallback, useRef, useState } from "react";
import { Controller, useForm, type FieldErrors } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { routes } from "@/app/routes";
import { Button, ButtonLink } from "@/components/ui/Button";
import { useAuth } from "@/features/auth/AuthContext";
import { TextField } from "@/features/auth/components/TextField";
import { OrderInvoice } from "@/features/orders/components/OrderInvoice";
import { formatMoney } from "@/lib/format";
import { ApiError } from "@/lib/http";
import { useCart } from "../CartContext";
import {
  checkoutConflict, checkoutFieldErrors, checkoutFields, fetchCheckout, submitCheckout,
  type CheckoutFields,
} from "../checkout";
import { CartReview } from "./CartReview";

const panel = "min-w-0 rounded-xl border border-white/10 bg-ink-900/60 p-5";
const textFields = [
  { name: "recipient_name", label: "Nombre completo del destinatario", autoComplete: "shipping name", maxLength: 150 },
  { name: "email", label: "Correo electrónico", type: "email", autoComplete: "shipping email", maxLength: 254 },
  { name: "phone", label: "Teléfono de contacto", type: "tel", autoComplete: "shipping tel", maxLength: 30 },
  { name: "country", label: "País", autoComplete: "shipping country-name", maxLength: 100 },
  { name: "region", label: "Departamento o estado", autoComplete: "shipping address-level1", maxLength: 100 },
  { name: "city", label: "Ciudad", autoComplete: "shipping address-level2", maxLength: 100 },
  { name: "street_address", label: "Dirección completa", autoComplete: "shipping address-line1", maxLength: 250 },
  { name: "address_details", label: "Apartamento, piso u otros detalles (opcional)", autoComplete: "shipping address-line2", maxLength: 150, optional: true },
  { name: "postal_code", label: "Código postal (si aplica)", autoComplete: "shipping postal-code", maxLength: 20, optional: true },
  { name: "delivery_instructions", label: "Instrucciones de entrega (opcional)", maxLength: 500, optional: true },
] as const satisfies readonly {
  name: keyof CheckoutFields;
  label: string;
  type?: string;
  autoComplete?: string;
  maxLength: number;
  optional?: boolean;
}[];

export function CheckoutPage() {
  const { user, token } = useAuth();
  const { refresh } = useCart();
  const [confirmation, setConfirmation] = useState<Awaited<ReturnType<typeof submitCheckout>>>();
  const [submissionError, setSubmissionError] = useState<string[]>([]);
  const submitting = useRef(false);
  const focusHeading = useCallback((heading: HTMLHeadingElement | null) => heading?.focus(), []);
  const review = useQuery({
    queryKey: ["checkout", user?.id],
    queryFn: ({ signal }) => fetchCheckout(token ?? "", signal),
    enabled: Boolean(token) && !confirmation,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });

  const { control, handleSubmit, setError, setFocus, formState: { errors, isSubmitting } } =
    useForm<CheckoutFields>({
      defaultValues: {
        recipient_name: "", email: user?.email ?? "", phone: "", country: "",
        region: "", city: "", street_address: "", address_details: "",
        delivery_instructions: "", postal_code: "", payment_method: "",
      },
      resolver: (values) => {
        const result = checkoutFields.safeParse(values);
        if (result.success) return { values: result.data, errors: {} };
        const fieldErrors: FieldErrors<CheckoutFields> = {};
        for (const { path, message } of result.error.issues) {
          const field = path[0] as keyof CheckoutFields;
          fieldErrors[field] ??= { type: "validation", message };
        }
        return { values: {}, errors: fieldErrors };
      },
    });

  const data = review.data;
  const hasUnavailableItems = data?.cart.items.some((item) => item.unavailableReason);
  const blocked = review.isFetching || review.isError || hasUnavailableItems;
  async function onSubmit(fields: CheckoutFields) {
    if (!token || !data?.cartId || !data.revision || blocked || submitting.current) return;
    if (!data.paymentMethods.some(({ code }) => code === fields.payment_method)) {
      setError("payment_method", { message: "Selecciona un método de pago disponible." }, { shouldFocus: true });
      return;
    }
    submitting.current = true;
    setSubmissionError([]);
    try {
      setConfirmation(await submitCheckout(token, data.cartId, data.revision, fields));
      void refresh();
    } catch (error) {
      const details = error instanceof ApiError ? checkoutFieldErrors.safeParse(error.details) : null;
      if (error instanceof ApiError && error.status === 400 && details?.success) {
        const names = [...textFields.map(({ name }) => name), "payment_method" as const];
        const invalid = names.filter((name) => details.data[name]?.length);
        for (const name of invalid) setError(name, { message: details.data[name][0] });
        if (invalid.length) {
          // Wait until the fieldset is enabled again before restoring focus.
          requestAnimationFrame(() => setFocus(invalid[0]));
        }
      }
      if (error instanceof ApiError && (error.status === 409 || error.status === 404)) {
        const conflict = checkoutConflict.safeParse(error.details);
        setSubmissionError([error.message, ...(conflict.success
          ? conflict.data.ajustes.map(({ mensaje }) => mensaje)
          : [])]);
        await review.refetch();
      } else {
        setSubmissionError([error instanceof Error ? error.message : "No se pudo confirmar el pedido."]);
      }
    } finally {
      submitting.current = false;
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <ol aria-label="Pasos de la compra" className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-300">
        <li><Link to={routes.cart} className="text-slate-200 underline">Volver al carrito</Link></li>
        <li aria-current={!confirmation ? "step" : undefined}>Envío y pago</li>
        <li aria-current={confirmation ? "step" : undefined}>Confirmación</li>
      </ol>
      {confirmation ? (
        <section className={`${panel} max-w-xl space-y-4`} aria-labelledby="checkout-confirmation">
          <h1 id="checkout-confirmation" ref={focusHeading} tabIndex={-1} className="text-2xl font-extrabold text-white">
            {confirmation.payment_status === "cancelled" ? "Pedido cancelado" : "Pedido confirmado"}
          </h1>
          <p className="text-slate-200">
            Pedido #{confirmation.order_id} · {formatMoney(confirmation.total)}
          </p>
          {confirmation.payment_status === "pending" && (
            <p className="text-slate-200">
              Pago pendiente mediante {confirmation.payment_method.label.toLowerCase()}. {confirmation.payment_method.instructions}
            </p>
          )}
          {confirmation.payment_status === "paid" && <p className="text-slate-200">Pago registrado.</p>}
          <OrderInvoice orderId={confirmation.order_id} />
          <ButtonLink variant="secondary" to={routes.pedidos}>Ver mis pedidos</ButtonLink>
        </section>
      ) : (
        <>
          <h1 className="text-2xl font-extrabold text-white">Finalizar pedido</h1>
          {submissionError.length > 0 && (
            <div role="alert" className="space-y-2 rounded-xl border border-rose-400/40 bg-rose-500/10 p-4 text-rose-200 [.light_&]:text-rose-800">
              <p>{submissionError[0]}</p>
              {submissionError.length > 1 && (
                <ul className="list-disc pl-5">{submissionError.slice(1).map((message) => <li key={message}>{message}</li>)}</ul>
              )}
            </div>
          )}
          {review.isFetching && !data && <p role="status" className="text-slate-300">Cargando pedido…</p>}
          {review.isError && (
            <div className="space-y-3">
              <p role="alert" className="text-rose-300 [.light_&]:text-rose-800">No pudimos actualizar el resumen del pedido.</p>
              <Button variant="secondary" onClick={() => void review.refetch()} disabled={review.isFetching}>Reintentar</Button>
            </div>
          )}
          {data && data.cart.items.length === 0 && (
            <div className="space-y-4">
              <p className="text-slate-300">Tu carrito está vacío.</p>
              <ButtonLink variant="secondary" to={routes.products}>Explorar catálogo de juegos</ButtonLink>
            </div>
          )}
          {data && data.cart.items.length > 0 && (
            <form noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)} className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <div className="space-y-5 lg:col-start-2 lg:row-start-1">
                <CartReview cart={data.cart} />
                {data.warnings.length > 0 && (
                  <ul aria-label="Cambios en el carrito" className="list-disc space-y-1 pl-5 text-sm text-amber-200 [.light_&]:text-amber-900">
                    {data.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                  </ul>
                )}
                {hasUnavailableItems && (
                  <p className="text-sm text-rose-300 [.light_&]:text-rose-800">Vuelve al carrito para corregir los productos sin disponibilidad.</p>
                )}
              </div>
              <div className="min-w-0 space-y-5 lg:col-start-1 lg:row-start-1">
                <fieldset className={panel} disabled={isSubmitting}>
                  <legend className="px-2 font-bold text-white">Envío y contacto</legend>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {textFields.map((spec) => {
                      const { name, ...input } = spec;
                      return (
                        <Controller key={name} name={name} control={control} render={({ field, fieldState }) => (
                          <TextField
                            {...input}
                            name={name}
                            required={!("optional" in spec)}
                            inputRef={field.ref}
                            value={field.value}
                            onChange={field.onChange}
                            error={fieldState.error?.message}
                          />
                        )} />
                      );
                    })}
                  </div>
                </fieldset>
                <fieldset className={panel} disabled={isSubmitting}>
                  <legend className="px-2 font-bold text-white">Método de pago</legend>
                  <p className="mb-4 text-sm text-slate-300">El pago se realiza fuera de la aplicación.</p>
                  <Controller name="payment_method" control={control} render={({ field }) => (
                    <div className="space-y-3">
                      {data.paymentMethods.map(({ code, label, instructions }) => (
                        <label key={code} className="flex cursor-pointer items-start gap-3 rounded-lg border border-white/15 p-3 has-checked:border-brand-400">
                          <input
                            ref={field.ref}
                            type="radio"
                            name={field.name}
                            value={code}
                            checked={field.value === code}
                            onChange={field.onChange}
                            required
                            aria-invalid={Boolean(errors.payment_method)}
                            aria-describedby={errors.payment_method ? "checkout-payment-error" : undefined}
                            className="mt-1 size-4 shrink-0 accent-brand-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300"
                          />
                          <span>
                            <span className="block font-semibold text-white">{label}</span>
                            <span className="block text-sm text-slate-300">{instructions}</span>
                          </span>
                        </label>
                      ))}
                      {errors.payment_method && <p id="checkout-payment-error" className="text-sm text-rose-300 [.light_&]:text-rose-800">{errors.payment_method.message}</p>}
                    </div>
                  )} />
                </fieldset>
                <Button type="submit" variant="commerce" className="w-full hover:bg-accent-600 sm:w-auto" disabled={blocked || isSubmitting || !data.cartId || !data.revision}>
                  {isSubmitting ? "Confirmando…" : "Confirmar pedido"}
                </Button>
                {isSubmitting && <p role="status" className="text-sm text-slate-300">Estamos registrando tu pedido…</p>}
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
