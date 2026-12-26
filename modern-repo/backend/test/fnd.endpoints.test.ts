// FND endpoints over HTTP with the fake DB: health contract (DEC-037), CORS (CHG-004),
// host allow-list (FND-01), getSession (FND-02, CHG-002), envelope checks (appendix §6),
// getCaptcha (FND-04). Synthetic data only.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { ORIGIN, appUrl, call, post, startSession } from "./helpers/client.js";
import { db } from "./helpers/fakeDb.js";
import { resetState, startHarness, stopHarness } from "./helpers/harness.js";

const EXPIRED = "Your session has expired. Please return to the VFS Global website and submit the form again.";

before(startHarness);
after(stopHarness);
beforeEach(resetState);

describe("health and CORS", () => {
  it("GET /health returns status, app and sha without touching the DB", async () => {
    const res = await fetch(`${appUrl()}/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "ok", app: "", sha: "" });
    assert.equal(db.log.length, 0);
    // CHG-032: same security headers as the endpoints.
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.match(res.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
  });

  for (const path of ["/", "/nope", "/test/api/unknown/", "/test/api/getsession/"]) {
    it(`answers ${path} with a JSON 404 and the security headers (CHG-032)`, async () => {
      const res = await fetch(`${appUrl()}${path}`, { method: "POST" });
      assert.equal(res.status, 404);
      assert.match(res.headers.get("content-type") ?? "", /^application\/json/);
      assert.equal(res.headers.get("x-frame-options"), "DENY");
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      assert.equal(res.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
      assert.match(res.headers.get("content-security-policy") ?? "", /default-src 'self'/);
      assert.equal(res.headers.get("x-powered-by"), null);
      assert.deepEqual(await res.json(), { status: 0, message: "Not found." });
      assert.equal(db.log.length, 0);
    });
  }

  it("refuses a disallowed origin with 403 and no Allow-Origin header (CHG-004)", async () => {
    const r = await post("getSession", {}, { Origin: "https://evil.example.test" });
    assert.equal(r.status, 403);
    assert.equal(r.headers.get("access-control-allow-origin"), null);
    assert.deepEqual(r.body, { status: 0, access_denied: 1, message: "Access denied.", error: "Forbidden - Origin not allowed" });
  });

  it("echoes an allowed origin and sets the security headers", async () => {
    const r = await post("getSession", {});
    assert.equal(r.headers.get("access-control-allow-origin"), ORIGIN);
    assert.equal(r.headers.get("x-frame-options"), "DENY");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  });

  it("refuses a request whose host is not in allowed_networks and logs it (FND-01)", async () => {
    const r = await post("getSession", {}, { Referer: "https://other.example.test/page" });
    assert.equal(r.status, 403);
    assert.deepEqual(r.body, { status: 0, access_denied: 1, message: "Access denied." });
    assert.equal(db.errors("host").length, 1);
  });
});

describe("getSession (FND-02)", () => {
  it("rejects a missing mac_id and a bad client key with the same message", async () => {
    const noMac = await post("getSession", { client_pub: "x" });
    assert.deepEqual(noMac.body, { status: 0, message: "Unable to start session." });
    const badKey = await post("getSession", { mac_id: "a".repeat(32), client_pub: "bm90IGEga2V5" });
    assert.deepEqual(badKey.body, { status: 0, message: "Unable to start session." });
    assert.deepEqual(db.errors("validation").map((r) => r.message), ["mac_id missing.", "Invalid client public key."]);
    assert.equal(db.sessions.size, 0);
  });

  it("creates a session the client can use; the key is stored wrapped (CHG-002)", async () => {
    const s = await startSession();
    const row = db.sessions.get(s.sessionId);
    assert.ok(row);
    assert.match(s.sessionId, /^[A-Za-z0-9]{32}$/);
    assert.equal(row.session_token, s.token);
    assert.match(row.encrypt_key, /^[0-9a-f]{32}$/);
    assert.equal(row.encrypt_key, row.decrypt_key);
    assert.notEqual(row.encrypt_key, s.key.toString("hex")); // never the raw key
    assert.equal(row.status, 0);
  });
});

describe("envelope checks (appendix §6)", () => {
  it("expires a malformed session id, in plaintext", async () => {
    const r = await post("IamLive", { session_id: "short", enc_data: "x" });
    assert.deepEqual(r.body, { status: 0, session_expired: 1, message: EXPIRED });
  });

  it("expires an envelope sealed with the wrong key", async () => {
    const s = await startSession();
    const r = await call("IamLive", { ...s, key: Buffer.alloc(16, 7) }, {});
    assert.equal(r.sealed, false);
    assert.equal(r.body.session_expired, 1);
    assert.deepEqual(db.errors("session").map((e) => e.message), ["Envelope failed authentication."]);
  });

  it("reports a device mismatch when the mac_id differs", async () => {
    const s = await startSession();
    const r = await call("IamLive", s, {}, { mac_id: "b".repeat(32) });
    assert.equal(r.body.session_expired, 1);
    assert.deepEqual(db.errors("session").map((e) => e.message), ["Session device mismatch."]);
  });

  it("expires a session older than 30 minutes", async () => {
    const s = await startSession();
    const row = db.sessions.get(s.sessionId);
    assert.ok(row);
    row.created_on = new Date(Date.now() - 31 * 60_000).toISOString().slice(0, 19).replace("T", " ");
    const r = await call("IamLive", s, {});
    assert.equal(r.body.session_expired, 1);
    assert.deepEqual(db.errors("session").map((e) => e.message), ["Session older than 30 minutes."]);
  });

  it("answers a non-object payload with a sealed Invalid Payload", async () => {
    const s = await startSession();
    const r = await call("IamLive", s, "not an object");
    assert.equal(r.sealed, true);
    assert.deepEqual(r.body, { status: 0, message: "Invalid Payload" });
  });

  it("seals the reply of a valid call", async () => {
    const s = await startSession();
    const r = await call("IamLive", s, {});
    assert.equal(r.sealed, true);
    assert.equal(r.body.status, 1);
  });
});

describe("getCaptcha (FND-04)", () => {
  it("returns a JPEG data URL and stores the code on the session", async () => {
    const s = await startSession();
    const r = await call("getCaptcha", s, {});
    assert.equal(r.sealed, true);
    assert.equal(r.body.status, 1);
    assert.match(String(r.body.captcha_image), /^data:image\/jpeg;base64,\/9j\//);
    assert.notEqual(db.sessions.get(s.sessionId)?.captcha_code, "");
  });
});
