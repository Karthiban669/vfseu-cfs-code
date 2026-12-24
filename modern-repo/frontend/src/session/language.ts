// FND-05 language state (bundle L29 `nw`, L11 `dS`, `Ku`, `qj`, `Ce`; appendix §12g, §12h).
import type { LanguageRow, LanguageScriptRow, LanguageStringsResult } from "../api/types";
import { dispatchLanguageChanged } from "./events";
import { K } from "./state";

const lower = (v: unknown): string => String(v || "").toLowerCase();

/**
 * `dS`: set the selected language and dispatch `languageChanged`.
 * Header selector (later UI, DEC-019) calls this with userInitiated: true and resets
 * city/reasons/captcha/errors itself (L29); no API call.
 */
export function selectLanguage(
  language: LanguageRow | undefined,
  options: { userInitiated?: boolean } = {},
): void {
  // TODO(GAP-002): bundle behaviour for an undefined selection is not recorded; evidenced
  // callers only pass a non-empty list.
  if (!language) return;
  K.selected_language = language.language_code;
  K.selected_language_id = language.language_id;
  dispatchLanguageChanged(options.userInitiated === true);
}

/** `nw`: apply a getLanguageStrings success. pii_client_rules hook dropped (GAP-020 decision). */
export function applyLanguageResponse(ge: LanguageStringsResult, code: unknown): void {
  K.language_list = ge.language_list || [];
  K.language_locked = ge.language_locked === 1;
  K.language_strings = ge.language_strings || [];
  const scripts: Record<string, LanguageScriptRow> = {};
  for (const row of ge.language_scripts || []) scripts[lower(row.language_code)] = row;
  K.language_scripts = scripts;

  const wanted = lower(code || "en");
  const list = K.language_list;
  const selected =
    list.find((l) => lower(l.language_code) === wanted) ||
    list.find((l) => lower(l.language_code) === "en") ||
    list[0];
  selectLanguage(selected);
}

/** `qj`: language alias set used for string lookup. */
function languageAliases(lang: string): Set<string> {
  const set = new Set<string>([lang, lang.toLowerCase()]);
  const l = lang.toLowerCase();
  if (l === "tn") set.add("th");
  if (l === "zh-cn" || l === "zh_cn" || l === "zh") {
    set.add("zh-CN");
    set.add("zh-cn");
    set.add("zh_cn");
  }
  return set;
}

/** `Ku`: first row (server order) with matching string_code and language alias. */
export function findString(code: string, lang: string): string | undefined {
  const aliases = languageAliases(lang);
  const row = K.language_strings.find(
    (r) => r.string_code === code && aliases.has(lower(r.language_code)),
  );
  return row?.language_string;
}

/**
 * `Ce`: selected language → "en" → the code itself, then {k} substitution.
 * TODO(GAP-002): exact placeholder replacement semantics (all occurrences, missing keys)
 * are not recorded; this replaces every `{k}` for keys present in `vars`.
 */
export function translate(code: string, vars?: Record<string, unknown>): string {
  let text =
    findString(code, K.selected_language || "en") ?? findString(code, "en") ?? code;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v));
  }
  return text;
}
