// CHG-007 / DEC-018: per-session resolved mission maps, in memory, 30-minute TTL.
// Filled by GetCountry; a missing or expired entry (restart, other instance) is a mismatch.
import type { DbRow } from "../config/db.js";
import { phpToString } from "./phpCompat.js";

const TTL_MS = 30 * 60 * 1000;

interface Entry {
  countries: Set<string>;
  pairs: Set<string>;
  expiresAt: number;
}

const store = new Map<string, Entry>();

export function rememberMissionMaps(sessionId: string, maps: DbRow[]): void {
  const now = Date.now();
  for (const [id, entry] of store) if (entry.expiresAt <= now) store.delete(id);
  const countries = new Set<string>();
  const pairs = new Set<string>();
  for (const map of maps) {
    const countryId = phpToString(map.country_id);
    countries.add(countryId);
    pairs.add(`${countryId}:${phpToString(map.mission_id)}`);
  }
  store.set(sessionId, { countries, pairs, expiresAt: now + TTL_MS });
}

/** "country": country_id not resolved for the session; "mission": pair not resolved. */
export function checkResolvedMission(
  sessionId: string,
  countryId: string,
  missionId: string,
): "ok" | "country" | "mission" {
  const entry = store.get(sessionId);
  if (!entry || entry.expiresAt <= Date.now()) {
    store.delete(sessionId);
    return "country";
  }
  if (!entry.countries.has(countryId)) return "country";
  if (missionId !== "" && !entry.pairs.has(`${countryId}:${missionId}`)) return "mission";
  return "ok";
}
