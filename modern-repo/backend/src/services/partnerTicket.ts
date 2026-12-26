// FORM-03 partner console ticket (FORM appendix §2e) and ticket_api_log (§2f).
// CHG-034 (supersedes the CHG-017 rejection): certificates verified unless
// PARTNER_TLS_VERIFY=false; redirects followed only to https on the same host.
// CHG-026: Node HTTP error texts go to the internal logs. CHG-011 / DEC-027:
// masked ticket_api_log.payload. No retry (CHG-018 rejected).
import http from "node:http";
import https from "node:https";
import { dbExecute } from "../config/db.js";
import { env } from "../config/env.js";
import { logServerError } from "./errorLog.js";
import { get, isPhpArray, phpIntval, phpJsonEncodeUnescapedUnicode, phpTrim, phpUrlencode } from "./phpCompat.js";

const TIMEOUT_MS = 60_000;
// libcurl's limit is version-dependent (GAP-FORM-5); CHG-026 lets redirect details follow
// the Node implementation. 30 is a mechanical choice.
const MAX_REDIRECTS = 30;

export type TicketInfo = Record<string, unknown>;

export interface PartnerTicketResult {
  ok: boolean;
  ticket_id: number;
  http_code: number;
  request_payload: string;
  /** Payload sent including access_key (for CHG-011 masking; never logged as-is). */
  request_info: TicketInfo;
  response: string;
  error?: string;
  payload?: unknown;
}

interface HttpOutcome {
  status: number;
  location: string | undefined;
  body: Buffer;
}

function requestOnce(url: URL, method: string, body: string | null, signal: AbortSignal): Promise<HttpOutcome> {
  return new Promise((resolve, reject) => {
    // libcurl defaults: Accept */*, no User-Agent; the custom Content-Type is kept on redirects.
    const headers: Record<string, string> = {
      Accept: "*/*",
      "Content-Type": "application/x-www-form-urlencoded",
    };
    if (body !== null) headers["Content-Length"] = String(Buffer.byteLength(body, "utf8"));
    const onResponse = (res: http.IncomingMessage) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, location: res.headers.location, body: Buffer.concat(chunks) }));
      res.on("error", reject);
      res.on("close", () => {
        if (!res.complete) reject(new Error("aborted"));
      });
    };
    const req =
      url.protocol === "https:"
        ? https.request(url, { method, headers, signal, rejectUnauthorized: env.partnerTlsVerify }, onResponse) // CHG-034
        : http.request(url, { method, headers, signal }, onResponse); // other schemes: Node rejects
    req.on("error", reject);
    req.end(body ?? undefined);
  });
}

export const REDIRECT_REFUSED = "Redirect to another host or to http refused.";

/** CHG-034: a redirect is followed only to https on the same host and port. */
export function redirectAllowed(from: URL, to: URL): boolean {
  return to.protocol === "https:" && to.host === from.host;
}

/** POST with libcurl-like redirect following (301/302/303 → GET, 307/308 keep POST). */
async function postForm(target: string, body: string): Promise<{ status: number; body: string }> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  // libcurl assumes http:// when the URL has no scheme.
  let url = new URL(/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(target) ? target : `http://${target}`);
  let method = "POST";
  let sendBody: string | null = body;
  for (let hops = 0; ; hops++) {
    let res: HttpOutcome;
    try {
      res = await requestOnce(url, method, sendBody, signal);
    } catch (err) {
      // Prefer the timeout reason's text when the deadline aborted the request.
      if (signal.aborted && signal.reason instanceof Error) throw signal.reason;
      throw err;
    }
    if ([301, 302, 303, 307, 308].includes(res.status) && res.location) {
      if (hops >= MAX_REDIRECTS) throw new Error(`Maximum (${MAX_REDIRECTS}) redirects followed`);
      const next = new URL(res.location, url);
      if (!redirectAllowed(url, next)) throw new Error(REDIRECT_REFUSED); // CHG-034
      url = next;
      if (res.status === 303 || ((res.status === 301 || res.status === 302) && method === "POST")) {
        method = "GET";
        sendBody = null;
      }
      continue;
    }
    return { status: res.status, body: res.body.toString("utf8") };
  }
}

