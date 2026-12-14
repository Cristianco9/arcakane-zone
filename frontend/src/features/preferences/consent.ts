/** Persist the visitor's metrics consent locally. */
export const METRICS_CONSENT_KEY = "arkanezone.consent.metrics";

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
