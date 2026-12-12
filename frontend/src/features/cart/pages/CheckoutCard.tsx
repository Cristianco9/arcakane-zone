import { useId } from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import { CheckIcon } from "@/components/icons";
import { TextField } from "@/features/auth/components/TextField";
import { testCards, type CheckoutFields } from "../checkout";

const brands = [
  { value: "visa", label: "Visa", logo: "/payments/visa.png" },
  { value: "mastercard", label: "Mastercard", logo: "/payments/mastercard.png" },
] as const;

type CheckoutCardProps = Pick<UseFormReturn<CheckoutFields>, "control" | "setValue" | "clearErrors">;

export function CheckoutCard({ control, setValue, clearErrors }: CheckoutCardProps) {
  const brandError = useId();
  const brand = useWatch({ control, name: "card_brand" });
  const selectedBrand = brands.find(({ value }) => value === brand);
  const number = selectedBrand && testCards[selectedBrand.value];

  function fillExample() {
    if (!number) return;
    const nextYear = new Date().getFullYear() + 1;
    setValue("card_number", number, { shouldDirty: true });
    setValue("cardholder", "Cliente de prueba", { shouldDirty: true });
    setValue("card_expiry", `12/${String(nextYear).slice(-2)}`, { shouldDirty: true });
    setValue("card_cvc", "123", { shouldDirty: true });
    clearErrors(["card_number", "cardholder", "card_expiry", "card_cvc"]);
  }

  return (
    <div className="mt-4 space-y-5 rounded-xl border border-divider bg-supporting p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 className="font-semibold text-content">Datos de la tarjeta</h2>
        <span className="rounded-full bg-primary-tint px-2.5 py-1 text-xs font-medium text-primary">Modo de prueba</span>
      </div>
      <Controller name="card_brand" control={control} defaultValue="" shouldUnregister render={({ field, fieldState }) => (
        <fieldset aria-describedby={fieldState.error ? brandError : undefined}>
          <legend className="mb-2 text-sm font-medium text-secondary-content">Marca de tarjeta</legend>
          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            {brands.map(({ value, label, logo }, index) => (
              <label key={value} className="relative flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-control bg-surface px-2 py-3 text-sm font-semibold text-content transition hover:border-primary has-checked:border-primary has-checked:bg-primary-tint has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus has-disabled:cursor-not-allowed">
                <input
                  ref={field.value === value || (!field.value && index === 0) ? field.ref : undefined}
                  type="radio" name={field.name} value={value} checked={field.value === value}
                  onChange={field.onChange} onBlur={field.onBlur} required
                  aria-invalid={fieldState.invalid || undefined}
                  className="peer sr-only"
                />
                <span aria-hidden="true" className="absolute top-2 right-2 grid size-4 place-items-center rounded-full border border-control text-transparent peer-checked:border-primary peer-checked:bg-primary peer-checked:text-on-primary">
                  <CheckIcon className="size-3" />
                </span>
                <span className="grid h-9 w-16 place-items-center rounded-md bg-white">
                  <img src={logo} alt="" width="44" height="23" className="h-[23px] w-11 object-contain" />
                </span>
                <span>{label}</span>
              </label>
            ))}
          </div>
          {fieldState.error && <p id={brandError} className="mt-2 text-sm text-danger">{fieldState.error.message}</p>}
        </fieldset>
      )} />
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary-tint px-3 py-2.5">
        <p className="text-sm text-secondary-content">Usa datos de ejemplo para simular el pago.</p>
        <button type="button" onClick={fillExample} disabled={!number}
          className="rounded px-1 py-1 text-sm font-semibold text-primary underline underline-offset-4 hover:text-primary-hover disabled:text-muted disabled:no-underline">
          Usar datos de prueba
        </button>
      </div>
      <Controller name="card_number" control={control} defaultValue="" shouldUnregister render={({ field, fieldState }) => (
        <TextField required label="Número de tarjeta de prueba" name={field.name} value={field.value ?? ""}
          onChange={(value) => field.onChange(value.replace(/\D/g, "").slice(0, 16).match(/.{1,4}/g)?.join(" ") ?? "")}
          inputRef={field.ref} error={fieldState.error?.message}
          autoComplete="off" inputMode="numeric" maxLength={19} placeholder={number}
          helpText={number ? `Número de prueba: ${number}` : "Selecciona la marca para ver el número de prueba."} />
      )} />
      <Controller name="cardholder" control={control} defaultValue="" shouldUnregister render={({ field, fieldState }) => (
        <TextField required label="Nombre del titular" name={field.name} value={field.value ?? ""}
          onChange={field.onChange} inputRef={field.ref} error={fieldState.error?.message}
          autoComplete="off" maxLength={100} placeholder="Nombre y apellido" />
      )} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller name="card_expiry" control={control} defaultValue="" shouldUnregister render={({ field, fieldState }) => (
          <TextField required label="Vencimiento" name={field.name} value={field.value ?? ""}
            onChange={(value) => {
              const digits = value.replace(/\D/g, "").slice(0, 4);
              field.onChange(digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits);
            }}
            inputRef={field.ref} error={fieldState.error?.message}
            autoComplete="off" inputMode="numeric" maxLength={5} placeholder="MM/AA"
            helpText="Usa cualquier fecha futura." />
        )} />
        <Controller name="card_cvc" control={control} defaultValue="" shouldUnregister render={({ field, fieldState }) => (
          <TextField required label="Código de seguridad (CVV)" name={field.name} value={field.value ?? ""}
            onChange={(value) => field.onChange(value.replace(/\D/g, "").slice(0, 3))}
            inputRef={field.ref} error={fieldState.error?.message}
            autoComplete="off" inputMode="numeric" type="password" maxLength={3} helpText="Código de prueba: 123" />
        )} />
      </div>
    </div>
  );
}
