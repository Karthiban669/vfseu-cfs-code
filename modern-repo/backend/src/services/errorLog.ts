// writeErrorLog (appendix §8) and the redacted server log (CHG-001).
import type { Request } from "express";
import { dbExecute } from "../config/db.js";
import { clientIp } from "./clientIp.js";

/** Server-side log with no message text (messages can carry SQL values or PII). */
export function logServerError(context: string, err: unknown): void {
  const e = err as { name?: unknown; code?: unknown } | null;
  const name = typeof e?.name === "string" ? e.name : "Error";
  const code = typeof e?.code === "string" ? ` ${e.code}` : "";
  process.stderr.write(`[cfs] ${context}: ${name}${code}\n`);
}

/** INSERT INTO error_log; failures are swallowed as in legacy. */
export async function writeErrorLog(
  req: Request,
  sessionId: unknown,
  endpoint: string,
  errorType: string,
  message: string,
): Promise<void> {
  try {
    await dbExecute(
      "INSERT INTO error_log (session_id, endpoint, error_type, message, ip_address, created_on) VALUES (:session_id, :endpoint, :error_type, :message, :ip_address, NOW())",
      {
        session_id: sessionId ?? null,
        endpoint,
        error_type: errorType,
        message,
        ip_address: clientIp(req), // CHG-009
      },
    );
  } catch (err) {
    logServerError("writeErrorLog", err);
  }
}
