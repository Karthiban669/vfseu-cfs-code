// FORM endpoints over HTTP with the fake DB and a local partner stub: formSubmission
// validation order (§1.5), CHG-020 length, CHG-012 captcha cap, PII and script gate (§1.7),
// CHG-013 claim and release, partner call and CHG-011 log masking, and pii-nlp (FORM-04).
// Synthetic data only; the NER model is not loaded, so detection is the regex layer.
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { call, startSession, type ClientSession } from "./helpers/client.js";
import { db } from "./helpers/fakeDb.js";
import { PARTNER_TICKET_ID, SYNTHETIC_ACCESS_KEY, partner, resetState, startHarness, stopHarness } from "./helpers/harness.js";

const EXPIRED = "Your session has expired. Please return to the VFS Global website and submit the form again.";
const CAPTCHA = "AB12C";

before(startHarness);
after(stopHarness);
beforeEach(resetState);

function validForm(over: Record<string, unknown> = {}): Record<string, unknown> {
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

/** New session with a known captcha already stored (as getCaptcha would). */
async function readySession(): Promise<ClientSession> {
  const s = await startSession();
  const row = db.sessions.get(s.sessionId);
  assert.ok(row);
  row.captcha_code = CAPTCHA;
  return s;
}

const submit = (s: ClientSession, over: Record<string, unknown> = {}) => call("formSubmission", s, validForm(over));

describe("formSubmission validation order (§1.5)", () => {
  const cases: Array<[string, Record<string, unknown>, string]> = [
    ["country", { country_id: "" }, "Please select the country where you will apply."],
    ["city", { city_id: "" }, "Please select a city."],
    ["first name", { first_name: "" }, "First name is required."],
    ["last name", { last_name: " " }, "Last name is required."],
    ["email", { email: "" }, "Email address is required."],
    ["reason", { reason_id: "" }, "Please select a reason."],
    ["query", { query_text: "   " }, "Please enter your query."],
    ["captcha", { captcha: "" }, "Please enter the captcha."],
    ["privacy", { privacy_accepted: "0" }, "Please accept the Privacy Notice."],
    ["terms", { terms_accepted: "" }, "Please accept the Terms & Conditions."],
    ["name characters", { first_name: "T3ssa" }, "Names may only contain letters and spaces."],
    ["name length", { last_name: "T" }, "Names must be between 2 and 50 characters."],
    ["email format", { email: "not-an-email" }, "Please enter a valid email address."],
    ["unknown country", { country_id: "99" }, "Invalid country."],
    ["unknown city", { city_id: "99" }, "Invalid city."],
    ["unknown reason", { reason_id: "99" }, "Invalid reason."],
    ["Others without text", { reason_id: "41" }, "Please describe the reason."],
  ];
  for (const [name, over, message] of cases) {
    it(`fails on ${name}`, async () => {
      const s = await readySession();
      const r = await submit(s, over);
      assert.equal(r.sealed, true);
      assert.equal(r.body.status, 0);
      assert.equal(r.body.message, message);
      assert.equal(db.requests.length, 0);
      assert.equal(db.sessions.get(s.sessionId)?.status, 0);
    });
  }

  it("checks the empty fields before anything else (all empty → country first)", async () => {
    const s = await readySession();
    const r = await call("formSubmission", s, {});
    assert.equal(r.body.message, "Please select the country where you will apply.");
  });

  it("rejects an array where text is expected with the generic reply (CHG-021)", async () => {
    const s = await readySession();
    const r = await submit(s, { query_text: ["a"] });
    assert.deepEqual(r.body, { status: 0, message: "Something went wrong. Please try again later." });
    assert.equal(db.errors("exception").length, 1);
  });
});

describe("query length (CHG-020, DEC-029)", () => {
  it("refuses 2001 characters with err_query_length", async () => {
    const s = await readySession();
    const tooLong = await submit(s, { query_text: "a".repeat(2001) });
    assert.deepEqual(tooLong.body, { status: 0, message: "Please enter no more than 2000 characters.", error_code: "err_query_length" });
  });

  it("counts an emoji as one character", async () => {
    const s = await readySession();
    const r = await submit(s, { query_text: "😀".repeat(2000), language_code: "en" });
    assert.notEqual(r.body.error_code, "err_query_length");
  });
});

describe("captcha (CHG-012, DEC-028)", () => {
  it("clears the code after a wrong captcha and says so", async () => {
    const s = await readySession();
    const r = await submit(s, { captcha: "WRONG" });
    assert.deepEqual(r.body, { status: 0, message: "Invalid captcha. Please try again.", error_code: "err_captcha_invalid" });
    assert.equal(db.sessions.get(s.sessionId)?.captcha_code, "");
  });

  it("ends the session at the 5th wrong captcha, then refuses every call", async () => {
    const s = await readySession();
    for (let i = 1; i <= 4; i++) {
      const r = await submit(s, { captcha: "WRONG" });
      assert.equal(r.body.error_code, "err_captcha_invalid", `attempt ${i}`);
    }
    const fifth = await submit(s, { captcha: "WRONG" });
    assert.equal(fifth.sealed, false);
    assert.deepEqual(fifth.body, { status: 0, session_expired: 1, message: EXPIRED });
    const after5 = await call("IamLive", s, {});
    assert.equal(after5.body.session_expired, 1);
  });
});

describe("PII and script gate (§1.7)", () => {
  it("blocks a query that contains an email address, on the queryText field", async () => {
    const s = await readySession();
    const r = await submit(s, { query_text: "Please write to me at someone.else@example.test about it" });
    assert.equal(r.body.status, 0);
    assert.equal(r.body.error_code, "err_pii");
    assert.equal(r.body.field, "queryText");
    assert.equal(db.requests.length, 0);
    assert.equal(db.sessions.get(s.sessionId)?.status, 0);
  });

  it("blocks text in another script when English is selected", async () => {
    const s = await readySession();
    const r = await submit(s, { query_text: "Когда будет готова моя виза?" });
    assert.deepEqual(r.body, {
      status: 0,
      message: "Please enter this field in the selected language only.",
      error_code: "err_pii",
      field: "queryText",
    });
  });
});

describe("names and mission from the DB (CHG-033 Parts A and B)", () => {
  it("ignores client country, city and reason names in the request row and the ticket", async () => {
    const s = await readySession();
    const r = await submit(s, { country_name: "Spoofland", city_name: "Fake City", reason_name: "Refund approved" });
    assert.equal(r.body.status, 1);
    const req = db.requests[0] ?? {};
    assert.equal(req.country_name, "Testland");
    assert.equal(req.city_name, "Test City");
    assert.equal(req.category_name, "Visa status");
    assert.equal(req.subject, "Visa status");
    const ticket = partner.calls[0] ?? {};
    assert.equal(ticket.ticket_subject, "Visa status");
    const message = String(ticket.query_message);
    assert.ok(message.includes("Testland") && message.includes("Test City"));
    assert.ok(!/Spoofland|Fake City|Refund approved/.test(message));
  });

  it("uses the DB reason name as subject when the client sends none (GAP-022)", async () => {
    const s = await readySession();
    await submit(s, { reason_name: "" });
    assert.equal(db.requests[0]?.subject, "Visa status");
  });

  it("keeps the user's text in an Others subject", async () => {
    const s = await readySession();
    const r = await submit(s, { reason_id: "41", reason_other: "Courier question" });
    assert.equal(r.body.status, 1);
    assert.equal(db.requests[0]?.subject, "Other - Courier question");
    assert.equal(partner.calls[0]?.ticket_subject, "Other - Courier question");
  });

  it("accepts the city's own mission and the empty-mission fallback", async () => {
    const a = await readySession();
    assert.equal((await submit(a, { mission_id: "30" })).body.status, 1);
    const b = await readySession();
    assert.equal((await submit(b, { mission_id: "" })).body.status, 1);
    assert.deepEqual(db.requests.map((r) => r.mission_id), ["30", "30"]);
  });

  it("refuses a mission that does not serve the city, before any write or partner call", async () => {
    const s = await readySession();
    const r = await submit(s, { mission_id: "32" });
    assert.deepEqual(r.body, { status: 0, message: "Invalid city." });
    assert.equal(db.requests.length, 0);
    assert.equal(partner.calls.length, 0);
    assert.equal(db.sessions.get(s.sessionId)?.status, 0);
  });
});

describe("successful submission", () => {
  it("stores the request, creates the partner ticket and closes the session", async () => {
    const s = await readySession();
    const r = await submit(s);
    assert.equal(r.sealed, true);
    assert.deepEqual(r.body, { status: 1, message: "Form submitted successfully.", ticket_id: PARTNER_TICKET_ID });

    assert.equal(db.requests.length, 1);
    const req = db.requests[0] ?? {};
    assert.match(String(req.mioot_ticket_id), /^CFS-[A-Z0-9]{5}$/);
    assert.equal(req.subject, "Visa status");
    assert.equal(req.mission_name, "Test Mission");
    assert.equal(req.country_name, "Testland"); // DB name (CHG-033 Part A)
    assert.equal(db.sessions.get(s.sessionId)?.status, 1);

    assert.equal(partner.calls.length, 1);
    assert.equal(partner.paths[0], "/api/partnerConsoleAddTicket");
    assert.equal(partner.calls[0]?.access_key, SYNTHETIC_ACCESS_KEY);
    assert.deepEqual(db.ticketUpdates.map((u) => u.ticket_id), [String(PARTNER_TICKET_ID)]);
  });

  it("logs the partner call with the key redacted and names masked (CHG-011, DEC-027)", async () => {
    const s = await readySession();
    await submit(s);
    assert.equal(db.ticketLog.length, 1);
    const logged = JSON.parse(String(db.ticketLog[0]?.payload)) as Record<string, unknown>;
    assert.equal(logged.access_key, "[REDACTED]");
    assert.equal(logged.first_name, "T***a");
    assert.equal(logged.email_id, "t***@example.test");
    assert.equal("query_message" in logged, false);
    assert.equal(JSON.stringify(db.ticketLog).includes(SYNTHETIC_ACCESS_KEY), false);
  });

  it("returns the CFS ticket id when no partner is configured", async () => {
    db.partnerMap = null;
    const s = await readySession();
    const r = await submit(s);
    assert.equal(r.body.status, 1);
    assert.match(String(r.body.ticket_id), /^CFS-[A-Z0-9]{5}$/);
    assert.equal(partner.calls.length, 0);
  });

  it("refuses a second submit on the same session", async () => {
    const s = await readySession();
    assert.equal((await submit(s)).body.status, 1);
    const again = await submit(s);
    assert.equal(again.body.session_expired, 1);
    assert.equal(db.requests.length, 1);
  });
});

describe("session claim (CHG-013, DEC-028)", () => {
  it("puts the session back to status 0 when the submit fails after the claim", async () => {
    db.failOn = /^INSERT INTO request_master/;
    const s = await readySession();
    const r = await submit(s);
    assert.deepEqual(r.body, { status: 0, message: "Something went wrong. Please try again later." });
    assert.equal(db.sessions.get(s.sessionId)?.status, 0);
    assert.equal(db.errors("exception").length, 1);
    assert.equal(partner.calls.length, 0);
  });

  it("refuses when another request claimed the session first", async () => {
    db.beforeClaim = (row) => {
      row.status = 2;
    };
    const s = await readySession();
    const r = await submit(s);
    assert.deepEqual(r.body, { status: 0, message: "This session has already been submitted." });
    assert.equal(db.requests.length, 0);
  });
});

describe("pii-nlp (FORM-04)", () => {
  it("refuses an unknown field", async () => {
    const s = await startSession();
    const r = await call("pii-nlp", s, { field: "email", text: "x" });
    assert.deepEqual(r.body, { status: 0, message: "Invalid field." });
  });

  it("refuses more than 2000 characters with the field name (DEC-032)", async () => {
    const s = await startSession();
    const r = await call("pii-nlp", s, { field: "othersText", text: "a".repeat(2001) });
    assert.deepEqual(r.body, {
      status: 0,
      message: "Please enter no more than 2000 characters.",
      error_code: "err_query_length",
      field: "othersText",
    });
  });

  it("passes clean text and flags an email address", async () => {
    const s = await startSession();
    const clean = await call("pii-nlp", s, { field: "queryText", text: "When will my visa be ready?", language_code: "en" });
    assert.equal(clean.body.status, 1);
    assert.equal(clean.body.blocked, false);
    assert.equal(clean.body.warned, false);
    assert.equal(clean.body.nlpReady, false); // model not loaded in tests

    const flagged = await call("pii-nlp", s, { field: "queryText", text: "mail me at someone.else@example.test", language_code: "en" });
    assert.equal(flagged.body.status, 1);
    assert.ok(flagged.body.blocked === true || flagged.body.warned === true);
  });
});
