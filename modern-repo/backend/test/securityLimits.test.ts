// CHG-034 (partner TLS and redirects) and CHG-035 (per-IP limits) over HTTP with the fake DB
// and the local partner stub. Synthetic data only; nothing leaves 127.0.0.1.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { env } from "../src/config/env.js";
import { IP_LIMITS, consumeIpLimit } from "../src/services/ipRateLimit.js";
import { REDIRECT_REFUSED, redirectAllowed } from "../src/services/partnerTicket.js";
import { ORIGIN, call, post, startSession, type ClientSession } from "./helpers/client.js";
import { db } from "./helpers/fakeDb.js";
import { partner, resetState, startHarness, stopHarness } from "./helpers/harness.js";

const CAPTCHA = "AB12C";
const GENERIC = { status: 0, message: "Something went wrong. Please try again later." };
const UNABLE = { status: 0, message: "Unable to start session." };

before(startHarness);
after(stopHarness);
beforeEach(resetState);

async function readySession(): Promise<ClientSession> {
  const s = await startSession();
  const row = db.sessions.get(s.sessionId);
  assert.ok(row);
  row.captcha_code = CAPTCHA;
  return s;
}

const validForm = (over: Record<string, unknown> = {}) => ({
  country_id: "10",
  city_id: "20",
  first_name: "Tessa",
  last_name: "Tester",
  email: "tessa@example.test",
  reason_id: "40",
  query_text: "When will my application be processed?",
  captcha: CAPTCHA,
  privacy_accepted: "1",
  terms_accepted: "1",
  language_code: "en",
  ...over,
});

describe("partner TLS and redirects (CHG-034)", () => {
  it("verifies certificates by default", () => {
    assert.equal(env.partnerTlsVerify, true);
  });

  it("allows a redirect only to https on the same host and port", () => {
    const from = new URL("https://partner.example.test/api/partnerConsoleAddTicket");
    assert.equal(redirectAllowed(from, new URL("https://partner.example.test/v2/add")), true);
    assert.equal(redirectAllowed(from, new URL("https://other.example.test/api")), false);
    assert.equal(redirectAllowed(from, new URL("http://partner.example.test/api")), false);
    assert.equal(redirectAllowed(from, new URL("https://partner.example.test:8443/api")), false);
  });

  for (const [label, target] of [
    ["another host", () => partner.url.replace("127.0.0.1", "localhost") + "/partnerConsoleAddTicket"],
    ["http on the same host", () => partner.url + "/elsewhere"],
  ] as const) {
    it(`does not follow a redirect to ${label}; the request is kept and the failure logged`, async () => {
      partner.redirectTo = target();
      const s = await readySession();
      const r = await call("formSubmission", s, validForm());
      assert.equal(r.body.status, 1); // legacy ticket-failure path: CFS ticket id
      assert.match(String(r.body.ticket_id), /^CFS-[A-Z0-9]{5}$/);
      assert.equal(partner.paths.length, 1); // the redirect target received nothing
      assert.deepEqual(db.errors("ticket").map((e) => e.message), [REDIRECT_REFUSED]);
      assert.equal(db.requests.length, 1);
      assert.equal(db.ticketUpdates.length, 0);
    });
  }
});

describe("per-IP limits (CHG-035)", () => {
  it("counts per IP and reports only the first refusal of a window", () => {
    for (let i = 0; i < IP_LIMITS.getSession; i++) assert.equal(consumeIpLimit("getSession", "198.51.100.7").allowed, true);
    assert.deepEqual(consumeIpLimit("getSession", "198.51.100.7"), { allowed: false, firstRefusal: true });
    assert.deepEqual(consumeIpLimit("getSession", "198.51.100.7"), { allowed: false, firstRefusal: false });
    assert.equal(consumeIpLimit("getSession", "198.51.100.8").allowed, true);
    assert.equal(consumeIpLimit("formSubmission", "198.51.100.7").allowed, true);
  });

  it("refuses getSession over 30 a minute with the existing message, before any insert", async () => {
    const xff = { Origin: ORIGIN, "X-Forwarded-For": "203.0.113.5" };
    for (let i = 0; i < IP_LIMITS.getSession; i++) consumeIpLimit("getSession", "203.0.113.5");
    const r1 = await post("getSession", { mac_id: "a".repeat(32), client_pub: "x" }, xff);
    const r2 = await post("getSession", { mac_id: "a".repeat(32), client_pub: "x" }, xff);
    assert.deepEqual(r1.body, UNABLE);
    assert.deepEqual(r2.body, UNABLE);
    assert.equal(db.sessions.size, 0);
    assert.equal(db.errors("validation").length, 0); // refused before validation
    assert.deepEqual(db.errors("rate_limit").map((e) => e.ip_address), ["203.0.113.5"]); // logged once
    // Another address is not affected.
    const other = await post("getSession", { mac_id: "a".repeat(32), client_pub: "x" }, { Origin: ORIGIN, "X-Forwarded-For": "203.0.113.6" });
    assert.deepEqual(db.errors("validation").map((e) => e.message), ["Invalid client public key."]);
    assert.deepEqual(other.body, UNABLE);
  });

  it("refuses the 11th formSubmission in a minute with the generic reply and no validation", async () => {
    const s = await readySession();
    for (let i = 0; i < IP_LIMITS.formSubmission; i++) {
      const r = await call("formSubmission", s, { country_id: "" });
      assert.equal(r.body.message, "Please select the country where you will apply.");
    }
    const over = await call("formSubmission", s, validForm());
    assert.equal(over.sealed, true);
    assert.deepEqual(over.body, GENERIC);
    assert.equal(db.errors("validation").length, IP_LIMITS.formSubmission);
    assert.equal(db.errors("rate_limit").length, 1);
    assert.equal(db.requests.length, 0);
    assert.equal(partner.calls.length, 0);
  });

  it("refuses PII checks over 120 a minute per IP with the config block", async () => {
    for (let i = 0; i < IP_LIMITS.piiCheck; i++) consumeIpLimit("piiCheck", "127.0.0.1");
    const s = await startSession();
    const r = await call("pii-nlp", s, { field: "queryText", text: "When will my visa be ready?", language_code: "en" });
    assert.equal(r.body.status, 1);
    assert.equal(r.body.blocked, true);
    assert.deepEqual(r.body.types, ["config"]);
    assert.equal(r.body.message, "Unable to validate this field. Please try again later.");
    assert.equal(db.errors("rate_limit").length, 1);
  });
});
