// FND bootstrap `Ut` (bundle L29, inside the form component `rw`; appendix §12g).
// Order: resolve referrer → getSession → getLanguageStrings → GetCountry → lock referrer,
// strip query, navigate(replace) → auto-select a single country.
import type { NavigateFunction } from "react-router-dom";
import { getCountry, getLanguageStrings, getSession } from "../api/endpoints";
import type { CountryRow, GetSessionSuccess } from "../api/types";
import { dispatchAccessDenied } from "./events";
import { applyLanguageResponse } from "./language";
import { lockReferrer, resolveReferrer, stripReferrerQuery } from "./referrer";
import { selectCountry, toCountryOption, type CountrySelectHandlers } from "./selection";
import { K } from "./state";

export interface BootstrapHandlers extends CountrySelectHandlers {
  /** `s`: loading flag. */
  setLoading(value: boolean): void;
  /** `m`: language-configuration message (step 4). */
  setLanguageError(value: string): void;
  /** `_`: countries for the country select (raw GetCountry rows). */
  setCountries(countries: CountryRow[]): void;
}

export async function runBootstrap(
  handlers: BootstrapHandlers,
  pathname: string,
  navigate: NavigateFunction,
): Promise<void> {
  handlers.setLoading(true);
  handlers.setError("");
  try {
    const v = resolveReferrer();
    K.referrer = v.referrer;
    K.country_code = v.country_code;
    K.mission_code = v.mission_code;
    K.language_code = v.language_code;
    K.referrer_is_from = v.is_from === 1;
    if (!v.referrer) {
      dispatchAccessDenied();
      return;
    }

    const w = await getSession();
    if (w.access_denied === 1 || w.session_expired === 1) return;
    if (w.status !== 1) {
      handlers.setError(
        (w.error_code as string) || (w.message as string) || "err_session",
      );
      return;
    }
    const session = w as GetSessionSuccess;
    K.session_id = session.session_id;
    K.session_token = session.session_token;
    K.encrypt_key = session.encrypt_key;

    const ge = await getLanguageStrings({
      language_code: v.language_code || "en",
      country_code: v.country_code,
      mission_code: v.mission_code,
      referrer: v.referrer,
      is_from: v.is_from || 0,
    });
    if (ge.access_denied === 1 || ge.session_expired === 1) return;
    if (
      ge.no_language_configured === 1 ||
      (ge.status === 1 && (!ge.language_list || ge.language_list.length === 0))
    ) {
      K.language_list = [];
      K.language_locked = false;
      handlers.setLanguageError(
        ge.message || "Please configure the language and contact the administrator.",
      );
      return;
    }
    if (ge.status === 1) {
      K.country_required = ge.country_required === 1;
      applyLanguageResponse(ge, ge.default_language_code || v.language_code);
    }
    // Any other status:0 reply is ignored and bootstrap continues (legacy behaviour).

    const te = await getCountry({
      country_code: v.country_code,
      mission_code: v.mission_code,
      referrer: v.referrer,
      is_from: v.is_from || 0,
    });
    if (te.access_denied === 1 || te.session_expired === 1) return;
    const countries = te.countries || [];
    if (te.status !== 1 || countries.length === 0) {
      dispatchAccessDenied();
      return;
    }

    handlers.setCountries(countries);
    lockReferrer({
      ...v,
      country_code: te.country_code || v.country_code,
      mission_code: te.mission_code || v.mission_code,
      language_code: te.language_code || v.language_code,
    });
    stripReferrerQuery();
    navigate({ pathname: pathname || "/", search: "" }, { replace: true });

    if (countries.length === 1) await selectCountry(toCountryOption(countries[0]), handlers);
  } catch {
    handlers.setError("err_session");
  } finally {
    handlers.setLoading(false);
  }
}
