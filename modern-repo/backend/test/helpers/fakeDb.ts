// In-memory stand-in for the MySQL pool: replaces pool.query, so no connection is ever made.
// It understands only the statements the app sends; any other statement throws, so a changed
// or new query fails the tests instead of being silently accepted. All data is synthetic.
import { pool, type DbRow } from "../../src/config/db.js";

export interface SessionRow extends DbRow {
  session_id: string;
  session_token: string;
  mac_id: string;
  encrypt_key: string;
  decrypt_key: string;
  status: number;
  created_on: string;
  captcha_code: string;
  expiresAt: number;
}

const utcNow = (offsetMs = 0): string => new Date(Date.now() + offsetMs).toISOString().slice(0, 19).replace("T", " ");

export const ALLOWED_HOST = "form.example.test";
export const REASON_STATUS = { reason_id: 40, is_others: 0, reason_code: "status", reason_name: "Visa status" };
export const REASON_OTHERS = { reason_id: 41, is_others: 1, reason_code: "others", reason_name: "Others" };

/** Synthetic lookup tables for GetCountry, GetCity, getReason and getLanguageStrings. */
export const MAP_TESTLAND = {
  map_id: 1, country_id: 10, mission_id: 30, country_code: "tl", mission_code: "swe",
  partner_id: 5, skill_id: 6, referer_url: "https://form.example.test/tl/", status: 1,
};
export const MAP_OTHERLAND = {
  map_id: 2, country_id: 11, mission_id: 31, country_code: "ol", mission_code: "swe",
  partner_id: 7, skill_id: 8, referer_url: "https://other.example.test/ol/", status: 1,
};
export const LANG_EN = { language_id: 1, language_name: "English", language_code: "en" };
export const LANG_FR = { language_id: 3, language_name: "French", language_code: "fr" };

const COUNTRIES: DbRow[] = [
  { country_id: 10, country_name: "Testland", country_code: "tl", iso2_code: "TL" },
  { country_id: 11, country_name: "Otherland", country_code: "ol", iso2_code: "OL" },
];

function freshLookups() {
  return {
    missionMaps: [{ ...MAP_TESTLAND }, { ...MAP_OTHERLAND }] as DbRow[],
    trackingLinks: [
      {
        mission_id: 30, country_id: 10, language_id: 1, language_code: "en",
        track_application_url: "https://track.example.test/en", terms_conditions_url: "https://terms.example.test/en",
      },
    ] as DbRow[],
    cities: [
      { city_id: 20, city_name: "Test City", country_id: 10, mission_id: 30 },
      { city_id: 21, city_name: "Alpha Town", country_id: 10, mission_id: 30 },
      { city_id: 22, city_name: "Far City", country_id: 10, mission_id: 32 },
    ] as DbRow[],
    /** "partner_id:skill_id" → language_map rows (already joined to language_master). */
    partnerLanguages: new Map<string, DbRow[]>([
      ["5:6", [{ ...LANG_EN }, { ...LANG_FR }]],
      ["7:8", [{ ...LANG_EN }]],
    ]),
    strings: [
      { string_id: 1, string_code: "lbl_name", language_id: 1, string_type: "label", language_string: "Name", language_code: "en" },
      { string_id: 2, string_code: "lbl_name", language_id: 3, string_type: "label", language_string: "Nom", language_code: "fr" },
    ] as DbRow[],
    scripts: [{ language_id: 3, language_code: "fr", script_key: "latin", allowed_regex: "^[A-Za-z ]+$" }] as DbRow[],
  };
}

