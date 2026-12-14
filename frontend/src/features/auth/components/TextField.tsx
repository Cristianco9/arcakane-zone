import { useId, type HTMLInputTypeAttribute, type InputHTMLAttributes, type Ref } from "react";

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
  inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
}

const CLASE_INPUT =
  "w-full rounded-xl border border-control bg-surface px-4 py-2.5 text-sm text-secondary-content placeholder:text-muted transition focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:bg-disabled disabled:text-disabled-content";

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
  inputMode,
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
        className="mb-1.5 block text-sm font-medium text-secondary-content"
      >
        {label}
        {required && (
          <span className="ml-1 text-primary" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        name={name ?? inputId}
        type={type}
        inputMode={inputMode}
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
          error ? "border-danger focus:border-danger" : "",
        ].join(" ")}
      />
      {helpText && !error && (
        <p id={helpId} className="mt-1.5 text-xs text-muted">
          {helpText}
        </p>
      )}
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
