// Lookup endpoints over HTTP with the fake DB: GetCountry (FND-06), GetCity (FND-07),
// getReason (FND-08) with the CHG-007 session check (DEC-018), getLanguageStrings (FND-05).
// Synthetic data only (helpers/fakeDb.ts).
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { call, startSession, type ClientSession } from "./helpers/client.js";
import { LANG_EN, LANG_FR, REASON_OTHERS, REASON_STATUS, db } from "./helpers/fakeDb.js";
import { resetState, startHarness, stopHarness } from "./helpers/harness.js";

const GENERIC = "Something went wrong. Please try again later.";
const SELECT_COUNTRY = { status: 0, message: "Please select a country." };
const SELECT_CITY = { status: 0, message: "Please select a city." };
const ACCESS_DENIED = { status: 0, access_denied: 1, message: "Access denied." };
const NOT_FOUND = "Country and mission combination was not found.";

const TESTLAND_LINK = {
  language_id: 1,
  language_code: "en",
  track_application_url: "https://track.example.test/en",
  terms_conditions_url: "https://terms.example.test/en",
};
const TESTLAND = {
  country_id: 10,
  country_name: "Testland",
  country_code: "tl",
  iso2_code: "TL",
  iso_country_code: "tl",
  mission_id: 30,
  mission_code: "swe",
  map_country_code: "tl",
};

before(startHarness);
after(stopHarness);
beforeEach(resetState);

/** Session on which GetCountry has resolved Testland (country 10, mission 30). */
async function resolvedSession(): Promise<ClientSession> {
  const s = await startSession();
  const r = await call("GetCountry", s, { country_code: "tl", mission_code: "swe", referrer: "" });
  assert.equal(r.body.status, 1);
  return s;
}

describe("GetCountry (FND-06)", () => {
  it("resolves by country and mission code (case-insensitive), with tracking links", async () => {
    const s = await startSession();
    const r = await call("GetCountry", s, { country_code: " TL ", mission_code: "SWE", referrer: "" });
    assert.equal(r.sealed, true);
    assert.deepEqual(r.body, {
      status: 1,
      countries: [{ ...TESTLAND, language_links: [TESTLAND_LINK] }],
      country_code: "tl",
      mission_code: "swe",
      language_code: "en",
    });
  });

  it("resolves by referrer and returns the referrer's language", async () => {
    const s = await startSession();
    const r = await call("GetCountry", s, { referrer: "https://form.example.test/tl/fr/swe" });
    assert.equal(r.body.status, 1);
    assert.deepEqual((r.body.countries as { country_id: number }[]).map((c) => c.country_id), [10]);
    assert.equal(r.body.language_code, "fr");
  });

  it("denies an unknown combination and logs it", async () => {
    const s = await startSession();
    const r = await call("GetCountry", s, { country_code: "zz", mission_code: "swe", referrer: "" });
    assert.deepEqual(r.body, ACCESS_DENIED);
    assert.deepEqual(db.errors("access").map((e) => e.message), [NOT_FOUND]);
  });

  it("falls back to tracking_link_map.status when active_status fails", async () => {
    db.failOn = /tracking_link_map WHERE active_status/;
    const s = await startSession();
    const r = await call("GetCountry", s, { country_code: "tl", mission_code: "swe", referrer: "" });
    const [country] = r.body.countries as { language_links: unknown[] }[];
    assert.deepEqual(country?.language_links, [TESTLAND_LINK]);
    assert.ok(db.log.some((q) => q.includes("FROM tracking_link_map WHERE status = 1")));
  });

  it("returns no links, unlogged, when both tracking-link queries fail", async () => {
    db.failOn = /FROM tracking_link_map/;
    const s = await startSession();
    const r = await call("GetCountry", s, { country_code: "tl", mission_code: "swe", referrer: "" });
    assert.equal(r.body.status, 1);
    const [country] = r.body.countries as { language_links: unknown[] }[];
    assert.deepEqual(country?.language_links, []);
    assert.equal(db.errorLog.length, 0);
  });

  it("answers a DB failure with the generic message and an exception log", async () => {
    db.failOn = /^SELECT \* FROM mission_country_map/;
    const s = await startSession();
    const r = await call("GetCountry", s, { country_code: "tl", mission_code: "swe", referrer: "" });
    assert.deepEqual(r.body, { status: 0, message: GENERIC });
    assert.deepEqual(db.errors("exception").map((e) => e.message), ["GetCountry failed."]);
  });
});