export const db = {
  sessions: new Map<string, SessionRow>(),
  errorLog: [] as DbRow[],
  requests: [] as DbRow[],
  ticketLog: [] as DbRow[],
  ticketUpdates: [] as DbRow[],
  /** mission_country_map row; null = no partner configured. */
  partnerMap: null as DbRow | null,
  /** Throw a DB error for statements matching this pattern. */
  failOn: null as RegExp | null,
  /** Called just before the CHG-013 claim, e.g. to simulate a concurrent submit. */
  beforeClaim: null as ((row: SessionRow) => void) | null,
  nextInsertId: 1000,
  log: [] as string[],
  lookups: freshLookups(),

  reset(): void {
    this.sessions.clear();
    this.errorLog = [];
    this.requests = [];
    this.ticketLog = [];
    this.ticketUpdates = [];
    this.partnerMap = null;
    this.failOn = null;
    this.beforeClaim = null;
    this.log = [];
    this.lookups = freshLookups();
  },

  /** Error-log rows of one error_type. */
  errors(type: string): DbRow[] {
    return this.errorLog.filter((r) => r.error_type === type);
  },
};

type Params = Record<string, string | null>;
type Result = [unknown, unknown];

const rows = (r: DbRow[]): Result => [r, []];
const header = (affectedRows: number, insertId = 0): Result => [{ affectedRows, insertId }, undefined];

function live(p: Params): SessionRow | undefined {
  const row = db.sessions.get(p.session_id ?? "");
  return row && row.status === 0 && row.expiresAt >= Date.now() ? row : undefined;
}

function sameSession(row: SessionRow | undefined, p: Params): row is SessionRow {
  return !!row && row.session_token === p.session_token && row.mac_id === p.mac_id;
}

const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v));
const byName = (col: string) => (a: DbRow, b: DbRow) => str(a[col]).localeCompare(str(b[col]));
/** Values of the numbered placeholders :<prefix>0, :<prefix>1, ... */
const listParams = (p: Params, prefix: string): string[] =>
  Object.entries(p).filter(([k]) => new RegExp(`^${prefix}\\d+$`).test(k)).map(([, v]) => str(v));
const LANGUAGES = [LANG_EN, LANG_FR];

