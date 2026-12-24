// FND-05/FND-06 referrer parsing and mission resolution (appendix §10b-§10f).
// SQL kept verbatim, including the absence of ORDER BY (GAP-FND-2, GAP-FND-3).
import { dbSelect, type DbRow } from "../config/db.js";
import { asciiLower, phpEmpty, phpIntval, phpParseHttpUrl, phpToString, phpTrim } from "./phpCompat.js";

const CFS_MISSION_CODE = "swe";
const LANG_ALIASES = new Map([
  ["tn", "th"],
  ["ind", "id"],
  ["bur", "my"],
]);

/** Shared path extraction of parseReferrerCodes / referrerLanguageCode. */
function referrerPathParts(value: unknown): string[] {
  const raw = phpTrim(phpToString(value));
  if (raw === "") return [];
  const path = /^https?:\/\//i.test(raw) ? (phpParseHttpUrl(raw)?.path ?? "") : raw;
  return path.split("/").filter((p) => p !== "");
}

/** parseReferrerCodes(): a "0" segment keeps the default (PHP empty()). */
export function parseReferrerCodes(value: unknown): { country: string; language: string; mission: string } {
  const parts = referrerPathParts(value);
  const pick = (i: number, fallback: string) => (phpEmpty(parts[i]) ? fallback : asciiLower(parts[i] ?? ""));
  return { country: pick(0, ""), language: pick(1, "en"), mission: pick(2, "") };
}

/** referrerLanguageCode(): second path segment in original case, or "". */
export function referrerLanguageCode(value: unknown): string {
  const seg = phpTrim(referrerPathParts(value)[1] ?? "");
  return /^[a-z]{2,3}([_-][a-z]{2,4})?$/i.test(seg) ? seg : "";
}

/** cfs_canonical_lang_code(). */
export function canonicalLangCode(code: unknown): string {
  const raw = asciiLower(phpTrim(phpToString(code)).replaceAll("_", "-"));
  if (raw === "") return "";
  if (raw === "zh" || raw.startsWith("zh-")) return raw === "zh-tw" || raw === "zh-hant" ? "zh-tw" : "zh";
  return LANG_ALIASES.get(raw) ?? raw;
}

/** cfs_url_host(): https:// assumed when no scheme; www. kept. */
function urlHost(url: unknown): string {
  let u = phpTrim(phpToString(url));
  if (u === "") return "";
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  return asciiLower(phpParseHttpUrl(u)?.host ?? "");
}

function stripWww(host: string): string {
  return host.startsWith("www.") ? host.slice(4) : host;
}

/** cfs_referrer_is_origin_only(). */
export function isOriginOnly(url: unknown): boolean {
  const u = phpTrim(phpToString(url));
  if (!/^https?:\/\//i.test(u) || urlHost(u) === "") return false;
  return phpTrim(phpParseHttpUrl(u)?.path ?? "", "/") === "";
}

function isVfsglobalDomainReferrer(url: string): boolean {
  if (!isOriginOnly(url)) return false;
  const host = urlHost(url);
  return host === "vfsglobal.com" || host.endsWith(".vfsglobal.com");
}

function hasPartnerSkill(row: DbRow): boolean {
  return phpIntval(row.partner_id) > 0 && phpIntval(row.skill_id) > 0;
}

/** cfs_unique_mission_maps(): first-seen key position, last row's values (PHP array overwrite). */
function uniqueMissionMaps(rows: DbRow[]): DbRow[] {
  const unique = new Map<string, DbRow>();
  for (const row of rows) {
    if (!hasPartnerSkill(row)) continue;
    const countryId = phpToString(row.country_id);
    const missionId = phpToString(row.mission_id);
    if (countryId === "" || missionId === "") continue;
    unique.set(`${countryId}:${missionId}`, row);
  }
  return [...unique.values()];
}

/** cfs_domain_only_maps(). */
async function domainOnlyMaps(url: string): Promise<DbRow[]> {
  const rows = await dbSelect(
    "SELECT mcm.* FROM mission_country_map mcm WHERE mcm.status = 1 AND mcm.partner_id > 0 AND mcm.skill_id > 0 AND LOWER(TRIM(mcm.mission_code)) = :mission_code AND EXISTS (SELECT 1 FROM language_map lmap INNER JOIN language_master lmas ON lmas.language_id = lmap.language_id WHERE lmap.partner_id = mcm.partner_id AND lmap.skill_id = mcm.skill_id AND (lmap.is_live = 1 OR lmap.is_live IS NULL))",
    { mission_code: CFS_MISSION_CODE },
  );
  if (isVfsglobalDomainReferrer(url)) return rows;
  const refHost = stripWww(urlHost(url));
  return rows.filter((row) => refHost !== "" && stripWww(urlHost(phpToString(row.referer_url ?? ""))) === refHost);
}

/** resolveMissionMaps() (appendix §10e). */
export async function resolveMissionMaps(
  referrerUrl: string,
  countryCodeIn: string,
  missionCodeIn: string,
): Promise<DbRow[]> {
  const referrer = phpTrim(referrerUrl);
  let countryCode = asciiLower(phpTrim(countryCodeIn));
  let missionCode = asciiLower(phpTrim(missionCodeIn));
  if (countryCode === "" || missionCode === "") {
    const parsed = parseReferrerCodes(referrer);
    countryCode = parsed.country;
    missionCode = parsed.mission;
  }

  let maps: DbRow[] = [];
  if (referrer !== "") {
    maps = await dbSelect(
      "SELECT * FROM mission_country_map WHERE status = 1 AND referer_url IS NOT NULL AND referer_url != '' AND partner_id > 0 AND skill_id > 0 AND :referer LIKE CONCAT(referer_url, '%')",
      { referer: referrer },
    );
    if (maps.length && missionCode !== "") {
      const filtered = maps.filter((row) => asciiLower(phpToString(row.mission_code)) === missionCode);
      if (filtered.length) maps = filtered;
    }
  }

  if (!maps.length && countryCode !== "" && missionCode !== "") {
    maps = await dbSelect(
      "SELECT * FROM mission_country_map WHERE status = 1 AND UPPER(country_code) = UPPER(:country_code) AND UPPER(mission_code) = UPPER(:mission_code) AND partner_id > 0 AND skill_id > 0",
      { country_code: countryCode, mission_code: missionCode },
    );
  }

  if (!maps.length && countryCode === "" && isOriginOnly(referrer)) {
    maps = await domainOnlyMaps(referrer);
  }

  return uniqueMissionMaps(maps);
}

/** cfs_mission_map_pair_sql(): OR-list of (country_id, mission_id) pairs, raw DB values. */
export function missionMapPairSql(maps: DbRow[], params: Record<string, unknown>): string {
  if (!maps.length) return "1=0";
  const parts = maps.map((map, i) => {
    params[`map_cid_${i}`] = map.country_id ?? 0;
    params[`map_mid_${i}`] = map.mission_id ?? 0;
    return `(mcm.country_id = :map_cid_${i} AND mcm.mission_id = :map_mid_${i})`;
  });
  return `(${parts.join(" OR ")})`;
}