describe("GetCity (FND-07, CHG-007)", () => {
  it("asks for a country, and logs it, when country_id is missing", async () => {
    const s = await resolvedSession();
    const r = await call("GetCity", s, { country_id: " ", mission_id: "30" });
    assert.deepEqual(r.body, SELECT_COUNTRY);
    assert.deepEqual(db.errors("validation").map((e) => e.message), ["country_id missing."]);
  });

  it("refuses IDs GetCountry has not resolved for the session, unlogged", async () => {
    const fresh = await startSession();
    assert.deepEqual((await call("GetCity", fresh, { country_id: "10", mission_id: "30" })).body, SELECT_COUNTRY);
    const s = await resolvedSession();
    assert.deepEqual((await call("GetCity", s, { country_id: "11", mission_id: "31" })).body, SELECT_COUNTRY);
    // A pair mismatch also uses the country message: GetCity has no other.
    assert.deepEqual((await call("GetCity", s, { country_id: "10", mission_id: "32" })).body, SELECT_COUNTRY);
    assert.equal(db.errorLog.length, 0);
  });

  it("does not share one session's resolved maps with another session", async () => {
    await resolvedSession();
    const other = await startSession();
    assert.deepEqual((await call("GetCity", other, { country_id: "10", mission_id: "30" })).body, SELECT_COUNTRY);
  });

  it("lists the mission's cities by name", async () => {
    const s = await resolvedSession();
    const r = await call("GetCity", s, { country_id: "10", mission_id: "30" });
    assert.deepEqual(r.body, {
      status: 1,
      cities: [
        { city_id: 21, city_name: "Alpha Town", country_id: 10, mission_id: 30 },
        { city_id: 20, city_name: "Test City", country_id: 10, mission_id: 30 },
      ],
    });
  });

  it("lists every city of the country when mission_id is empty", async () => {
    const s = await resolvedSession();
    const r = await call("GetCity", s, { country_id: "10" });
    assert.deepEqual((r.body.cities as { city_id: number }[]).map((c) => c.city_id), [21, 22, 20]);
  });

  it("answers a DB failure with the generic message and an exception log", async () => {
    const s = await resolvedSession();
    db.failOn = /FROM city_map/;
    const r = await call("GetCity", s, { country_id: "10", mission_id: "30" });
    assert.deepEqual(r.body, { status: 0, message: GENERIC });
    assert.deepEqual(db.errors("exception").map((e) => e.message), ["GetCity failed."]);
  });
});

describe("getReason (FND-08, CHG-007)", () => {
  it("asks for a country, then a city, when the IDs are missing, and logs each", async () => {
    const s = await resolvedSession();
    assert.deepEqual((await call("getReason", s, { mission_id: "30" })).body, SELECT_COUNTRY);
    assert.deepEqual((await call("getReason", s, { country_id: "10", mission_id: "" })).body, SELECT_CITY);
    assert.deepEqual(db.errors("validation").map((e) => e.message), ["country_id missing.", "mission_id missing."]);
  });

  it("uses the country message for a country mismatch and the city message for a pair mismatch", async () => {
    const fresh = await startSession();
    assert.deepEqual((await call("getReason", fresh, { country_id: "10", mission_id: "30" })).body, SELECT_COUNTRY);
    const s = await resolvedSession();
    assert.deepEqual((await call("getReason", s, { country_id: "11", mission_id: "31" })).body, SELECT_COUNTRY);
    assert.deepEqual((await call("getReason", s, { country_id: "10", mission_id: "32" })).body, SELECT_CITY);
    assert.equal(db.errorLog.length, 0);
  });

  it("lists the reasons, Others last", async () => {
    const s = await resolvedSession();
    const r = await call("getReason", s, { country_id: "10", mission_id: "30" });
    const pick = ({ reason_id, reason_name, reason_code, is_others }: typeof REASON_STATUS) => ({
      reason_id,
      reason_name,
      reason_code,
      is_others,
    });
    assert.deepEqual(r.body, { status: 1, reasons: [pick(REASON_STATUS), pick(REASON_OTHERS)] });
  });

  it("answers a DB failure with the generic message and an exception log", async () => {
    const s = await resolvedSession();
    db.failOn = /FROM reason_list_map/;
    const r = await call("getReason", s, { country_id: "10", mission_id: "30" });
    assert.deepEqual(r.body, { status: 0, message: GENERIC });
    assert.deepEqual(db.errors("exception").map((e) => e.message), ["getReason failed."]);
  });
});

