import { Controller, useWatch, type Control } from "react-hook-form";
import { SelectField } from "@/components/ui/Fields";
import { TextField } from "@/features/auth/components/TextField";
import { testCards, type CheckoutFields } from "../checkout";

const brands = [
  { value: "", label: "Selecciona la marca" },
  { value: "visa", label: "Visa" },
  { value: "mastercard", label: "Mastercard" },
];

export function CheckoutCard({ control }: { control: Control<CheckoutFields> }) {
  const brand = useWatch({ control, name: "card_brand" });
  const number = brand === "visa" || brand === "mastercard" ? testCards[brand] : undefined;
  return (
    <div className="mt-4 space-y-4 rounded-xl border border-divider bg-supporting p-4">
      <p className="text-sm text-secondary-content">Modo de prueba. Usa los datos de ejemplo que aparecen en el formulario.</p>
      <Controller name="card_brand" control={control} defaultValue="" shouldUnregister render={({ field, fieldState }) => (
        <SelectField visibleLabel required label="Marca de tarjeta" options={brands}
          value={field.value ?? ""} onChange={field.onChange} inputRef={field.ref} error={fieldState.error?.message} />
      )} />
      <Controller name="cardholder" control={control} defaultValue="" shouldUnregister render={({ field, fieldState }) => (
        <TextField required label="Nombre del titular" name={field.name} value={field.value ?? ""}
          onChange={field.onChange} inputRef={field.ref} error={fieldState.error?.message}
          autoComplete="off" maxLength={100} placeholder="Carlos Pérez" />
      )} />
      <Controller name="card_number" control={control} defaultValue="" shouldUnregister render={({ field, fieldState }) => (
        <TextField required label="Número de tarjeta de prueba" name={field.name} value={field.value ?? ""}
          onChange={(value) => field.onChange(value.replace(/\D/g, "").slice(0, 16).match(/.{1,4}/g)?.join(" ") ?? "")}
          inputRef={field.ref} error={fieldState.error?.message}
          autoComplete="off" inputMode="numeric" maxLength={19} placeholder={number}
          helpText={number ? `Número de prueba: ${number}` : "Selecciona la marca para ver el número de prueba."} />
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
