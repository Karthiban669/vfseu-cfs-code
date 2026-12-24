// CHG-012 (amended) / DEC-028: wrong-captcha counter per session in backend memory (no new
// column; lost on restart). After 5 wrong attempts the session is treated as ended.

export const MAX_WRONG_CAPTCHA_ATTEMPTS = 5;
// Sessions live at most 30 minutes (FND §6); entries are kept a little longer, then dropped.
const RETAIN_MS = 35 * 60_000;

const attempts = new Map<string, { wrong: number; ended: boolean; firstAt: number }>();

/** Records one wrong captcha; returns the session's wrong-attempt count. */
export function recordWrongCaptcha(sessionId: string): number {
  const entry = attempts.get(sessionId) ?? { wrong: 0, ended: false, firstAt: Date.now() };
  entry.wrong += 1;
  if (entry.wrong >= MAX_WRONG_CAPTCHA_ATTEMPTS) entry.ended = true;
  attempts.set(sessionId, entry);
  return entry.wrong;
}

/** True once the session reached the wrong-captcha cap. */
export function isSessionEndedByCaptcha(sessionId: string): boolean {
  return attempts.get(sessionId)?.ended === true;
}

setInterval(() => {
  const cutoff = Date.now() - RETAIN_MS;
  for (const [key, entry] of attempts) if (entry.firstAt < cutoff) attempts.delete(key);
}, 60_000).unref();
