// FND-01 client address helpers (appendix §3) with CHG-009 (Express trust proxy).
import type { Request } from "express";

/** Socket addresses on a dual-stack listener arrive as ::ffff:a.b.c.d; use the IPv4 form. */
function normalizeIp(ip: string | undefined): string {
  const value = (ip ?? "").trim();
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(value);
  return mapped?.[1] ?? value;
}

/**
 * Stored ip_address (legacy getRealIpAddr). CHG-009: X-Forwarded-For only through
 * TRUSTED_PROXIES (Express trust proxy), otherwise the socket address.
 */
export function clientIp(req: Request): string {
  return normalizeIp(req.ip);
}
