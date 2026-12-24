// FND-02 session storage, load and envelope verification (appendix §4, §6, §9a).
import type { Request, Response } from "express";
import { dbExecute, dbSelect, type DbRow } from "../config/db.js";
import { isSessionEndedByCaptcha } from "./captchaAttempts.js";
import { clientIp } from "./clientIp.js";
import { hashEquals, openGCM, sessionKey } from "./crypto.js";
import { writeErrorLog } from "./errorLog.js";
import { get, isPhpArray, phpToString, phpTrim, type PhpArray } from "./phpCompat.js";
import { SESSION_EXPIRED_MESSAGE, reply, setVerifiedSession } from "./reply.js";

const SESSION_MAX_AGE_SECONDS = 1800;
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** normalizeMacId(): trimmed value if 32-64 alphanumerics, else "". */
export function normalizeMacId(v: unknown): string {
  const m = phpTrim(phpToString(v));
  return /^[A-Za-z0-9]{32,64}$/.test(m) ? m : "";
}

/** getSession INSERT; storedKey is the CHG-002 wrapped key (both key columns). */
export async function insertSession(
  req: Request,
  s: { sessionId: string; sessionToken: string; macId: string; storedKey: string },
): Promise<void> {
  await dbExecute(
    `INSERT INTO form_sessions (session_id, session_token, mac_id, encrypt_key, decrypt_key, ip_address, user_agent, expires_on, status, created_on)
VALUES (:session_id, :session_token, :mac_id, :encrypt_key, :decrypt_key, :ip_address, :user_agent, DATE_ADD(NOW(), INTERVAL 30 MINUTE), 0, NOW())`,
    {
      session_id: s.sessionId,
      session_token: s.sessionToken,
      mac_id: s.macId,
      encrypt_key: s.storedKey,
      decrypt_key: s.storedKey,
      ip_address: clientIp(req), // CHG-009
      user_agent: req.headers["user-agent"] ?? "",
    },
  );
}

/** loadSession(): SQL match plus exact, constant-time comparison of all three values. */
async function loadSession(sessionIdIn: unknown, sessionTokenIn: unknown, macIdIn: unknown): Promise<DbRow | null> {
  const sessionId = phpTrim(phpToString(sessionIdIn));
  const sessionToken = phpTrim(phpToString(sessionTokenIn));
  const macId = normalizeMacId(macIdIn);
  if (sessionId === "" || sessionToken === "" || macId === "") return null;
  const rows = await dbSelect(
    "SELECT * FROM form_sessions WHERE session_id = :session_id AND session_token = :session_token AND mac_id = :mac_id AND status = 0 AND expires_on >= NOW() LIMIT 1",
    { session_id: sessionId, session_token: sessionToken, mac_id: macId },
  );
  const row = rows[0];
  if (!row) return null;
  if (
    !hashEquals(phpToString(row.session_id), sessionId) ||
    !hashEquals(phpToString(row.session_token), sessionToken) ||
    !hashEquals(phpToString(row.mac_id), macId)
  ) {
    return null;
  }
  return row;
}

/** strtotime() of a MySQL 'Y-m-d H:i:s' string in UTC (DEC-008); 0 when unparseable. */
function strtotimeUtc(v: unknown): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(phpToString(v));
  if (!m) return 0;
  const d = new Date(0);
  d.setUTCFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  d.setUTCHours(Number(m[4]), Number(m[5]), Number(m[6]), 0);
  return Math.floor(d.getTime() / 1000);
}

function decodeJson(bytes: Buffer | null): unknown {
  if (!bytes) return null;
  try {
    return JSON.parse(utf8.decode(bytes));
  } catch {
    return null;
  }
}

export interface VerifiedEnvelope {
  payload: PhpArray;
  session: DbRow;
}

/**
 * decryptEnvelope() (appendix §6). Returns null after sending the reply for a failed
 * check. DB errors propagate to the endpoint's catch, as in legacy.
 */
export async function decryptEnvelope(
  req: Request,
  res: Response,
  post: unknown,
  endpoint: string,
): Promise<VerifiedEnvelope | null> {
  const sessionId = phpTrim(phpToString(get(post, "session_id") ?? ""));
  const encData = phpToString(get(post, "enc_data") ?? "");

  const expire = async (message: string): Promise<null> => {
    await writeErrorLog(req, sessionId !== "" ? sessionId : null, endpoint, "session", message);
    reply(res, { status: 0, session_expired: 1, message: SESSION_EXPIRED_MESSAGE });
    return null;
  };

  // 1
  if (!/^[A-Za-z0-9]{32}$/.test(sessionId) || encData === "") return expire("Invalid or expired session.");

  // 2
  const candidates = await dbSelect(
    "SELECT * FROM form_sessions WHERE session_id = :session_id AND status = 0 AND expires_on >= NOW() LIMIT 1",
    { session_id: sessionId },
  );
  const candidate = candidates[0];
  const key = candidate ? sessionKey(candidate) : null;
  if (!candidate || !key) return expire("Invalid or expired session.");

  // 3
  const inner = decodeJson(openGCM(encData, key, sessionId));
  if (!isPhpArray(inner)) return expire("Envelope failed authentication.");

  // 4
  const macId = normalizeMacId(get(inner, "mac_id") ?? "");
  const session = await loadSession(sessionId, get(inner, "session_token") ?? "", macId);
  if (!session) {
    const storedMac = normalizeMacId(candidate.mac_id ?? "");
    const mismatch = macId !== "" && storedMac !== "" && !hashEquals(storedMac, macId);
    return expire(mismatch ? "Session device mismatch." : "Invalid or expired session.");
  }

  // 5
  const createdOn = strtotimeUtc(session.created_on);
  if (createdOn && Math.floor(Date.now() / 1000) - createdOn > SESSION_MAX_AGE_SECONDS) {
    return expire("Session older than 30 minutes.");
  }

  // CHG-012 (amended) / DEC-028: a session that reached the wrong-captcha cap is ended
  // for every endpoint (in-memory; lost on restart).
  if (isSessionEndedByCaptcha(sessionId)) return expire("Invalid or expired session.");

  // 6: from here every reply is sealed
  setVerifiedSession(res, session);

  // 7
  const payload = get(inner, "data");
  if (!isPhpArray(payload)) {
    await writeErrorLog(req, sessionId, endpoint, "decrypt", "Invalid payload.");
    reply(res, { status: 0, message: "Invalid Payload" });
    return null;
  }
  return { payload, session };
}
