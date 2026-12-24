// FND-02 / FND-09 envelope and response handling (bundle L27 `lL`, `sL`, `uL`, `hL`, `oc`, `_i`;
// appendix §7, §12d, §12e).
import { http } from "./client";
import { openJson, sealJson } from "./crypto";
import type { ApiResult } from "./types";
import { K } from "../session/state";
import { getMacId } from "../session/macId";
import { dispatchAccessDenied, dispatchSessionExpired } from "../session/events";

/**
 * Logs a labelled error without request/response payloads (frontend/CLAUDE.md: no
 * secrets/tokens in logs). The bundle logs the whole error object; see report.
 */
export function logError(label: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(label, message);
}

/** `lL`: seal with the session key, AAD = session_id. */
async function sealWithSession(obj: unknown): Promise<string> {
  if (!K.encrypt_key || !K.session_id) throw new Error("Encryption key is not available.");
  return sealJson(obj, K.encrypt_key, K.session_id);
}

/** `sL`: open a sealed reply with the session key. */
async function openWithSession(blob: unknown): Promise<unknown> {
  if (!K.encrypt_key || !K.session_id) throw new Error("Encryption key is not available.");
  return openJson(blob, K.encrypt_key, K.session_id);
}

export interface Envelope {
  session_id: string | null;
  enc_data: string;
}

/** `uL`: inner key order session_token, mac_id, data. */
export async function buildEnvelope(data: object = {}): Promise<Envelope> {
  return {
    session_id: K.session_id,
    enc_data: await sealWithSession({ session_token: K.session_token, mac_id: getMacId(), data }),
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** `hL`: access-denied detection. */
export function isAccessDenied(value: unknown): boolean {
  if (!isObject(value)) return false;
  return (
    value.access_denied === 1 ||
    value.error === "Forbidden - Origin not allowed" ||
    (value.status === 0 && /access denied/i.test(String(value.message || "")))
  );
}

/**
 * `oc`: decrypt sealed replies, reject plaintext success, raise accessDenied /
 * sessionExpired window events.
 */
export async function handleResponse(raw: unknown): Promise<ApiResult> {
  if (!isObject(raw)) return { status: 0, message: "Invalid server response." };

  let result: unknown;
  if (raw.enc_data) {
    try {
      result = await openWithSession(raw.enc_data);
    } catch (e) {
      logError("Decrypt response Error:", e);
      return { status: 0, message: "Unable to read server response." };
    }
  } else if (raw.status === 1) {
    return { status: 0, message: "Invalid server response." };
  } else {
    result = raw;
  }

  if (isAccessDenied(result)) {
    dispatchAccessDenied();
    return { ...(result as ApiResult), access_denied: 1, status: 0 };
  }
  // Optional chaining: a sealed non-object plaintext is not evidenced (see report).
  if ((result as ApiResult | null)?.session_expired === 1) dispatchSessionExpired();
  return result as ApiResult;
}

interface HttpErrorLike {
  response?: { data?: unknown };
}

/**
 * `_i`: sealed POST. Sealing runs outside the try, so its errors reach the caller.
 * Non-2xx replies (axios rejection) still pass through `oc` for denied/expired.
 */
export async function postSealed<T extends ApiResult = ApiResult>(
  path: string,
  data: object,
): Promise<T> {
  const body = await buildEnvelope(data);
  try {
    const response = await http.post(path, body);
    return (await handleResponse(response.data)) as T;
  } catch (e) {
    const handled = await handleResponse((e as HttpErrorLike | null)?.response?.data);
    if (handled.session_expired === 1 || handled.access_denied === 1) return handled as T;
    throw e;
  }
}
