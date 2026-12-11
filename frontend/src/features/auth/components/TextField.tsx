import { useId, type HTMLInputTypeAttribute, type Ref } from "react";

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: HTMLInputTypeAttribute;
  error?: string;
  name?: string;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  disabled?: boolean;
  maxLength?: number;
  helpText?: string;
  inputRef?: Ref<HTMLInputElement>;
}

const CLASE_INPUT =
  "w-full rounded-xl border border-white/10 bg-ink-900/80 px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 transition focus:border-brand-400/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400/60 disabled:cursor-not-allowed disabled:opacity-60";

/**
 * Campo de texto accesible: etiqueta asociada, error descriptivo y estilos
 * de foco visibles compartidos por los formularios de la cuenta.
 */
export function TextField({
  label,
  value,
  onChange,
  type = "text",
  error,
  name,
  placeholder,
  autoComplete,
  required = false,
  disabled = false,
  maxLength,
  helpText,
  inputRef,
}: TextFieldProps) {
  const reactId = useId();
  const inputId = `campo-${name ?? reactId}`;
  const errorId = `${inputId}-error`;
  const helpId = `${inputId}-help`;
  const describedBy = [error ? errorId : null, helpText ? helpId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div>
      <label
        htmlFor={inputId}
        className="mb-1.5 block text-sm font-medium text-slate-200"
      >
        {label}
        {required && (
          <span className="ml-1 text-brand-300" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        name={name ?? inputId}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={[
          CLASE_INPUT,
          error ? "border-rose-400/80 focus:border-rose-400" : "",
        ].join(" ")}
      />
      {helpText && !error && (
        <p id={helpId} className="mt-1.5 text-xs text-slate-500">
          {helpText}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-rose-300 [.light_&]:text-rose-800">
          {error}
        </p>
      )}
    </div>
  );
}
