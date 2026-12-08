export { PreferencesProvider, usePreferences } from "./PreferencesContext";
export type { PreferencesContextValue } from "./PreferencesContext";
export { ConsentBanner } from "./components/ConsentBanner";
export { ContinueWhereYouLeftOff } from "./components/ContinueWhereYouLeftOff";
export { NavigationTracker } from "./components/NavigationTracker";
export { RecentlyViewedSection } from "./components/RecentlyViewedSection";
export {
  ANON_COOKIE_NAME,
  METRICS_CONSENT_KEY,
  readAnonId,
  readConsent,
  type MetricConsent,
} from "./consent";
export {
  PREFERENCES_STORAGE_KEY,
  PREFERENCES_VERSION,
  agregarBusqueda,
  agregarVisita,
  parseContext,
  readContext,
  writeContext,
  type NavigationContext,
  type SavedCatalogFilters,
} from "./storage";
