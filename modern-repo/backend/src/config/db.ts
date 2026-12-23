import mysql from "mysql2/promise";
import { env } from "./env.js";

// Connection pool for the existing database. Creating the pool does not connect;
// the first query does. Parameterized statements only (backend/CLAUDE.md).
// Legacy runs the local DBQuery fallback (DEC-005): raw parameter binding and
// errors propagate to the endpoint's catch block.
export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  database: env.db.database,
  user: env.db.user,
  password: env.db.password,
  namedPlaceholders: true,
  timezone: "Z", // PHP and MySQL both run in UTC (DEC-008)
  connectionLimit: 10,
});
