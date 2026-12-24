// In-memory session state, equivalent to bundle L11 `K` (appendix §12a).
// Module singleton, never persisted (only mac_id is stored, see macId.ts).
import type { LanguageRow, LanguageScriptRow, LanguageStringRow } from "../api/types";

export interface SessionState {
  session_id: string | null;
  session_token: string | null;
  mac_id: string | null;
  /** Non-extractable AES-GCM CryptoKey (FND-02). */
  encrypt_key: CryptoKey | null;
  country_id: number | string | null;
  country_name: string | null;
  country_code: string | null;
  mission_code: string | null;
  city_id: number | string | null;
  city_name: string | null;
  mission_id: number | string | null;
  language_list: LanguageRow[];
  language_strings: LanguageStringRow[];
  /** Keyed by lower(language_code); last row wins. */
  language_scripts: Record<string, LanguageScriptRow>;
  selected_language: string;
  selected_language_id: number | null;
  language_locked: boolean;
  country_required: boolean;
  language_code: string | null;
  referrer: string | null;
  referrer_locked: boolean;
  referrer_is_from: boolean;
  /** FORM flow field rules; populated by FORM features, not FND. */
  field_rules: Record<string, unknown>;
}

export const K: SessionState = {
  session_id: null,
  session_token: null,
  mac_id: null,
  encrypt_key: null,
  country_id: null,
  country_name: null,
  country_code: null,
  mission_code: null,
  city_id: null,
  city_name: null,
  mission_id: null,
  language_list: [],
  language_strings: [],
  language_scripts: {},
  selected_language: "en",
  selected_language_id: null,
  language_locked: false,
  country_required: false,
  language_code: null,
  referrer: null,
  referrer_locked: false,
  referrer_is_from: false,
  field_rules: {},
};

/** B4 listener behaviour (FND-09): drop the session credentials only. */
export function clearSessionCredentials(): void {
  K.session_id = null;
  K.session_token = null;
  K.encrypt_key = null;
}
