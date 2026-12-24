// FORM-03 log masking (CHG-011, DEC-027, DEC-033), CHG-012 wrong-captcha cap (DEC-028),
// CHG-016 PII check limit (DEC-030) and the PHP intval() parity the guards rely on.
// All names, emails and keys are synthetic.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_WRONG_CAPTCHA_ATTEMPTS, isSessionEndedByCaptcha, recordWrongCaptcha } from "../src/services/captchaAttempts.js";
import { maskedTicketPayload } from "../src/services/partnerTicket.js";
import { phpIntval } from "../src/services/phpCompat.js";
import { consumePiiCheck } from "../src/services/pii/piiRateLimit.js";

describe("maskedTicketPayload (CHG-011, DEC-027, DEC-033)", () => {
  const logged = JSON.parse(
    maskedTicketPayload({
      access_key: "synthetic-access-key",
      first_name: "Tessa",
      last_name: "X",
      email_id: "user@example.test",
      query: "my passport number is …",
      query_message: "<p>…</p>",
      country_id: 12,
    }),
  ) as Record<string, unknown>;

  it("redacts the access key and removes the query text", () => {
    assert.equal(logged.access_key, "[REDACTED]");
    assert.equal("query" in logged, false);
    assert.equal("query_message" in logged, false);
  });

  it("masks names as first + *** + last, one-letter names as X***", () => {
    assert.equal(logged.first_name, "T***a");
    assert.equal(logged.last_name, "X***");
  });

  it("masks the email local part and keeps the domain", () => {
    assert.equal(logged.email_id, "u***@example.test");
  });

  it("keeps non-personal fields", () => {
    assert.equal(logged.country_id, 12);
  });
});

describe("wrong-captcha cap (CHG-012, DEC-028)", () => {
  it("ends the session at the 5th wrong captcha, not before", () => {
    const sid = "synthetic-captcha-session";
    for (let i = 1; i < MAX_WRONG_CAPTCHA_ATTEMPTS; i++) {
      assert.equal(recordWrongCaptcha(sid), i);
      assert.equal(isSessionEndedByCaptcha(sid), false);
    }
    assert.equal(recordWrongCaptcha(sid), MAX_WRONG_CAPTCHA_ATTEMPTS);
    assert.equal(isSessionEndedByCaptcha(sid), true);
    assert.equal(isSessionEndedByCaptcha("another-session"), false);
  });
});

describe("PII check limit (CHG-016, DEC-030)", () => {
  it("allows 30 checks per session per minute, then refuses", () => {
    const key = "synthetic-pii-session";
    for (let i = 0; i < 30; i++) assert.equal(consumePiiCheck(key), true, `check ${i + 1}`);
    assert.equal(consumePiiCheck(key), false);
    assert.equal(consumePiiCheck("other-pii-session"), true);
  });
});

describe("phpIntval (FND appendix §3 examples)", () => {
  it("matches PHP intval()", () => {
    assert.equal(phpIntval(1), 1);
    assert.equal(phpIntval("1"), 1);
    assert.equal(phpIntval("1abc"), 1);
    assert.equal(phpIntval(1.9), 1);
    assert.equal(phpIntval(true), 1);
    assert.equal(phpIntval(["x"]), 1);
    assert.equal(phpIntval("mioot"), 0);
    assert.equal(phpIntval(null), 0);
    assert.equal(phpIntval("  42 "), 42);
  });
});
