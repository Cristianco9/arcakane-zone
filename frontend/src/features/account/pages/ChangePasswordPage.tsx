import { useState, type FormEvent } from "react";
import { changePassword } from "../api/changePassword";
import type { ChangeStatus, FieldErrors } from "../types";
import "./ChangePasswordPage.css";

const MIN_LENGTH = 8;

function EyeIcon({ crossed }: { crossed: boolean }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {crossed && <path d="M3 3l18 18" />}
    </svg>
  );
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  errors: string[];
  autoComplete: "current-password" | "new-password";
}

function PasswordField({ id, label, value, onChange, disabled, errors, autoComplete }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const errorId = `${id}-error`;
  const hasError = errors.length > 0;

  return (
    <div>
      <label htmlFor={id} className="cp-label">
        {label}
      </label>
      <div className="cp-input-wrap">
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-invalid={hasError}
          aria-describedby={hasError ? errorId : undefined}
          className="cp-input"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? `Ocultar ${label.toLowerCase()}` : `Mostrar ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="cp-toggle"
        >
          <EyeIcon crossed={visible} />
        </button>
      </div>
      {hasError && (
        <ul id={errorId} role="alert" className="cp-errors">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ChangePasswordPage() {
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordConfirm, setNewPasswordConfirm] = useState("");
  const [status, setStatus] = useState<ChangeStatus>("idle");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [generalError, setGeneralError] = useState("");

  const loading = status === "loading";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const next: FieldErrors = {};
    if (oldPassword.length === 0) next.oldPassword = ["Ingresa tu contraseña actual."];

    if (newPassword.length === 0) next.newPassword = ["Ingresa una contraseña nueva."];
    else if (newPassword.length < MIN_LENGTH)
      next.newPassword = [`La contraseña debe tener al menos ${MIN_LENGTH} caracteres.`];
    else if (newPassword === oldPassword)
      next.newPassword = ["La nueva contraseña debe ser distinta de la actual."];

    if (newPasswordConfirm.length === 0) next.newPasswordConfirm = ["Confirma tu nueva contraseña."];
    else if (newPassword !== newPasswordConfirm)
      next.newPasswordConfirm = ["Las contraseñas no coinciden."];

    setGeneralError("");
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setStatus("idle");
      return;
    }

    setStatus("loading");
    const result = await changePassword({ oldPassword, newPassword, newPasswordConfirm });

    if (result.ok) {
      // La sesión sigue activa: no se redirige ni se cierra sesión, solo se limpia el formulario.
      setOldPassword("");
      setNewPassword("");
      setNewPasswordConfirm("");
      setStatus("success");
      return;
    }

    setStatus("idle");
    if (result.kind === "validation") {
      setErrors(result.fieldErrors);
      setGeneralError(result.general.join(" "));
    } else if (result.kind === "unauthorized") {
      setGeneralError("Tu sesión expiró. Inicia sesión de nuevo para cambiar tu contraseña.");
    } else {
      setGeneralError(result.message);
    }
  }

  return (
    <div className="cp-page">
      <section className="cp-card">
        <h1 className="cp-title">Cambiar contraseña</h1>
        <p className="cp-lead">Por seguridad, confirma tu contraseña actual</p>

        <form onSubmit={handleSubmit} noValidate aria-busy={loading} className="cp-form">
          <PasswordField
            id="old-password"
            label="Contraseña actual"
            value={oldPassword}
            onChange={setOldPassword}
            disabled={loading}
            errors={errors.oldPassword ?? []}
            autoComplete="current-password"
          />
          <PasswordField
            id="new-password"
            label="Nueva contraseña"
            value={newPassword}
            onChange={setNewPassword}
            disabled={loading}
            errors={errors.newPassword ?? []}
            autoComplete="new-password"
          />
          <PasswordField
            id="new-password-confirm"
            label="Confirmar nueva contraseña"
            value={newPasswordConfirm}
            onChange={setNewPasswordConfirm}
            disabled={loading}
            errors={errors.newPasswordConfirm ?? []}
            autoComplete="new-password"
          />

          {generalError && (
            <p role="alert" className="cp-general-error">
              {generalError}
            </p>
          )}

          <p role="status" className={status === "success" ? "cp-success" : "cp-sr-only"}>
            {status === "success"
              ? "Contraseña actualizada. Tu sesión sigue activa."
              : loading
                ? "Actualizando contraseña"
                : ""}
          </p>

          <button type="submit" disabled={loading} className="cp-button">
            {loading ? "Actualizando…" : "Actualizar contraseña"}
          </button>
        </form>
      </section>
    </div>
  );
}
