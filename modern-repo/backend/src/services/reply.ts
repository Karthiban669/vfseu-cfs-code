// Response transport (appendix §7): plaintext before verification, sealed after.
import type { Request, Response } from "express";
import type { DbRow } from "../config/db.js";
import { sealGCM, sessionKey } from "./crypto.js";
import { logServerError, writeErrorLog } from "./errorLog.js";
import { get, phpJsonEncode, phpToString } from "./phpCompat.js";

export const GENERIC_ERROR_MESSAGE = "Something went wrong. Please try again later.";
export const SESSION_EXPIRED_MESSAGE =
  "Your session has expired. Please return to the VFS Global website and submit the form again.";

/** Plain JSON reply: Content-Type application/json, PHP json_encode body. */
export function sendJson(res: Response, body: unknown, code = 200): void {
  res.status(code);
  res.setHeader("Content-Type", "application/json");
  res.end(phpJsonEncode(body));
}

/** Marks the request as verified; later replies are sealed ($GLOBALS['__enc_session']). */
export function setVerifiedSession(res: Response, session: DbRow): void {
  res.locals.encSession = session;
}

/** jsonExit(): sealed as {enc_data} when a verified session with a valid key exists. */
export function reply(res: Response, payload: unknown, code = 200): void {
  const session = res.locals.encSession as DbRow | undefined;
  const key = session ? sessionKey(session) : null;
  if (session && key) {
    sendJson(res, { enc_data: sealGCM(phpJsonEncode(payload), key, phpToString(session.session_id)) }, code);
    return;
  }
  sendJson(res, payload, code);
}

/** Endpoint `catch (Exception)` branch: log 'exception' with the raw post session_id. */
export async function failEndpoint(
  req: Request,
  res: Response,
  post: unknown,
  endpoint: string,
  logMessage: string,
  err: unknown,
  body: unknown = { status: 0, message: GENERIC_ERROR_MESSAGE },
): Promise<void> {
  logServerError(endpoint, err);
  await writeErrorLog(req, get(post, "session_id") ?? null, endpoint, "exception", logMessage);
  reply(res, body);
}
