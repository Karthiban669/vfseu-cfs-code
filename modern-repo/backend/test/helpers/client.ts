// Test client that behaves like the browser (FND appendix §5): ECDH P-256 handshake, HKDF
// key, AES-128-GCM envelope {session_token, mac_id, data} with AAD = session_id.
import { createCipheriv, createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { ALLOWED_HOST } from "./fakeDb.js";

export const BASE = "/test/api";
export const ORIGIN = `https://${ALLOWED_HOST}`;

export interface ClientSession {
  sessionId: string;
  token: string;
  macId: string;
  key: Buffer;
}

export interface ApiResult {
  status: number;
  headers: Headers;
  /** true when the reply was {enc_data} and opened with the session key. */
  sealed: boolean;
  body: Record<string, unknown>;
}

let baseUrl = "";
/** http://127.0.0.1:<port> of the app under test. */
export const appUrl = (): string => baseUrl;
export function useServer(server: Server): void {
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

export function seal(plain: string, key: Buffer, aad: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-128-gcm", key, iv, { authTagLength: 16 });
  c.setAAD(Buffer.from(aad, "latin1"));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return Buffer.concat([iv, ct, c.getAuthTag()]).toString("base64");
}

export function open(blob: string, key: Buffer, aad: string): string {
  const raw = Buffer.from(blob, "base64");
  const d = createDecipheriv("aes-128-gcm", key, raw.subarray(0, 12), { authTagLength: 16 });
  d.setAAD(Buffer.from(aad, "latin1"));
  d.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([d.update(raw.subarray(12, raw.length - 16)), d.final()]).toString("utf8");
}

/** Raw POST to an endpoint (no envelope). */
export async function post(
  endpoint: string,
  body: unknown,
  headers: Record<string, string> = { Origin: ORIGIN },
): Promise<{ status: number; headers: Headers; body: Record<string, unknown> }> {
  const res = await fetch(`${baseUrl}${BASE}/${endpoint}/`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? (JSON.parse(text) as Record<string, unknown>) : {} };
}

export async function startSession(macId = randomBytes(16).toString("hex")): Promise<ClientSession> {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const r = await post("getSession", { mac_id: macId, client_pub: ecdh.getPublicKey().toString("base64") });
  if (r.body.status !== 1) throw new Error(`getSession failed: ${JSON.stringify(r.body)}`);
  const sessionId = String(r.body.session_id);
  const shared = ecdh.computeSecret(Buffer.from(String(r.body.server_pub), "base64"));
  const key = Buffer.from(hkdfSync("sha256", shared, Buffer.from(sessionId, "latin1"), "cfs.session.v2", 16));
  const token = String((JSON.parse(open(String(r.body.enc_data), key, sessionId)) as { session_token: string }).session_token);
  return { sessionId, token, macId, key };
}

/** Sealed call; `inner` overrides parts of the envelope for negative tests. */
export async function call(
  endpoint: string,
  s: ClientSession,
  data: unknown,
  inner: Record<string, unknown> = {},
): Promise<ApiResult> {
  const envelope = JSON.stringify({ session_token: s.token, mac_id: s.macId, data, ...inner });
  const r = await post(endpoint, { session_id: s.sessionId, enc_data: seal(envelope, s.key, s.sessionId) });
  if (typeof r.body.enc_data === "string") {
    return { status: r.status, headers: r.headers, sealed: true, body: JSON.parse(open(r.body.enc_data, s.key, s.sessionId)) };
  }
  return { status: r.status, headers: r.headers, sealed: false, body: r.body };
}
