// FND-01 host allow-list (appendix §2). The is_from IP guard (appendix §3) was removed by CHG-027.
import type { Request } from "express";
import { dbSelect } from "../config/db.js";
import { asciiLower, phpParseHttpUrl, phpToString, phpTrim } from "./phpCompat.js";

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
