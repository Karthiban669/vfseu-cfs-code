// FND-05 language queries and default/lock selection (appendix §10a steps 8-13).
import { dbSelect, type DbRow } from "../config/db.js";
import { canonicalLangCode, referrerLanguageCode } from "./missionMaps.js";
import { phpIntval } from "./phpCompat.js";

/** country_required: English only. */
export function englishLanguage(): Promise<DbRow[]> {
  return dbSelect("SELECT language_id, language_name, language_code FROM language_master WHERE language_code = 'en' LIMIT 1");
}

export function languagesForPartnerSkill(partnerId: number, skillId: number): Promise<DbRow[]> {
  return dbSelect(
    `SELECT lmas.language_id, MAX(lmas.language_name) AS language_name,
  MAX(CASE WHEN map_lang.language_id IS NOT NULL THEN COALESCE(NULLIF(lmap.language_code, ''), lmas.language_code) ELSE lmas.language_code END) AS language_code
FROM language_map lmap
INNER JOIN language_master lmas ON lmas.language_id = lmap.language_id
LEFT JOIN language_master map_lang ON map_lang.language_code = lmap.language_code
WHERE lmap.partner_id = :partner_id AND lmap.skill_id = :skill_id AND (lmap.is_live = 1 OR lmap.is_live IS NULL)
GROUP BY lmas.language_id
ORDER BY MIN(COALESCE(lmap.order_by, 99)) ASC, MAX(lmas.language_name) ASC`,
    { partner_id: partnerId, skill_id: skillId },
  );
}

/** URL language (locks the list) → first 'en' → first configured. */
export function selectDefaultLanguage(languages: DbRow[], referrer: string): { selected: DbRow; locked: 0 | 1 } {
  const urlLanguage = canonicalLangCode(referrerLanguageCode(referrer));
  if (urlLanguage !== "") {
    const match = languages.find((l) => canonicalLangCode(l.language_code) === urlLanguage);
    if (match) return { selected: match, locked: 1 };
  }
  const en = languages.find((l) => canonicalLangCode(l.language_code) === "en");
  return { selected: (en ?? languages[0]) as DbRow, locked: 0 };
}

/** Language IDs of the list, then en/fr/sv appended when present and not already included. */
export async function stringLanguageIds(languages: DbRow[]): Promise<number[]> {
  const ids: number[] = [];
  for (const l of languages) {
    const id = phpIntval(l.language_id);
    if (!ids.includes(id)) ids.push(id);
  }
  for (const code of ["en", "fr", "sv"]) {
    const rows = await dbSelect("SELECT language_id FROM language_master WHERE language_code = :language_code LIMIT 1", {
      language_code: code,
    });
    const id = phpIntval(rows[0]?.language_id ?? 0);
    if (id > 0 && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function inList(prefix: string, ids: number[], params: Record<string, unknown>): string {
  return ids
    .map((id, i) => {
      params[`${prefix}${i}`] = id;
      return `:${prefix}${i}`;
    })
    .join(",");
}

/** No ORDER BY: row order is the database's (GAP-FND-3). */
export function languageStrings(ids: number[]): Promise<DbRow[]> {
  if (!ids.length) return Promise.resolve([]);
  const params: Record<string, unknown> = {};
  return dbSelect(
    `SELECT string_id, string_code, language_id, string_type, language_string, language_code FROM language_strings WHERE language_id IN (${inList("id", ids, params)})`,
    params,
  );
}

/** Own try/catch in legacy: any failure gives []. */
export async function languageScripts(ids: number[]): Promise<DbRow[]> {
  if (!ids.length) return [];
  try {
    const params: Record<string, unknown> = {};
    return await dbSelect(
      `SELECT language_id, language_code, script_key, allowed_regex FROM pii_language_script WHERE status = 1 AND language_id IN (${inList("sid", ids, params)})`,
      params,
    );
  } catch {
    return [];
  }
}
