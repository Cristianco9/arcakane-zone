import { useId, type ChangeEventHandler, type Ref } from "react";
import { cn } from "../../lib/cn";
import { SearchIcon } from "../icons";

const fieldStyles =
  "w-full rounded-xl border border-control bg-surface py-2.5 text-sm text-secondary-content placeholder:text-muted transition focus:border-primary focus:outline-none";

interface SearchFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function SearchField({
  label,
  value,
  onChange,
  placeholder,
  className,
}: SearchFieldProps) {
  const id = useId();
  const handleChange: ChangeEventHandler<HTMLInputElement> = (event) => {
    onChange(event.target.value);
  };

  return (
    <div className={cn("relative", className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        className={cn(fieldStyles, "pl-9 pr-3")}
      />
    </div>
  );
}

interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps {
  label: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  className?: string;
  visibleLabel?: boolean;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  inputRef?: Ref<HTMLSelectElement>;
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  className,
  visibleLabel = false,
  disabled = false,
  required = false,
  error,
  inputRef,
}: SelectFieldProps) {
  const id = useId();
  const handleChange: ChangeEventHandler<HTMLSelectElement> = (event) => {
    onChange(event.target.value);
  };

  return (
    <div className={className}>
      <label htmlFor={id} className={visibleLabel ? "mb-1.5 block text-sm font-medium text-secondary-content" : "sr-only"}>
        {label}
        {visibleLabel && required && <span aria-hidden="true" className="ml-1 text-primary">*</span>}
      </label>
      <div className="relative">
        <select
          ref={inputRef}
          id={id}
          value={value}
          onChange={handleChange}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={cn(fieldStyles, "appearance-none px-3 pr-9 focus-visible:ring-2 focus-visible:ring-focus disabled:bg-disabled disabled:text-disabled-content", error && "border-danger")}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">
          ▾
        </span>
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">{error}</p>}
    </div>
  );
}
