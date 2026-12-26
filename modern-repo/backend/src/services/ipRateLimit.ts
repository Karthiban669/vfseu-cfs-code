// CHG-035 (supersedes the CHG-005 rejection): per-client-IP limits, in memory per process,
// fixed one-minute windows from the first counted request. The IP comes from clientIp()
// (X-Forwarded-For only through TRUSTED_PROXIES, CHG-009). Lost on restart.

export const IP_LIMITS = {
  getSession: 30,
  formSubmission: 10,
  piiCheck: 120,
} as const;

export type IpLimitName = keyof typeof IP_LIMITS;

/** error_log message for the first refusal of a window (all limits). */
export const RATE_LIMIT_LOG_MESSAGE = "Too many requests from this address.";

const WINDOW_MS = 60_000;

const windows = new Map<string, { count: number; resetAt: number; logged: boolean }>();

export interface IpLimitResult {
  allowed: boolean;
  /** True for the first refusal of this IP and limit in the current window (log it once). */
  firstRefusal: boolean;
}

/** Counts one request for this IP and limit. */
export function consumeIpLimit(name: IpLimitName, ip: string): IpLimitResult {
  const now = Date.now();
  const key = `${name}\u0000${ip}`;
  let w = windows.get(key);
  if (!w || w.resetAt <= now) {
    w = { count: 0, resetAt: now + WINDOW_MS, logged: false };
    windows.set(key, w);
  }
  w.count += 1;
  if (w.count <= IP_LIMITS[name]) return { allowed: true, firstRefusal: false };
  const firstRefusal = !w.logged;
  w.logged = true;
  return { allowed: false, firstRefusal };
}

/** Test helper: forget every counter. */
export function resetIpLimits(): void {
  windows.clear();
}

setInterval(() => {
  const now = Date.now();
  for (const [key, w] of windows) if (w.resetAt <= now) windows.delete(key);
}, WINDOW_MS).unref();
