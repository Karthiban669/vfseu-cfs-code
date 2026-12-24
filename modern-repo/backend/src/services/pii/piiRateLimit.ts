// CHG-016 (DEC-030): 30 PII checks per minute per session, counted only for checks that
// reach the detector (after the blank check and script gate), for pii-nlp and the
// submit-time scans. Fixed window from the first counted check, in memory (like the
// legacy express-rate-limit MemoryStore it replaces); lost on restart.

const LIMIT = 30;
const WINDOW_MS = 60_000;

const windows = new Map<string, { count: number; resetAt: number }>();

/** Counts one check; false when this check is over the limit. */
export function consumePiiCheck(sessionKey: string): boolean {
  const now = Date.now();
  let w = windows.get(sessionKey);
  if (!w || w.resetAt <= now) {
    w = { count: 0, resetAt: now + WINDOW_MS };
    windows.set(sessionKey, w);
  }
  w.count += 1;
  return w.count <= LIMIT;
}

setInterval(() => {
  const now = Date.now();
  for (const [key, w] of windows) if (w.resetAt <= now) windows.delete(key);
}, WINDOW_MS).unref();