describe("getLanguageStrings (FND-05)", () => {
  const EN_STRING = { string_id: 1, string_code: "lbl_name", language_id: 1, string_type: "label", language_string: "Name", language_code: "en" };
  const FR_STRING = { string_id: 2, string_code: "lbl_name", language_id: 3, string_type: "label", language_string: "Nom", language_code: "fr" };
  const FR_SCRIPT = { language_id: 3, language_code: "fr", script_key: "latin", allowed_regex: "^[A-Za-z ]+$" };

  it("lists the partner's languages, English by default, unlocked", async () => {
    const s = await startSession();
    const r = await call("getLanguageStrings", s, { country_code: "tl", mission_code: "swe", referrer: "" });
    assert.deepEqual(r.body, {
      status: 1,
      default_language_code: "en",
      language_locked: 0,
      country_required: 0,
      language_list: [LANG_EN, LANG_FR],
      language_strings: [EN_STRING, FR_STRING],
      language_scripts: [FR_SCRIPT],
    });
  });

  it("locks the list to the referrer's language and still loads English strings", async () => {
    const s = await startSession();
    const r = await call("getLanguageStrings", s, { referrer: "https://form.example.test/tl/fr/swe" });
    assert.equal(r.body.default_language_code, "fr");
    assert.equal(r.body.language_locked, 1);
    assert.deepEqual(r.body.language_list, [LANG_FR]);
    assert.deepEqual(r.body.language_strings, [EN_STRING, FR_STRING]);
  });

  it("requires a country, English only, when a domain-only referrer matches several maps", async () => {
    const s = await startSession();
    const r = await call("getLanguageStrings", s, { referrer: "https://www.vfsglobal.com" });
    assert.equal(r.body.country_required, 1);
    assert.equal(r.body.default_language_code, "en");
    assert.deepEqual(r.body.language_list, [LANG_EN]);
  });

  it("uses the single map a domain-only referrer matches by host", async () => {
    const s = await startSession();
    const r = await call("getLanguageStrings", s, { referrer: "https://www.form.example.test/" });
    assert.equal(r.body.country_required, 0);
    assert.deepEqual(r.body.language_list, [LANG_EN, LANG_FR]);
  });

  it("refuses, and logs it, when no language is configured", async () => {
    db.lookups.partnerLanguages.set("5:6", []);
    const s = await startSession();
    const r = await call("getLanguageStrings", s, { country_code: "tl", mission_code: "swe", referrer: "" });
    assert.deepEqual(r.body, { status: 0, no_language_configured: 1, error_code: "err_no_language_configured", message: "Invalid Request" });
    assert.deepEqual(db.errors("config").map((e) => e.message), ["No language configured for the mission map."]);
  });

  it("returns no scripts, unlogged, when the script query fails", async () => {
    db.failOn = /FROM pii_language_script/;
    const s = await startSession();
    const r = await call("getLanguageStrings", s, { country_code: "tl", mission_code: "swe", referrer: "" });
    assert.equal(r.body.status, 1);
    assert.deepEqual(r.body.language_scripts, []);
    assert.equal(db.errorLog.length, 0);
  });

  it("answers a DB failure with the generic message and an exception log", async () => {
    db.failOn = /FROM language_strings/;
    const s = await startSession();
    const r = await call("getLanguageStrings", s, { country_code: "tl", mission_code: "swe", referrer: "" });
    assert.deepEqual(r.body, { status: 0, message: GENERIC });
    assert.deepEqual(db.errors("exception").map((e) => e.message), ["getLanguageStrings failed."]);
  });
});
