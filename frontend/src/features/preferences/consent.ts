/**
 * Consentimiento de métricas y sesión anónima (AZ-S3-FE-04).
 *
 * La decisión se guarda en `localStorage` (`arkanezone.consent.metrics`) y,
 * solo si se acepta, se crea la cookie anónima `arkane_anon_id` (180 días,
 * ámbito `/`, SameSite=Lax). No contiene datos personales ni credenciales.
 */
export const METRICS_CONSENT_KEY = "arkanezone.consent.metrics";
export const ANON_COOKIE_NAME = "arkane_anon_id";
export const ANON_COOKIE_MAX_AGE = 60 * 60 * 24 * 180;

export type MetricConsent = "granted" | "denied";

function defaultStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function parseConsent(raw: string | null): MetricConsent | null {
  return raw === "granted" || raw === "denied" ? raw : null;
}

export function readConsent(
  storage: Storage | null = defaultStorage(),
): MetricConsent | null {
  if (!storage) return null;
  try {
    return parseConsent(storage.getItem(METRICS_CONSENT_KEY));
  } catch {
    return null;
  }
}

export function writeConsent(
  decision: MetricConsent,
  storage: Storage | null = defaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(METRICS_CONSENT_KEY, decision);
    return true;
  } catch {
    return false;
  }
}

export function readCookie(name: string): string | null {
  try {
    const prefix = `${name}=`;
    for (const part of document.cookie ? document.cookie.split("; ") : []) {
      if (part.startsWith(prefix)) return decodeURIComponent(part.slice(prefix.length));
    }
    return null;
  } catch {
    return null;
  }
}

function writeCookie(name: string, value: string, maxAgeSeconds: number): boolean {
  try {
    const secure =
      typeof window !== "undefined" && window.location?.protocol === "https:"
        ? "; Secure"
        : "";
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax${secure}`;
    return readCookie(name) === value;
  } catch {
    return false;
  }
}

export function deleteCookie(name: string): void {
  try {
    document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    /* cookies bloqueadas */
  }
}

/** Identificador aleatorio de 32 caracteres hexadecimales (128 bits). */
export function generarIdAnonimo(): string {
  const bytes = new Uint8Array(16);
  const cripto = typeof crypto !== "undefined" ? crypto : undefined;
  if (cripto?.getRandomValues) {
    cripto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

export function readAnonId(): string | null {
  const value = readCookie(ANON_COOKIE_NAME);
  return value && /^[a-f0-9]{32}$/.test(value) ? value : null;
}

/** Ajusta la cookie anónima a la decisión: creada al aceptar, borrada si no. */
export function aplicarConsentimiento(decision: MetricConsent | null): void {
  if (decision === "granted") {
    if (!readAnonId()) {
      writeCookie(ANON_COOKIE_NAME, generarIdAnonimo(), ANON_COOKIE_MAX_AGE);
    }
    return;
  }
  deleteCookie(ANON_COOKIE_NAME);
}
