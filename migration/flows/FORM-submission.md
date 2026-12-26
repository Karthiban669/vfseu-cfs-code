# FORM — Contact form submission and PII checks

Discovery status: **STATICALLY_DOCUMENTED with gaps** (2026-12-23). Static source reading only: nothing executed, no DB access, no network, no runtime observation. Traced by the `legacy-discovery` agent; key claims spot-checked against source by the main session (others-reason rule formSubmission:158-160; live detector is `scanPiiNlp` at formSubmission:162,168 and pii-nlp:24; access_key added to the logged payload commonFns.php:810-811; pii-guard limiter 60/min app.js:14-19 and `app.listen(PORT)` without host :96,101; client constant `De=!1`; session closed at formSubmission:374 after the ticket call).

Shared plumbing is in [FND-foundation.md](FND-foundation.md): FND-01 (CORS, host allow-list), FND-02 (decryptEnvelope, sealed replies), FND-04 (captcha issue), FND-09 (client session-expired/denied routing), §5 DBQuery variants (GAP-007).

## 1. Scope

| Item | Value |
|---|---|
| Feature IDs | FORM-01 form fields + validation; FORM-02 submission + persistence (request_master, form_sessions); FORM-03 partner console ticket; FORM-04 server PII check (`scanPiiNlp`, pii-nlp endpoint); FORM-05 pii-guard Node service; FORM-06 client PII highlighting; FORM-07 success page |
| Inventory items | PG-01 (form), PG-03 (/success), EP-08 formSubmission, EP-09 pii-nlp, SV-01..SV-03 pii-guard routes |
| Main app / dependencies | legacy/CFS; db_functions.php `DBQuery::query` only |
| Role | customer (anonymous, within an FND session) |
| Source revision | Unversioned snapshot 2026-12-23 (project.md hashes); bundle `assets/index-Cvg7Zbx3.js` L27/L29 + minified identifier |
| Files read | api/formSubmission/index.php, api/pii-nlp/index.php, api/piiNlpClient.php, api/piiDetector.php, api/spokenNumberDetector.php, api/spokenDigits.json (structure), api/commonFns.php (:3-175, :806-923), pii-guard/server/*.js + package.json + lexicon/ (structure), bundle (targeted) |
| Not read | conParams.php; node_modules; pii-guard package-lock.json; lexicon entries (public place names and words — structure only) |
| Backups (not live) | formSubmission/index.php-30-11-2026, -08-12-2026; commonFns.php-30-11-2026 |

## 2. Trigger and UI baseline

- Form on routes `/` and `/login` after FND bootstrap (country → city → reason cascade in FND-06..08).
- Layout keys: `form_title`, `call_centre_note`, `call_centre_tracking_link`, field labels, `select_placeholder`, `privacy_warning` (above the query box), `query_placeholder`, captcha keys, `privacy_read_prefix` / `privacy_notice_link` / `privacy_read_suffix` / `privacy_checkbox`, `terms_read_prefix` / `terms_link` / `terms_checkbox`, `submit` / `submitting`.
- Privacy link from `CL("privacy-policy")`; terms link from `R4(country)` (country's language_links, FND-06).
- Query textarea (`O4`): 3 rows, no maxLength, live PII highlights and field warning text.
- Submit button disabled until privacy and terms are checked, captcha is non-empty and no request is in flight.
- Success page `/success` (L29 `M4`): success icon, `success_title`, `success_message`, then `success_reference_prefix <strong>id</strong>. success_contact_soon`; without an id only `success_contact_soon`. Opening /success directly shows no reference.
- Visual baseline: not yet recorded (GAP-002).

## 3. Execution chain

```
Form (L29) --onBlur query / on submit--> POST pii-nlp/ {field, text, language_code, language_id}
   -> decryptEnvelope -> scanPiiNlp -> script gate (pii_language_script)
                                    -> POST pii-guard /api/validate-pii (loopback :3001)
                                    -> PHP post-filter + spoken numbers + format hits
   <- sealed {status, field, blocked, warned, message, warning, types, labels, highlights, nlpReady}

Form --submit--> POST formSubmission/ (sealed envelope)
   -> conn.php prefix (FND-01) -> decryptEnvelope (FND-02)
   -> XSSFilter inputs -> resolveLanguageId -> generateMiootTicketId
   -> required/format validation -> captcha compare -> DB lookups (country, city, mission, reason)
   -> others rule -> scanPiiNlp(query) [-> scanPiiNlp(reason_other)]
   -> double-submit check -> mission_country_map partner lookup
   -> INSERT request_master -> [partner ticket POST -> INSERT ticket_api_log -> UPDATE request_master]
   -> UPDATE form_sessions status=1 -> sealed {status:1, message, ticket_id}
   <- client navigates to /success
```

## 4. Behavior

### FORM-01 Fields and validation

| Field (payload key) | UI | Client rule → message key (L27/L29) | Server rule → message (formSubmission/index.php) |
|---|---|---|---|
| country (`country_id`, `country_name`, `country_code`) | react-select | required → `err_country` | empty → "Please select the country where you will apply." (:48); `country_list` country_id + country_status=1 → else "Invalid country." (:92-102). Client country_name (XSSFilter'd) preferred over DB (:15, :285); country_code ignored |
| city (`city_id`, `city_name`, `mission_id`) | select | required → `err_city` | empty → "Please select a city." (:49); city_map⋈city_list by city_id + country_id → "Invalid city." (:106-117), no status/mission filter; mission_id from client else city_map (:119) |
| first_name / last_name | text, maxLength 50 | onChange: script filter `FE`, strip non `\p{L}\s`, collapse spaces; must match `^[\p{L}]+(?:\s+[\p{L}]+)*$` → `err_name_chars`; length in code points min 1 (Han/Hiragana/Katakana/Hangul) else 2, max 50 → `err_name_length`; empty → `err_first_name` / `err_last_name` | XSSFilter; empty → "First name is required." / "Last name is required." (:19-20, :50-51); letters regex → "Names may only contain letters and spaces." (:64-66); length 1/2..50 → "Names must be between 2 and 50 characters." (:68-82) |
| email | type=email, maxLength 100 | strips chars outside `A-Za-z0-9@._%+-`; >100 → `err_email_length`; regex `^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$` → `err_email_invalid`; empty → `err_email` | not XSS-filtered; empty → "Email address is required." (:52); >100 → "Email address must be at most 100 characters." (:84-86); same regex → "Please enter a valid email address." (:88-90) |
| reason (`reason_id`, `reason_name`) | select | required → `err_reason` | empty → "Please select a reason." (:53); reason_list⋈reason_list_map (both status=1, country, mission) → "Invalid reason." (:130-149). "Others" = is_others=1, or reason_code/reason_name "other"/"others" (:152-156) |
| reason_other | **not rendered** (`De=!1` constant) | always "" | others + empty → "Please describe the reason." (:158-160) — so "Others" reasons always fail (GAP-015). PII-scanned when others (:167-172, field `othersText`) |
| query_text | textarea | VAPT-like text kept raw, else script-filtered; onBlur → pii-nlp; submit: empty → `err_query`, then pii-nlp again (blocking); blocked → `err_pii` / `err_pii_language`; failure → `err_field_validate` | empty after XSSFilter → "Please enter your query." (:54); PII scan on the **raw** text (:162-165) → error_code `err_pii`, field `queryText`; no length limit (GAP-019) |
| captcha | text, maxLength 6, `[^a-zA-Z0-9]` stripped | empty → `err_captcha` | empty → "Please enter the captcha." `err_captcha` (:55); case-insensitive compare with `form_sessions.captcha_code` → "Invalid captcha. Please try again." `err_captcha_invalid` (:57-60) |
| privacy_accepted | checkbox | `err_privacy` | `!= 1` → "Please accept the Privacy Notice." (:61) |
| terms_accepted | checkbox | `err_terms` | `!= 1` → "Please accept the Terms & Conditions." (:62) |
| language_id, language_code | from selected language | — | `resolveLanguageId`: id, else code, else null (commonFns.php:143-175); language_code drives the script gate |
| referrer | in-memory referrer | — | XSSFilter → `referred_url`; '' → null (:209, :296) |

- `XSSFilter` removes `< > &lt; &gt; &#x3C; &#x3E; ' &apos; &#x27; ( )` (commonFns.php:3-8).
- `pii_client_rules` (client override of name/email/vapt rules, `Q3`) is never served by getLanguageStrings, so built-in defaults apply (GAP-020).
- Client script filter `FE`/`TL` uses hard-coded per-script ranges; if 30% or more of letters are outside the script the value is cleared; English also strips French words (`NL`). The DB `allowed_regex` is not used by the client.

### FORM-02 Submission and persistence

1. `decryptEnvelope` (FND-02) requires form_sessions status=0, so a submitted session gets plaintext session_expired.
2. No `cfs_guard_is_from`; country/mission are not checked against the session's referrer maps.
3. Before validation, on every request: `resolveLanguageId`; `generateMiootTicketId` = `CFS-` + 5 chars A-Z0-9 (random_int), unique against request_master, up to 25 tries, then a hex fallback (commonFns.php:120-141).
4. `$fail(type, msg, code, field)` → writeErrorLog(session, 'formSubmission', type, msg) → sealed `{status:0, message[, error_code][, field]}` (:36-46).
5. Order: field rules (:48-90) → DB lookups (:92-149) → others rule (:158) → PII query (:162) → PII others (:167).
6. Captcha is compared against the code loaded at decrypt time; it is never cleared or rotated server-side; no attempt limit. The client refreshes after `err_captcha_invalid`.
7. Double-submit check (:174-190): form_sessions status=1 for the same id/token/mac → "This session has already been submitted." (type `session`). Normally unreachable (decryptEnvelope requires status 0); only a concurrent request that finished first trips it.
8. Partner lookup (:192-208): `mission_country_map WHERE country_id, mission_id, status=1 LIMIT 1` → partner_id, skill_id, ticket_url, access_key; no partner_id>0 filter; missing row → 0 / 0 / '' / ''.
9. INSERT request_master (:211-298):

| Column | Value source |
|---|---|
| mioot_ticket_id | `CFS-XXXXX` |
| partner_id, skill_id | partner map (int, 0 if missing) |
| access_token | session_token |
| captcha_code | submitted captcha |
| ip_address | `getRealIpAddr()` (CLIENT_IP → XFF → REMOTE_ADDR) |
| language_id, request_language_id, preferred_language | resolved language id (all three) |
| mission_id | client / city_map |
| mission_name | mission_list.mission_name or '' |
| country_id, country_name | id; client name or DB |
| city_id, city_name | id; client name or DB |
| first_name, last_name | filtered |
| mobile_number | '' |
| email_id | email |
| category_id | reason_id |
| category_name | client reason_name or DB |
| subject | others ? "Other - " + reason_other : client reason_name (may be '' — GAP-022) |
| query | XSS-filtered query |
| referred_url | referrer or null |
| added_on, submited_on | NOW() |
| request_status | 1 |

10. requestId (:300) = `$db->lastInsertId()` (local DBQuery) or `$GLOBALS['__con']->lastInsertId()` (global). Under the global variant a failed INSERT is swallowed, and the flow still creates the ticket and returns success (GAP-007). The global variant also trims and entity-encodes stored values; null referred_url becomes ''.
11. `UPDATE form_sessions SET status=1, submitted_on=NOW() WHERE session_id, session_token, mac_id` (:372-383) — after the ticket call; result unchecked.
12. Success, sealed: `{status:1, message:"Form submitted successfully.", ticket_id: partnerTicketId || "CFS-XXXXX"}` (:385-389). Client navigates to /success with `{ticket_id}`.
13. `catch (Exception)` → error_log, writeErrorLog 'exception' "Form submission failed." → `{status:0, message:"Something went wrong. Please try again later."}` (:390-394). `Error`/TypeError (e.g. an array in a string field) is not caught → HTTP 500.

Client handling (L29 `po`): PII field errors (field queryText/othersText or error_code err_pii/err_pii_language) show the error_code key, not the server's "(detected: …)" text. Other errors show error_code, else message, else `err_submit`. Captcha errors clear the input and load a new captcha. Network failure → "Network error during form submission.". session_expired / access_denied → FND-09.

### FORM-03 Partner console ticket

- Only when access_key is non-empty (:319-370); otherwise no call, no log, no error.
- `createPartnerConsoleTicket(ticket_url, access_key, info)` (commonFns.php:806-902).
- Info: first_name, last_name, email_id, response_attachments '', response_attachmentsURL '', attachment false, ticket_subject, query_message, sme 1, ticket_status 1, team_id 1, ticket_level 1, location_id 1, isUpload 0, and access_key (value from the DB column, withheld).
- Ticket message: `cfs_query_message_table` builds an inline-styled HTML table — Mission Name, Country Name, City Name, Category Name ("Other" or the reason), "Category" = reason_other when others, and a Query row; values htmlspecialchars + nl2br (commonFns.php:10-42; formSubmission:302-317).
- URL = `mission_country_map.ticket_url` (per map, value withheld) + `/partnerConsoleAddTicket` unless already present.
- POST `application/x-www-form-urlencoded`, body `ticketinfo=<JSON>`; auth is the access_key inside the JSON; no header auth.
- curl: SSL peer/host verification off, FOLLOWLOCATION on, 60 s timeout, no connect timeout, no retry, HTTP status not checked.
- Success = `ticket_id > 0` from JSON, from a JSON-in-quotes string, or regex `"ticket_id":(\d+)`.
- Failure messages: "Missing ticket_url or access_key.", "cURL is not available.", the curl error, "Ticket API did not return ticket_id.".
- Always `logTicketApiCall` → INSERT ticket_api_log (session_id, session_token, request_id, payload, response); errors swallowed. The payload holds the access key and the customer's names, email and query.
- OK → `UPDATE request_master SET ticket_id, ticket_created_on=NOW() WHERE request_id` (when ticket > 0 and request id set). Not OK → writeErrorLog type 'ticket'; **the customer still gets success** with the CFS id.
- Partner API contract beyond `ticket_id` is unknown (GAP-003).

### FORM-04 Server PII check

pii-nlp endpoint (api/pii-nlp/index.php):
- decryptEnvelope; `field` must be `othersText` or `queryText`, else writeErrorLog validation + `{status:0, message:"Invalid field."}` (:12-17).
- text string else ''; language_code lowercased, default 'en'; language_id ignored.
- Response, sealed: `{status:1, field, blocked, warned, message, warning, types, labels, highlights, nlpReady}` (:26-37). Exception → generic message (:38-42). No length limit, no rate limit of its own.

`scanPiiNlp` (piiNlpClient.php:354-383):
1. Blank → not blocked.
2. Script gate: `en`/`eng` → `^[A-Za-z0-9\t\n\r\p{P}\p{S}\p{Zs}]+$` (accented letters fail). Other languages → `pii_language_script.allowed_regex` (status=1, by language_code, cached per request; piiDetector.php:489-515) with `\p{Latin}` injected after a leading `^[` (:463-476); no row → Latin default (:478-487). Mismatch or invalid DB regex → blocked, types `language_script`, "Please enter this field in the selected language only.".
3. `cfs_nlp_validate` (:218-352): POST `{"text"}` to `getenv('PII_NLP_URL')`, default loopback port 3001 `/api/validate-pii` (:32-39). curl connect timeout 3 s, total 20 s. curl false, HTTP ≥ 500 or non-JSON → blocked, types `config`, "Unable to validate this field. Please try again later." (fail-closed; also covers 413 > 32 kb and 429). Without curl, `file_get_contents` fallback with `ignore_errors`: httpCode stays 0, so a 5xx body `{severity:"none", matches:[]}` reads as clean (fail-open) (GAP-017).
4. Post-filter of matches: drop `Keyword:` (not `Keyword+Value:`) types; drop label-only highlights (built-in en/fr/es/ru label list) unless a URL (:83-202); re-resolve highlights in the source, reject masked values containing `*` (:41-81).
5. PHP adds: spoken numbers (spokenNumberDetector.php) — 4–19 decoded digits, blocked if a PII-context word is within 90 chars before / 48 after (:75-78); not blocked if a benign money/time/quantity word is nearer and fewer than 8 digits (:80-127); else blocked at 8+ digits; gaps of ≤ 24 bytes of separators/connector words allowed. Format hits: dates with month names, street addresses (:5-30).
6. `blocked = highlights non-empty`; `warned = false` always. Message "Please remove personal information, URLs, or unsafe content from this field (detected: <types>)." (:333-351). PHP blocks on any surviving match, including pii-guard "medium" ones.
7. At submit, blocked → `$fail('pii', …, 'err_pii', field)`; the error_log message holds type labels only.

`spokenDigits.json` (api copy, pii-guard copy as fallback): `{words:{token→digits}, double, triple, connectors}`, about 20 languages/scripts; no personal data. Short tokens create false-positive risk (GAP-023).

Dead-code candidate: the full local detector `scanPii()` (piiDetector.php:881-1204) and its tables `pii_config`, `pii_keywords`, country_list nationality lookup are not called on the live path; piiDetector.php is included only for `cfs_normalize_language_code`, `cfs_load_pii_script`, `cfs_allowed_script_regex`. Examined scope: CFS api and bundle only; external callers unknown — not proven unused.

### FORM-05 pii-guard service (pii-guard/server)

- package.json: ESM, `node app.js`; dependencies `@huggingface/transformers ^3.0.0`, `cors ^2.8.5`, `express ^4.19.2`, `express-rate-limit ^7.4.0`.
- Port `PII_NLP_PORT` || `PORT` || 3001; `app.listen(PORT)` with no host → all interfaces (app.js:7, 96-103).
- `cors()` allowing every origin, JSON limit 32 kb, x-powered-by off (:10-12).
- Startup preloads the NER model; on failure logs and runs regex-only (`nlpReady=false`) (:91-105).
- `GET /api/health` → `{status:"ok", nlpReady, mode:"hybrid"|"regex-only", error}` (:31-38).
- `POST /api/validate-pii`, rate limited 60/min per IP in memory (:14-19, :40-53) → `{severity, matches:[{type, value(masked), highlight(raw), severity, source}], nlpReady}`; error → 500 `{severity:"none", matches:[], message:"PII validation failed."}`. Because PHP is the only caller from one loopback address, the limit is shared by all users.
- `POST /api/contact` (:55-89): no auth, no rate limit; requires name, email, message (else 400); scans message only; high severity → console.warn with IP and types, 422; else 200 `{message:"Submitted successfully.", flaggedForReview}`; stores and sends nothing. No caller found in CFS (examined: api PHP and bundle).
- Detection pipeline `detectPiiHybrid` (hybridPiiDetector.js:242-281):
  - Spacing collapse (spacedPiiNormalizer.js); spaced digit runs ≥ 6 → "Digit sequence".
  - Regex tier (piiDetector.js:131-164): Email, File Name, Payment App Number, UPI ID, PAN, Credit Card (+ Luhn), Aadhaar, Visa Application Reference, Residence Permit, Biometric, Immigration File, Travel Document, Application/Appointment ID, Reference/URN, Passport, IBAN, phone numbers, dates (numeric, CJK, month names ~12 languages), Address, Solid Digit Block 9–19. "medium": unlabeled digit block (benign context within 40 chars suppresses) and dates without a birth cue. Unsafe content: URLs, HTML/script, SQL (:18-23). Keyword+Value within 60 chars (:239-284, :514-539).
  - Cue tier (cuePiiDetector.js): names after intro/inviter/sponsor/title/sign-off/correction cues; "Purpose of Application" after a purpose cue + ":" (:401-439); nationality = country alias within 48 chars of an origin cue; standalone 2+ name-like tokens when not sentence-like (:455-487); repeats of detected names.
  - Places (placePiiDetector.js, shared with the browser): street patterns, area suffixes, countries, city lists.
  - NLP (nlpEntityDetector.js): model `PII_NER_MODEL`, default `Xenova/bert-base-multilingual-cased-ner-hrl`, `pipeline("token-classification")`, `env.allowLocalModels=false` (downloaded from the Hugging Face Hub, GAP-024); score ≥ `PII_NLP_MIN_SCORE` 0.5; title-cased second pass keeps LOC ≥ 0.8; PER → "Applicant Name" only with a name cue within 80 chars or standalone; LOC/GPE → "Location"/"Nationality" (hybridPiiDetector.js:162-214).
  - Lexicon files (structure only): piiPhrases.js, piiLabels.js, countryAliases.js, cityNames.js, cityNamesExtended.json, commonNameExclusions.js, nameOriginCues.js, relationCues.js, signoffCues.js, sentenceHints.js, spokenDigits.js.

### FORM-06 Client PII highlighting

- Per keystroke, bundled detectors (email, URL, spoken digits, cue, regex, place) highlight the query (L29 `uc`); exact correspondence to pii-guard sources unverified (GAP-021). Local highlights alone mark the field blocked.
- onBlur (no debounce, only with a session) and once on submit (awaited) → pii-nlp.
- Client blocked rule (L29 `_e`): `types` includes `language_script` → `err_pii_language`; non-empty highlights → `err_pii`. The server `blocked` flag is ignored, so a `config` block (no highlights) does not block on the client; the submit check then rejects. `warned` → field-warning text (never sent by the server).

### FORM-07 Success page

See §2 and FORM-02 step 12. `request_id` and `mioot_ticket_id` are read from navigation state but never sent, so the reference shown is the partner ticket id or the CFS id.

## 5. DB contracts

No stored procedures. All statements are prepared with named parameters via `DBQuery::query()` only. Schemas uninspected (GAP-005, GAP-018).

| R/W | Table / statement | WHERE / columns | Source |
|---|---|---|---|
| R | form_sessions (decrypt + loadSession) | see FND §5 | commonFns.php:742-804 |
| R | language_master | language_id=? / language_code=? LIMIT 1 | commonFns.php:149-170 |
| R | request_master | `SELECT 1 WHERE mioot_ticket_id=?` (≤ 25×) | commonFns.php:131-134 |
| R | country_list | country_id, country_status=1 | formSubmission:92-98 |
| R | city_map ⋈ city_list | city_id, country_id | :106-113 |
| R | mission_list | mission_id → mission_name | :121-128 |
| R | reason_list ⋈ reason_list_map | reason_id, both status=1, country_id, mission_id → is_others, reason_code, reason_name | :130-145 |
| R | pii_language_script | status=1, language_code → language_id, language_code, script_key, allowed_regex | piiDetector.php:499-506 |
| R | form_sessions | `SELECT id` by session_id, token, mac, status=1 | :174-186 |
| R | mission_country_map | country_id, mission_id, status=1 → partner_id, skill_id, ticket_url, access_key | :192-203 |
| W | request_master INSERT | 27 columns (FORM-02) | :211-298 |
| W | ticket_api_log INSERT | session_id, session_token, request_id, payload, response, created_on | commonFns.php:907-919 |
| W | request_master UPDATE | ticket_id, ticket_created_on WHERE request_id | :350-359 |
| W | form_sessions UPDATE | status=1, submitted_on WHERE session_id, token, mac (no status filter) | :372-383 |
| W | error_log INSERT | writeErrorLog types validation / pii / session / ticket / exception | commonFns.php:317-336 |

pii-nlp reads only pii_language_script (plus error_log on errors).

> **Decision DEC-005 (2026-12-23):** the local fallback DBQuery in conn.php is live (global db_functions.php absent on servers, per user). Reproduce raw parameter binding and thrown PDO errors reaching the endpoint catch blocks; global-class consequences below are historical only.

## 6. Session state and idempotency

- form_sessions.status 0 (getSession) → 1 + submitted_on, only on success, after the INSERT and the ticket call.
- Validation, PII and captcha failures leave status 0; retries allowed within the fixed 30 minutes.
- After success any call on the session (IamLive, captcha, resubmit) → session_expired.
- Duplicate protection: client disables the button while submitting; server only the status=1 re-check, which races with a ticket call of up to 60 s. No evidence of a unique key on request_master per session (GAP-018).

## 7. Jobs and integrations

- Outbound: pii-guard over loopback (env-overridable URL); partner console `partnerConsoleAddTicket` at a per-map DB URL (withheld), TLS verification off; Hugging Face Hub model download at pii-guard startup.
- No email in this flow (`queryMail` unused).
- No scheduler, ticket retry or reconciliation job: failed tickets keep ticket_id NULL, recorded only in error_log / ticket_api_log.
- How pii-guard is started, supervised and firewalled is unknown (GAP-025).

## 8. Gaps and changes

- Gaps: GAP-003 (partner contract), GAP-005, GAP-007, GAP-015..GAP-025 (migration/gaps.md). GAP-012 resolved by this trace.
- Proposed changes (none approved): CHG-010..CHG-021 (migration/changes.md). The legacy behaviour above is the baseline until a change is approved.

## 9. Acceptance scenarios (draft, synthetic data only — e.g. name "Testa Exempel", email `user@example.test`)

| ID | Input | Expected (legacy baseline) |
|---|---|---|
| FORM-A1 | Valid session, all fields valid, non-others reason, captcha correct, map with access_key, stub partner returns `{"ticket_id":123}` | request_master row (status 1, CFS id); ticket_api_log row; ticket_id 123 stored; form_sessions status 1; `{status:1, message:"Form submitted successfully.", ticket_id:123}`; /success shows 123 |
| FORM-A2 | As A1, stub partner returns no ticket_id / times out | Success with `ticket_id:"CFS-XXXXX"`; error_log 'ticket' with "Ticket API did not return ticket_id." or the curl error |
| FORM-A3 | Map without access_key | Success with the CFS id; no ticket_api_log row |
| FORM-A4 | Each required field empty in turn | Exact messages in FORM-01; captcha with error_code `err_captcha` |
| FORM-A5 | Captcha "AbC234" when stored "abc234"; a wrong captcha | Accepted; `err_captcha_invalid` → client clears and refreshes |
| FORM-A6 | Query "call me on 0700000000" (synthetic) | pii-nlp blocked with highlights; submit → `err_pii`, field queryText |
| FORM-A7 | Query "my number is seven zero zero one two three four five" | Spoken-number block |
| FORM-A8 | pii-guard stopped, curl present | Submit → "Unable to validate this field. Please try again later."; onBlur shows no client block unless local highlights exist |
| FORM-A9 | language en, query "café opening hours" | `err_pii_language` |
| FORM-A10 | Reason with is_others=1 | "Please describe the reason." (GAP-015) |
| FORM-A11 | Resubmit the same session after success | Plaintext session_expired → /session-expired |
| FORM-A12 | Two concurrent submits on one session | Documents the race (CHG-013) |
| FORM-A13 | Name "A" (Latin); 1-character CJK name; 51 letters; "Ann-Marie" | Length error; accepted; length error; client strips the hyphen |
| FORM-A14 | pii-nlp with field "email" | `{status:0, message:"Invalid field."}` |
| FORM-A15 | 61 validate calls within one minute | 61st → "Unable to validate…" (CHG-016) |
| FORM-A16 | Visual parity of form, highlights, warnings, success page | Matches baseline captures (GAP-002) |

## 10. Implementation plan (not authorized; for planning only)

> Superseded 2026-12-24: the items below were settled later and are kept as the discovery-time record. Stack: DEC-001/016/017; pii-guard merged in-process (DEC-002, DEC-024, DEC-025); "Others" reason kept as legacy (DEC-004, CHG-010 rejected); partner contract copied from legacy (DEC-007); fail-closed (DEC-006); model load failure regex-only (DEC-031). The current plan is §11 and its implementation record.

- Target stack still UNDECIDED (project.md); target files not yet named. pii-guard is already Node and may be reused as-is if the stack allows — a decision, not yet recorded.
- Ready once the stack is chosen: FORM-01 server rules and messages, FORM-02 chain (with legacy DB-error semantics once GAP-007 is resolved), FORM-04 script gate + post-filter + spoken numbers, FORM-07.
- Blocked or partly blocked: "Others" reason behaviour (GAP-015 / CHG-010); partner ticket contract (GAP-003); pii-guard deployment and configuration (GAP-016, GAP-024, GAP-025); fail-open vs fail-closed (GAP-017); visual parity (GAP-002).
- Depends on FND-01, FND-02, FND-04, FND-06..09.

## 11. Batch plan — FORM backend (2026-12-24)

Exact behaviour: [FORM-implementation-appendix.md](FORM-implementation-appendix.md) (header lists how each GAP-FORM item is settled).

- **Included:** FORM-01 server rules, FORM-02 (formSubmission chain, request_master, form_sessions with CHG-012 amended and CHG-013), FORM-03 (partner ticket; CHG-034 since 2026-12-26: certificate verified unless PARTNER_TLS_VERIFY=false, redirects only to https on the same host, superseding the CHG-017 rejection; CHG-011 masking per DEC-027; CHG-026), FORM-04 (pii-nlp endpoint, `scanPiiNlp`: script gate, in-process detection, post-filter, spoken numbers, format hits; CHG-016, CHG-020), FORM-05 (in-process pii-guard via copied detectors, DEC-024; local model DEC-025; regex-only on load failure DEC-031; no /api/contact or /api/health per CHG-015).
- **Excluded:** FORM-06 client highlighting and all FORM UI (DEC-019, GAP-002); FORM-07 success page (UI).
- **Reuse:** FND plumbing (CORS, host allow-list, readJsonBody, decryptEnvelope, sealed replies, writeErrorLog, phpCompat, client IP).
- **No DDL.** form_sessions.status gains the value 2 in use (DEC-028); to confirm against the column type at UAT (GAP-005).
- **Target:** backend `src/controllers/formSubmission.ts`, `src/controllers/piiNlp.ts`; services for submission, ticket, PII scan (`src/services/pii/`), spoken numbers, script gate; routes registered after the FND ones.

### Implementation record (2026-12-24)

- **Written (backend, uncommitted):** `src/controllers/formSubmission.ts`, `src/controllers/piiNlp.ts`, routes registered in `src/routes/index.ts`; services `partnerTicket.ts`, `formHelpers.ts`, `captchaAttempts.ts`, `session.ts` (captcha cap gives the session-expired reply), `phpCompat.ts` additions; `src/services/pii/` (`piiEngine.ts`, `scanPii.ts`, `pcre.ts`, `spokenNumbers.ts`, `piiRateLimit.ts`, verbatim `legacy/` detectors with `.d.ts` shims); `config/db.ts` (`dbInsert`, `dbExecuteCount`); `server.ts`.
- **Startup:** the server awaits the NER preload before `listen`, as legacy pii-guard did. On load failure it logs and starts regex-only (DEC-031).
- **Implementer choices inside approved scope:** the CHG-013 status claim replaces the `status=1` SELECT; status returns to 0 on any error after the claim. The 5th wrong captcha clears the stored code and the counter does not reset. The CHG-020 check sits right after the empty-query check and counts code points. The partner client follows up to 30 redirects with one 60 s deadline. The 32 kb body check runs before the limiter. `express-rate-limit` is now unused.
- **Decided 2026-12-24 (open-questions):** pii-nlp length error adds `field` (DEC-032, done); one-letter names masked `X***` (DEC-033); package pinning deferred to the npm audit upgrades (DEC-034); nested-quantifier check on DB patterns approved and implemented as CHG-028 (`hasNestedQuantifier` in pcre.ts). GAP-FORM-2 values still to be checked at UAT.
- **Verification:** typecheck only (RUN-003). Nothing has been run against a DB, the model or the partner.
- **2026-12-24, review follow-ups:** `pcreToJs` now refuses a class escape followed by `-` and a non-`]` character inside a class (PCRE2 "invalid range"), so such DB patterns take the legacy invalid-regex branch; every `fail()` in formSubmission is awaited. No limit on `reason_other` (DEC-035).
