import mysql, { type ResultSetHeader, type RowDataPacket } from "mysql2/promise";
import { env } from "./env.js";
import { phpToString } from "../services/phpCompat.js";

// Connection pool for the existing database. Creating the pool does not connect;
// the first query does. Parameterized statements only (backend/CLAUDE.md).
export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  database: env.db.database,
  user: env.db.user,
  password: env.db.password,
  namedPlaceholders: true,
  // Converts JS Date values only; the session time zone is set per connection below (CHG-030).
  timezone: "Z",
  dateStrings: true, // DEC-021: DATETIME stays a string; INT columns come back as numbers
  connectionLimit: 10,
});

// CHG-030: force every pooled connection to UTC before it is handed out, so NOW() and
// DATETIME values match the UTC reading in session expiry whatever the server's own zone.
// mysql2 runs commands on a connection in order, so this SET precedes the first query.
// On failure the connection is destroyed rather than used with the wrong zone.
pool.pool.on("connection", (conn) => {
  conn.query("SET time_zone = '+00:00'", (err) => {
    if (err) {
      process.stderr.write(`[cfs] db: SET time_zone failed (${err.code ?? err.name})\n`);
      conn.destroy();
    }
  });
});

export type DbRow = Record<string, unknown>;

// DEC-005 (legacy local DBQuery): every value bound as a string (PDO::PARAM_STR under
// emulated prepares), null as SQL NULL; errors are not caught here and propagate.
function bind(params: Record<string, unknown>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(params)) {
    out[k] = v === null || v === undefined ? null : phpToString(v);
  }
  return out;
}

/** SELECT: list of rows ([] when empty). */
export async function dbSelect(sql: string, params: Record<string, unknown> = {}): Promise<DbRow[]> {
  const [rows] = await pool.query<RowDataPacket[]>(sql, bind(params));
  return rows as DbRow[];
}

/** Non-SELECT: legacy DBQuery returns true whatever the affected-row count. */
export async function dbExecute(sql: string, params: Record<string, unknown> = {}): Promise<true> {
  await pool.query(sql, bind(params));
  return true;
}

/**
 * INSERT followed by PDO lastInsertId() (FORM appendix §1.10): the id comes from the
 * same statement's result, so it is the connection's own id, as a string ("0" if none).
 */
export async function dbInsert(sql: string, params: Record<string, unknown> = {}): Promise<string> {
  const [result] = await pool.query<ResultSetHeader>(sql, bind(params));
  return String(result.insertId);
}

/** Conditional UPDATE needing the matched-row count (CHG-013 claim only; legacy has no such call). */
export async function dbExecuteCount(sql: string, params: Record<string, unknown> = {}): Promise<number> {
  const [result] = await pool.query<ResultSetHeader>(sql, bind(params));
  return result.affectedRows;
}
