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

function handle(sql: string, p: Params): Result {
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
    const known = p.language_id === "1" || p.language_code === "en";
    return rows(known ? [{ language_id: 1 }] : []);
  }
  if (sql.startsWith("SELECT 1 FROM request_master WHERE mioot_ticket_id")) return rows([]);
  if (sql.startsWith("SELECT country_id, country_name FROM country_list")) {
    return rows(p.country_id === "10" ? [{ country_id: 10, country_name: "Testland" }] : []);
  }
  if (sql.startsWith("SELECT cl.city_id, cl.city_name, cm.mission_id")) {
    return rows(p.city_id === "20" && p.country_id === "10" ? [{ city_id: 20, city_name: "Test City", mission_id: 30, country_id: 10 }] : []);
  }
  if (sql.startsWith("SELECT mission_id, mission_name FROM mission_list")) {
    return rows(p.mission_id === "30" ? [{ mission_id: 30, mission_name: "Test Mission" }] : []);
  }
  if (sql.startsWith("SELECT rl.reason_id, rl.is_others")) {
    if (p.country_id !== "10" || p.mission_id !== "30") return rows([]);
    const reason = [REASON_STATUS, REASON_OTHERS].find((r) => String(r.reason_id) === p.reason_id);
    return rows(reason ? [{ ...reason }] : []);
  }
  if (sql.startsWith("SELECT language_id, language_code, script_key, allowed_regex FROM pii_language_script")) return rows([]);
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
