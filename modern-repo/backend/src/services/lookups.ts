// FND-06/07/08 country, tracking-link, city and reason queries (appendix §9d, §9e, §11).
import { dbSelect, type DbRow } from "../config/db.js";
import { missionMapPairSql } from "./missionMaps.js";
import { phpEmpty, phpIntval } from "./phpCompat.js";

export function countriesForMaps(maps: DbRow[]): Promise<DbRow[]> {
  const params: Record<string, unknown> = {};
  const pairSql = missionMapPairSql(maps, params);
  return dbSelect(
    `SELECT DISTINCT cl.country_id, cl.country_name, cl.country_code, cl.iso2_code, cl.country_code AS iso_country_code, mcm.mission_id, mcm.mission_code, mcm.country_code AS map_country_code
FROM mission_country_map mcm INNER JOIN country_list cl ON cl.country_id = mcm.country_id
WHERE mcm.status = 1 AND mcm.partner_id > 0 AND mcm.skill_id > 0 AND ${pairSql}
ORDER BY cl.country_name ASC`,
    params,
  );
}

function positiveUniqueIds(rows: DbRow[], column: string): number[] {
  const ids: number[] = [];
  for (const row of rows) {
    if (phpEmpty(row[column])) continue;
    const id = phpIntval(row[column]);
    if (id !== 0 && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Key "mission_id:country_id" → links in query order. Any failure gives no links, unlogged. */
export async function trackingLinksByKey(countries: DbRow[]): Promise<Map<string, DbRow[]>> {
  const links = new Map<string, DbRow[]>();
  try {
    const missionIds = positiveUniqueIds(countries, "mission_id");
    const countryIds = positiveUniqueIds(countries, "country_id");
    if (!missionIds.length || !countryIds.length) return links;

    const params: Record<string, unknown> = {};
    const placeholders = (prefix: string, ids: number[]) =>
      ids
        .map((id, i) => {
          params[`${prefix}${i}`] = id;
          return `:${prefix}${i}`;
        })
        .join(",");
    const mids = placeholders("mid", missionIds);
    const cids = placeholders("cid", countryIds);
    const sql = (statusColumn: string) =>
      `SELECT mission_id, country_id, language_id, language_code, track_application_url, terms_conditions_url FROM tracking_link_map WHERE ${statusColumn} = 1 AND mission_id IN (${mids}) AND country_id IN (${cids}) ORDER BY language_code ASC`;

    let rows: DbRow[];
    try {
      rows = await dbSelect(sql("active_status"), params);
    } catch {
      rows = await dbSelect(sql("status"), params);
    }

    for (const row of rows) {
      const key = `${phpIntval(row.mission_id)}:${phpIntval(row.country_id)}`;
      const list = links.get(key) ?? [];
      list.push({
        language_id: row.language_id,
        language_code: row.language_code,
        track_application_url: row.track_application_url,
        terms_conditions_url: row.terms_conditions_url,
      });
      links.set(key, list);
    }
    return links;
  } catch {
    return new Map();
  }
}

/** mission_id is optional. */
export function citiesFor(countryId: string, missionId: string): Promise<DbRow[]> {
  let sql =
    "SELECT DISTINCT cl.city_id, cl.city_name, cm.country_id, cm.mission_id FROM city_map cm INNER JOIN city_list cl ON cl.city_id = cm.city_id WHERE cm.country_id = :country_id AND cm.status = 1";
  const params: Record<string, unknown> = { country_id: countryId };
  if (missionId !== "") {
    sql += " AND cm.mission_id = :mission_id";
    params.mission_id = missionId;
  }
  sql += " ORDER BY cl.city_name ASC";
  return dbSelect(sql, params);
}

export function reasonsFor(countryId: string, missionId: string): Promise<DbRow[]> {
  return dbSelect(
    "SELECT rl.reason_id, rl.reason_name, rl.reason_code, rl.is_others FROM reason_list_map rlm INNER JOIN reason_list rl ON rl.reason_id = rlm.reason_id WHERE rlm.status = 1 AND rl.status = 1 AND rlm.country_id = :country_id AND rlm.mission_id = :mission_id ORDER BY rl.is_others ASC, rl.reason_name ASC",
    { country_id: countryId, mission_id: missionId },
  );
}
