// Response/row shapes for the FND endpoints (FND-02..08). Field names per
// migration/flows/FND-implementation-appendix.md §9-§11. DB IDs are JSON numbers (DEC-021).

/** Generic reply after `oc()` handling: business errors are status 0 + message. */
export interface ApiResult {
  status: number;
  message?: string;
  error_code?: string;
  access_denied?: number;
  session_expired?: number;
  error?: string;
  [key: string]: unknown;
}

export interface GetSessionSuccess extends ApiResult {
  status: 1;
  session_id: string;
  session_token: string;
  encrypt_key: CryptoKey;
}

export interface LanguageRow {
  language_id: number;
  language_name: string;
  language_code: string;
}

export interface LanguageStringRow {
  string_id: number;
  string_code: string;
  language_id: number;
  string_type: string;
  language_string: string;
  language_code: string;
}

export interface LanguageScriptRow {
  language_id: number;
  language_code: string;
  script_key: string;
  allowed_regex: string;
}

export interface LanguageStringsResult extends ApiResult {
  default_language_code?: string;
  language_locked?: number;
  country_required?: number;
  no_language_configured?: number;
  language_list?: LanguageRow[];
  language_strings?: LanguageStringRow[];
  language_scripts?: LanguageScriptRow[];
}

export interface LanguageLink {
  language_id: number;
  language_code: string;
  track_application_url: string;
  terms_conditions_url: string;
}

export interface CountryRow {
  country_id: number;
  country_name: string;
  country_code: string;
  iso2_code: string;
  iso_country_code: string;
  mission_id: number;
  mission_code: string;
  map_country_code: string;
  language_links: LanguageLink[];
}

export interface CountryResult extends ApiResult {
  countries?: CountryRow[];
  country_code?: string;
  mission_code?: string;
  language_code?: string;
}

export interface CityRow {
  city_id: number;
  city_name: string;
  country_id: number;
  mission_id: number;
}

export interface CityResult extends ApiResult {
  cities?: CityRow[];
}

export interface ReasonRow {
  reason_id: number;
  reason_name: string;
  reason_code: string;
  is_others: number;
}

export interface ReasonResult extends ApiResult {
  reasons?: ReasonRow[];
}

export interface CaptchaResult extends ApiResult {
  captcha_image?: string;
}

/** Payload sent to getLanguageStrings / GetCountry (bundle L29 `Ut`, `Ba`). */
export interface ReferrerPayload {
  language_code?: string;
  country_code: string;
  mission_code: string;
  referrer: string;
  is_from: number;
}
