// Window events used by the legacy client (bundle L27 `fL`/`mL`, L11 `dS`). FND-09.

export const SESSION_EXPIRED_EVENT = "sessionExpired";
export const ACCESS_DENIED_EVENT = "accessDenied";
export const LANGUAGE_CHANGED_EVENT = "languageChanged";

export const SESSION_EXPIRED_PATH = "/session-expired";
export const ACCESS_DENIED_PATH = "/access-denied";
export const SUCCESS_PATH = "/success";

/** `fL` */
export function dispatchSessionExpired(): void {
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

/** `mL` */
export function dispatchAccessDenied(): void {
  window.dispatchEvent(new Event(ACCESS_DENIED_EVENT));
}

export interface LanguageChangedDetail {
  userInitiated: boolean;
}

export function dispatchLanguageChanged(userInitiated: boolean): void {
  window.dispatchEvent(
    new CustomEvent<LanguageChangedDetail>(LANGUAGE_CHANGED_EVENT, { detail: { userInitiated } }),
  );
}
