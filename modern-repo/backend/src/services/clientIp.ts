// FND-01 client address helpers (appendix §3) with CHG-009 (Express trust proxy).
import { isIP } from "node:net";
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

function ipv4ToInt(ip: string): number {
  return ip.split(".").reduce((acc, part) => acc * 256 + Number(part), 0);
}

function ipv6ToBigInt(ip: string): bigint {
  let addr = ip;
  if (addr.includes(".")) {
    const c = addr.lastIndexOf(":");
    const o = addr.slice(c + 1).split(".").map(Number);
    addr = `${addr.slice(0, c + 1)}${(((o[0] ?? 0) << 8) | (o[1] ?? 0)).toString(16)}:${(((o[2] ?? 0) << 8) | (o[3] ?? 0)).toString(16)}`;
  }
  let groups: string[];
  if (addr.includes("::")) {
    const [head = "", tail = ""] = addr.split("::");
    const h = head ? head.split(":") : [];
    const t = tail ? tail.split(":") : [];
    groups = [...h, ...Array<string>(8 - h.length - t.length).fill("0"), ...t];
  } else {
    groups = addr.split(":");
  }
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(parseInt(g || "0", 16)), 0n);
}

// GAP-FND-7 settled: PHP FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE lists.
const V4_NON_PUBLIC: Array<[string, number]> = [
  ["10.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16],
  ["0.0.0.0", 8], ["127.0.0.0", 8], ["169.254.0.0", 16], ["240.0.0.0", 4],
];
const V6_NON_PUBLIC: Array<[string, number]> = [
  ["fc00::", 7],
  ["::1", 128], ["::", 128], ["::ffff:0:0", 96], ["fe80::", 10],
];

/** filter_var($ip, FILTER_VALIDATE_IP, NO_PRIV_RANGE | NO_RES_RANGE) !== false */
export function isPublicIp(ip: string): boolean {
  const family = ip.includes("%") ? 0 : isIP(ip);
  if (family === 4) {
    const n = ipv4ToInt(ip);
    return !V4_NON_PUBLIC.some(([net, bits]) => Math.floor(n / 2 ** (32 - bits)) === Math.floor(ipv4ToInt(net) / 2 ** (32 - bits)));
  }
  if (family === 6) {
    const n = ipv6ToBigInt(ip);
    return !V6_NON_PUBLIC.some(([net, bits]) => n >> BigInt(128 - bits) === ipv6ToBigInt(net) >> BigInt(128 - bits));
  }
  return false;
}

/**
 * cfs_client_ip() for the is_from guard: the socket address if public, else the
 * right-most public X-Forwarded-For entry. CHG-009: only entries reached through
 * TRUSTED_PROXIES are considered (req.ips is empty when no proxy is trusted).
 */
export function cfsClientIp(req: Request): string {
  const remote = normalizeIp(req.socket.remoteAddress);
  if (remote === "" || isPublicIp(remote)) return remote;
  for (const ip of [...req.ips].reverse()) {
    const candidate = normalizeIp(ip);
    if (isPublicIp(candidate)) return candidate;
  }
  return remote;
}
