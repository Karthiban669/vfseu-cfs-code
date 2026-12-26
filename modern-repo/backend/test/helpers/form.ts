// Shared formSubmission test data: a valid synthetic form and a session whose captcha is
// already stored (as getCaptcha would). Used by the form and security-limit tests.
import assert from "node:assert/strict";
import { call, startSession, type ClientSession } from "./client.js";
import { db } from "./fakeDb.js";

export const CAPTCHA = "AB12C";

export function validForm(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    country_id: "10",
    city_id: "20",
    first_name: "Tessa",
    last_name: "Tester",
    email: "tessa@example.test",
    reason_id: "40",
    reason_name: "Visa status",
    query_text: "When will my application be processed?",
    captcha: CAPTCHA.toLowerCase(), // compared case-insensitively
    privacy_accepted: "1",
    terms_accepted: "1",
    language_code: "en",
    ...over,
  };
}

/** New session with a known captcha already stored. */
export async function readySession(): Promise<ClientSession> {
  const s = await startSession();
  const row = db.sessions.get(s.sessionId);
  assert.ok(row);
  row.captcha_code = CAPTCHA;
  return s;
}

export const submit = (s: ClientSession, over: Record<string, unknown> = {}) => call("formSubmission", s, validForm(over));
