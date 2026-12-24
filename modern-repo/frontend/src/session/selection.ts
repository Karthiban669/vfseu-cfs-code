// FND-05..08 / FND-04 selection logic without UI (bundle L29 `Ba`, `Yt`, `Kt`; appendix §12g).
// Screen state lives in the later FORM page (DEC-019); it is passed in as callbacks.
import { getCaptcha, getCity, getLanguageStrings, getReason } from "../api/endpoints";
import type { CityRow, CountryRow, LanguageLink, ReasonRow } from "../api/types";
import { applyLanguageResponse } from "./language";
import { K } from "./state";

/** Country option shape built by bootstrap step 9 (L29). */
export interface CountryOption {
  value: number | string;
  label: string;
  name: string;
  country_code: string;
  iso2_code: string;
  iso_country_code: string;
  language_links: LanguageLink[];
  mission_id: number | string;
  mission_code: string;
  map_country_code: string;
}

/** Bootstrap step 9 mapping of a GetCountry row to the option. */
export function toCountryOption(c: CountryRow): CountryOption {
  return {
    value: c.country_id,
    label: c.country_name,
    name: c.country_name,
    country_code: c.country_code,
    iso2_code: c.iso2_code || "",
    iso_country_code: c.iso_country_code || c.country_code,
    language_links: Array.isArray(c.language_links) ? c.language_links : [],
    mission_id: c.mission_id,
    mission_code: c.mission_code || "",
    map_country_code: c.map_country_code || "",
  };
}

export interface CountrySelectHandlers {
  /**
   * "Reset dependent state" at the start of `Ba`, receiving the chosen option.
   * TODO(GAP-002): the exact UI state reset (selected option, cities, city, reasons,
   * captcha, errors) is not recorded; the FORM page implements it from the React source.
   */
  onCountryChange(option: CountryOption): void;
  /** `f`: page error setter (message or error key). */
  setError(value: string): void;
  setCities(cities: CityRow[] | undefined): void;
}

/** `Ba`: country select → (getLanguageStrings when country_required) → GetCity. */
export async function selectCountry(
  option: CountryOption,
  handlers: CountrySelectHandlers,
): Promise<void> {
  handlers.onCountryChange(option);
  K.country_id = option.value;
  // TODO(GAP-002): source of K.country_name (label vs name) not recorded; both equal country_name.
  K.country_name = option.label;
  K.country_code = option.iso_country_code;
  K.mission_id = option.mission_id;
  if (!option.value || !K.session_id) return;

  if (K.country_required) {
    K.mission_code = option.mission_code || K.mission_code;
    const ge = await getLanguageStrings({
      country_code: option.map_country_code || option.country_code,
      mission_code: option.mission_code,
      referrer: K.referrer || "",
      is_from: K.referrer_is_from ? 1 : 0,
    });
    if (ge.access_denied === 1 || ge.session_expired === 1) return;
    if (ge.status !== 1 || !ge.language_list || ge.language_list.length === 0) {
      handlers.setError(ge.message || "Please configure the language and contact the administrator.");
      return;
    }
    applyLanguageResponse(ge, K.selected_language);
  }

  try {
    const w = await getCity(option.value, option.mission_id);
    if (w.status !== 1) handlers.setError(w.error_code || w.message || "err_cities");
    else handlers.setCities(w.cities);
  } catch {
    handlers.setError("err_cities");
  }
}

export interface CitySelectHandlers {
  setError(value: string): void;
  setReasons(reasons: ReasonRow[] | undefined): void;
}

/**
 * `Yt`: city select → getReason(K.country_id, city.mission_id).
 * TODO(GAP-002): the city option field names are not recorded; the caller maps them.
 */
export async function selectCity(
  city: { city_id: number | string; city_name: string; mission_id: number | string },
  handlers: CitySelectHandlers,
): Promise<void> {
  K.city_id = city.city_id;
  K.city_name = city.city_name;
  K.mission_id = city.mission_id;
  try {
    const r = await getReason(K.country_id, city.mission_id);
    if (r.status !== 1) handlers.setError(r.error_code || r.message || "err_reasons");
    else handlers.setReasons(r.reasons);
  } catch {
    handlers.setError("err_reasons");
  }
}

export interface CaptchaHandlers {
  setCaptchaImage(image: string | null): void;
  setError(value: string): void;
}

/**
 * `Kt`: load captcha. Triggers (selected city effect, image click, after
 * err_captcha_invalid or /captcha/i submit errors) belong to the FORM page.
 */
export async function loadCaptcha(handlers: CaptchaHandlers): Promise<void> {
  if (!K.session_id) return;
  const r = await getCaptcha();
  if (r.status === 1 && r.captcha_image) {
    handlers.setCaptchaImage(r.captcha_image);
  } else {
    handlers.setCaptchaImage(null);
    handlers.setError("err_captcha_unavailable");
  }
}
