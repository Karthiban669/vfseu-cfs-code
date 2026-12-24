// FND-01 host allow-list (appendix §2) and is_from guard (appendix §3).
import type { Request, Response } from "express";
import { dbSelect, type DbRow } from "../config/db.js";
import { env } from "../config/env.js";
import { cfsClientIp } from "./clientIp.js";
import { writeErrorLog } from "./errorLog.js";
import { asciiLower, get, phpIntval, phpParseHttpUrl, phpToString, phpTrim } from "./phpCompat.js";
import { reply } from "./reply.js";

/** getRequestHost(): host from Origin, else Referer. */
export function getRequestHost(req: Request): string {
  for (const candidate of [req.headers.origin, req.headers.referer]) {
    const v = phpTrim(phpToString(candidate ?? ""));
    if (v === "") continue;
    const host = /^https?:\/\//i.test(v)
      ? asciiLower(phpParseHttpUrl(v)?.host ?? "")
      : asciiLower(v.split(":")[0] ?? "");
    if (host !== "") return host;
  }
  return "";
}

function normalizeAllowedHost(value: unknown): string {
  let s = asciiLower(phpTrim(phpToString(value)));
  s = s.replace(/^https?:\/\//i, "");
  s = s.split("/")[0] ?? "";
  return s.split(":")[0] ?? "";
}

/** isAllowedHost(): no query when the request host is empty. */
export async function isAllowedHost(req: Request): Promise<boolean> {
  const host = getRequestHost(req);
  if (host === "") return false;
  const rows = await dbSelect("SELECT allowed_host FROM allowed_networks WHERE status = 1");
  for (const row of rows) {
    const allowed = normalizeAllowedHost(row.allowed_host);
    if (allowed !== "" && host === allowed) return true;
  }
  return false;
}

/**
 * cfs_guard_is_from(): returns true when the request was denied (sealed reply sent).
 * Host from req.hostname (GAP-FND-6 settlement).
 */
export async function guardIsFrom(
  req: Request,
  res: Response,
  payload: unknown,
  session: DbRow,
  endpoint: string,
): Promise<boolean> {
  if (phpIntval(get(payload, "is_from") ?? 0) !== 1) return false;
  const serverHost = asciiLower(req.hostname ?? "");
  if (serverHost.includes("uat.") || serverHost === "localhost" || serverHost === "127.0.0.1") return false;
  const ip = cfsClientIp(req);
  if (env.isFromAllowedIps.includes(ip)) return false;
  await writeErrorLog(req, session.session_id ?? null, endpoint, "access", `is_from used from a non-allowed IP: ${ip}`);
  reply(res, { status: 0, access_denied: 1, message: "Access denied." });
  return true;
}
