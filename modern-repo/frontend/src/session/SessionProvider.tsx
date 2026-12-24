// React access to the FND session layer for later FORM/FND screens (DEC-019).
// State `K` is a mutable module singleton as in the bundle; it does not trigger
// re-renders. Screens re-render from their own state and the `languageChanged` event.
import { createContext, useContext, type ReactNode } from "react";
import * as endpoints from "../api/endpoints";
import { applyLanguageResponse, findString, selectLanguage, translate } from "./language";
import { getMacId } from "./macId";
import { resolveReferrer } from "./referrer";
import { loadCaptcha, selectCity, selectCountry, toCountryOption } from "./selection";
import { K, clearSessionCredentials } from "./state";
import { useFormBootstrap } from "./useFormBootstrap";

const sessionApi = {
  state: K,
  api: endpoints,
  getMacId,
  resolveReferrer,
  applyLanguageResponse,
  selectLanguage,
  findString,
  translate,
  selectCountry,
  selectCity,
  loadCaptcha,
  toCountryOption,
  clearSessionCredentials,
} as const;

// The form page imports the bootstrap hook directly (hooks are not passed through context).
export { useFormBootstrap };

export type SessionApi = typeof sessionApi;

const SessionContext = createContext<SessionApi>(sessionApi);

export function SessionProvider({ children }: { children: ReactNode }) {
  return <SessionContext.Provider value={sessionApi}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionApi {
  return useContext(SessionContext);
}