function handleLookup(sql: string, p: Params): Result | undefined {
  const L = db.lookups;
  // resolveMissionMaps: referrer, then codes, then domain-only (missionMaps.ts).
  if (sql.startsWith("SELECT * FROM mission_country_map WHERE status = 1 AND referer_url IS NOT NULL")) {
    const ref = str(p.referer).toLowerCase();
    return rows(L.missionMaps.filter((m) => ref.startsWith(str(m.referer_url).toLowerCase())).map((m) => ({ ...m })));
  }
  if (sql.startsWith("SELECT * FROM mission_country_map WHERE status = 1 AND UPPER(country_code)")) {
    const cc = str(p.country_code).toUpperCase();
    const mc = str(p.mission_code).toUpperCase();
    return rows(L.missionMaps.filter((m) => str(m.country_code).toUpperCase() === cc && str(m.mission_code).toUpperCase() === mc).map((m) => ({ ...m })));
  }
  if (sql.startsWith("SELECT mcm.* FROM mission_country_map mcm")) {
    return rows(
      L.missionMaps
        .filter((m) => str(m.mission_code).trim().toLowerCase() === p.mission_code)
        .filter((m) => (L.partnerLanguages.get(`${str(m.partner_id)}:${str(m.skill_id)}`) ?? []).length > 0)
        .map((m) => ({ ...m })),
    );
  }
  if (sql.startsWith("SELECT DISTINCT cl.country_id, cl.country_name")) {
    const pairs = new Set(listParams(p, "map_cid_").map((cid, i) => `${cid}:${str(p[`map_mid_${i}`])}`));
    const out: DbRow[] = [];
    for (const m of L.missionMaps) {
      if (!pairs.has(`${str(m.country_id)}:${str(m.mission_id)}`)) continue;
      const c = COUNTRIES.find((x) => x.country_id === m.country_id);
      if (!c) continue;
      out.push({
        country_id: c.country_id, country_name: c.country_name, country_code: c.country_code, iso2_code: c.iso2_code,
        iso_country_code: c.country_code, mission_id: m.mission_id, mission_code: m.mission_code, map_country_code: m.country_code,
      });
    }
    return rows(out.sort(byName("country_name")));
  }
  if (sql.startsWith("SELECT mission_id, country_id, language_id, language_code, track_application_url")) {
    const mids = listParams(p, "mid");
    const cids = listParams(p, "cid");
    return rows(
      L.trackingLinks
        .filter((t) => mids.includes(str(t.mission_id)) && cids.includes(str(t.country_id)))
        .map((t) => ({ ...t }))
        .sort(byName("language_code")),
    );
  }
  if (sql.startsWith("SELECT DISTINCT cl.city_id, cl.city_name, cm.country_id, cm.mission_id FROM city_map")) {
    const withMission = sql.includes("cm.mission_id = :mission_id");
    return rows(
      L.cities
        .filter((c) => str(c.country_id) === p.country_id && (!withMission || str(c.mission_id) === p.mission_id))
        .map((c) => ({ ...c }))
        .sort(byName("city_name")),
    );
  }
  if (sql.startsWith("SELECT rl.reason_id, rl.reason_name, rl.reason_code, rl.is_others FROM reason_list_map")) {
    if (p.country_id !== "10" || p.mission_id !== "30") return rows([]);
    return rows([REASON_STATUS, REASON_OTHERS].map((r) => ({ reason_id: r.reason_id, reason_name: r.reason_name, reason_code: r.reason_code, is_others: r.is_others })));
  }
  // Language queries (language.ts).
  if (sql.startsWith("SELECT language_id, language_name, language_code FROM language_master WHERE language_code = 'en'")) {
    return rows([{ ...LANG_EN }]);
  }
  if (sql.startsWith("SELECT lmas.language_id, MAX(lmas.language_name)")) {
    return rows((L.partnerLanguages.get(`${str(p.partner_id)}:${str(p.skill_id)}`) ?? []).map((l) => ({ ...l })));
  }
  if (sql.startsWith("SELECT string_id, string_code, language_id, string_type, language_string, language_code FROM language_strings")) {
    const ids = listParams(p, "id");
    return rows(L.strings.filter((r) => ids.includes(str(r.language_id))).map((r) => ({ ...r })));
  }
  if (sql.startsWith("SELECT language_id, language_code, script_key, allowed_regex FROM pii_language_script")) {
    // getLanguageStrings sends :sid0..; the PII script gate sends :language_code.
    const ids = listParams(p, "sid");
    const match = ids.length
      ? L.scripts.filter((r) => ids.includes(str(r.language_id)))
      : L.scripts.filter((r) => r.language_code === p.language_code).slice(0, 1);
    return rows(match.map((r) => ({ ...r })));
  }
  return undefined;
}