function jsonDecodeArray(s: string): unknown {
  try {
    const v: unknown = JSON.parse(s);
    return isPhpArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** createPartnerConsoleTicket() (§2e). Never throws. */
export async function createPartnerConsoleTicket(
  ticketUrl: string,
  accessKeyIn: string,
  info: TicketInfo,
): Promise<PartnerTicketResult> {
  const base = rtrimSlashes(phpTrim(ticketUrl)); // rtrim(trim($ticketUrl), '/')
  const accessKey = phpTrim(accessKeyIn);
  const requestInfo: TicketInfo = { ...info, access_key: accessKey };
  const requestPayload = phpJsonEncodeUnescapedUnicode(requestInfo);
  const base0 = { ticket_id: 0, request_payload: requestPayload, request_info: requestInfo };

  if (base === "" || accessKey === "") {
    const msg = "Missing ticket_url or access_key.";
    return { ok: false, http_code: 0, ...base0, response: msg, error: msg };
  }

  const url = /\/partnerConsoleAddTicket\n?$/i.test(base) ? base : `${base}/partnerConsoleAddTicket`;
  const body = `ticketinfo=${phpUrlencode(requestPayload)}`;

  let httpCode = 0;
  let response: string;
  try {
    const r = await postForm(url, body);
    httpCode = r.status; // recorded, never checked (legacy)
    response = r.body;
  } catch (err) {
    const raw = (err instanceof Error && err.message) || "Ticket API request failed."; // CHG-026
    return { ok: false, http_code: httpCode, ...base0, response: raw, error: raw };
  }

  let d = jsonDecodeArray(response);
  if (d === null) d = jsonDecodeArray(phpTrim(response, '" \t\n\r'));
  let ticketId = d !== null ? phpIntval(get(d, "ticket_id") ?? 0) : 0;
  if (ticketId <= 0) {
    const m = /"ticket_id"[ \t\n\v\f\r]*:[ \t\n\v\f\r]*([0-9]+)/.exec(response);
    if (m) ticketId = phpIntval(m[1]);
  }
  if (ticketId <= 0) {
    return { ok: false, http_code: httpCode, ...base0, ticket_id: 0, response, error: "Ticket API did not return ticket_id." };
  }
  return { ok: true, http_code: httpCode, ...base0, ticket_id: ticketId, response, payload: d ?? [] };
}

function rtrimSlashes(s: string): string {
  let end = s.length;
  while (end > 0 && s.charAt(end - 1) === "/") end--;
  return s.slice(0, end);
}

// ---- CHG-011 / DEC-027 masking --------------------------------------------------------

function maskName(v: unknown): unknown {
  if (typeof v !== "string") return v;
  const chars = [...v];
  if (chars.length === 0) return v;
  // DEC-027 "first + *** + last char"; a 1-character name is written once (DEC-033).
  if (chars.length === 1) return `${chars[0]}***`;
  return `${chars[0]}***${chars[chars.length - 1]}`;
}

function maskEmail(v: unknown): unknown {
  if (typeof v !== "string") return v;
  const at = v.indexOf("@");
  if (at <= 0) return maskName(v);
  const first = [...v.slice(0, at)][0] ?? "";
  return `${first}***${v.slice(at)}`;
}

/** ticket_api_log.payload: access_key redacted, names/email masked, query fields removed. */
export function maskedTicketPayload(info: TicketInfo): string {
  const out: TicketInfo = {};
  for (const [key, value] of Object.entries(info)) {
    if (key === "query_message" || key === "query") continue;
    if (key === "access_key") out[key] = "[REDACTED]";
    else if (key === "first_name" || key === "last_name") out[key] = maskName(value);
    else if (key === "email_id") out[key] = maskEmail(value);
    else out[key] = value;
  }
  return phpJsonEncodeUnescapedUnicode(out);
}

/** logTicketApiCall() (§2f): '' → NULL; failures swallowed (server log name/code only). */
export async function logTicketApiCall(
  sessionId: string,
  sessionToken: string,
  requestId: string | null,
  payload: string,
  response: string,
): Promise<void> {
  const nullIfEmpty = (v: string | null) => (v === null || v === "" ? null : v);
  try {
    await dbExecute(
      "INSERT INTO ticket_api_log (session_id, session_token, request_id, payload, response, created_on) VALUES (:session_id, :session_token, :request_id, :payload, :response, NOW())",
      {
        session_id: nullIfEmpty(sessionId),
        session_token: nullIfEmpty(sessionToken),
        request_id: nullIfEmpty(requestId),
        payload: nullIfEmpty(payload),
        response: nullIfEmpty(response),
      },
    );
  } catch (err) {
    logServerError("logTicketApiCall", err);
  }
}