function handle(sql: string, p: Params): Result {
  const lookup = handleLookup(sql, p);
  if (lookup) return lookup;
  if (sql.startsWith("SELECT allowed_host FROM allowed_networks")) return rows([{ allowed_host: `https://${ALLOWED_HOST}/` }]);
  if (sql.startsWith("INSERT INTO error_log")) {
    db.errorLog.push({ ...p });
    return header(1);
  }

  // form_sessions
  if (sql.startsWith("INSERT INTO form_sessions")) {
    db.sessions.set(p.session_id ?? "", {
      session_id: p.session_id ?? "",
      session_token: p.session_token ?? "",
      mac_id: p.mac_id ?? "",
      encrypt_key: p.encrypt_key ?? "",
      decrypt_key: p.decrypt_key ?? "",
      ip_address: p.ip_address,
      status: 0,
      created_on: utcNow(),
      captcha_code: "",
      expiresAt: Date.now() + 30 * 60_000,
    });
    return header(1);
  }
  if (sql.startsWith("SELECT * FROM form_sessions WHERE session_id = :session_id AND status = 0")) {
    const row = live(p);
    return rows(row ? [{ ...row }] : []);
  }
  if (sql.startsWith("SELECT * FROM form_sessions WHERE session_id = :session_id AND session_token")) {
    const row = live(p);
    return rows(sameSession(row, p) ? [{ ...row }] : []);
  }
  if (sql.startsWith("UPDATE form_sessions SET captcha_code")) {
    const row = live(p);
    if (sameSession(row, p)) row.captcha_code = p.captcha_code ?? "";
    return header(sameSession(row, p) ? 1 : 0);
  }
  if (sql.startsWith("UPDATE form_sessions SET status = 2")) {
    const row = db.sessions.get(p.session_id ?? "");
    if (row && db.beforeClaim) db.beforeClaim(row);
    if (sameSession(row, p) && row.status === 0) {
      row.status = 2;
      return header(1);
    }
    return header(0);
  }
  if (sql.startsWith("UPDATE form_sessions SET status = 1")) {
    const row = db.sessions.get(p.session_id ?? "");
    if (sameSession(row, p)) row.status = 1;
    return header(sameSession(row, p) ? 1 : 0);
  }
  if (sql.startsWith("UPDATE form_sessions SET status = 0")) {
    const row = db.sessions.get(p.session_id ?? "");
    if (sameSession(row, p) && row.status === 2) {
      row.status = 0;
      return header(1);
    }
    return header(0);
  }

  // Lookups used by formSubmission and the PII script gate.
  if (sql.startsWith("SELECT language_id FROM language_master")) {
    const lang = LANGUAGES.find((l) => str(l.language_id) === p.language_id || l.language_code === p.language_code);
    return rows(lang ? [{ language_id: lang.language_id }] : []);
  }
  if (sql.startsWith("SELECT 1 FROM request_master WHERE mioot_ticket_id")) return rows([]);
  if (sql.startsWith("SELECT country_id, country_name FROM country_list")) {
    return rows(p.country_id === "10" ? [{ country_id: 10, country_name: "Testland" }] : []);
  }
  if (sql.startsWith("SELECT cl.city_id, cl.city_name, cm.mission_id")) {
    // formSubmission city check; CHG-033 Part B adds the mission condition.
    const withMission = sql.includes("cm.mission_id = :mission_id");
    const city = db.lookups.cities.find(
      (c) => str(c.city_id) === p.city_id && str(c.country_id) === p.country_id && (!withMission || str(c.mission_id) === p.mission_id),
    );
    return rows(city ? [{ city_id: city.city_id, city_name: city.city_name, mission_id: city.mission_id, country_id: city.country_id }] : []);
  }
  if (sql.startsWith("SELECT mission_id, mission_name FROM mission_list")) {
    return rows(p.mission_id === "30" ? [{ mission_id: 30, mission_name: "Test Mission" }] : []);
  }
  if (sql.startsWith("SELECT rl.reason_id, rl.is_others")) {
    if (p.country_id !== "10" || p.mission_id !== "30") return rows([]);
    const reason = [REASON_STATUS, REASON_OTHERS].find((r) => String(r.reason_id) === p.reason_id);
    return rows(reason ? [{ ...reason }] : []);
  }
  if (sql.startsWith("SELECT partner_id, skill_id, ticket_url, access_key FROM mission_country_map")) {
    return rows(db.partnerMap ? [{ ...db.partnerMap }] : []);
  }

  // request_master and the partner log.
  if (sql.startsWith("INSERT INTO request_master")) {
    const id = db.nextInsertId++;
    db.requests.push({ request_id: id, ...p });
    return header(1, id);
  }
  if (sql.startsWith("INSERT INTO ticket_api_log")) {
    db.ticketLog.push({ ...p });
    return header(1);
  }
  if (sql.startsWith("UPDATE request_master SET ticket_id")) {
    db.ticketUpdates.push({ ...p });
    return header(1);
  }

  throw new Error(`fakeDb: unexpected statement: ${sql.slice(0, 80)}`);
}

export function installFakeDb(): void {
  (pool as unknown as { query: unknown }).query = async (sqlIn: string, params: Params = {}) => {
    const sql = sqlIn.replace(/\s+/g, " ").trim();
    db.log.push(sql);
    if (db.failOn?.test(sql)) {
      const err = new Error("synthetic DB failure") as Error & { code: string };
      err.code = "ER_SYNTHETIC";
      throw err;
    }
    return handle(sql, params);
  };
}
