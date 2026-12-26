> **Status of this appendix (main session, 2026-12-24).** Extracted by the `legacy-discovery` agent from the 2026-12-23 snapshot for the FORM backend batch; static reading only. It refines [FORM-submission.md](FORM-submission.md) and builds on [FND-implementation-appendix.md](FND-implementation-appendix.md). How its gaps are settled:
>
> - GAP-FORM-1, GAP-FORM-3 → DEC-026: PHP 8.2+ with intl and mbstring. Bare `\p{Script}` means Script_Extensions (JS: `\p{scx=…}` with the `u` flag); NFKC normalisation applies in the spoken-number detector.
> - GAP-FORM-2 → open (DB content of `pii_language_script.allowed_regex`; needs approved UAT access, GAP-006). Translate at runtime; a regex that fails to compile in JS follows the legacy invalid-regex branch (blocked, `language_script`).
> - GAP-FORM-4 → settled: transformers 3.8.1 in Node defaults to fp32 `onnx/model.onnx` (library DEFAULT_DEVICE_DTYPE_MAPPING only sets q8 for wasm). Local copy at `backend/assets/models/Xenova/bert-base-multilingual-cased-ner-hrl/` (DEC-025), sha256 `bfadba12…5a29` = Hub LFS oid. The legacy server's downloaded revision is unknown; `main` is assumed.
> - GAP-FORM-5 → CHG-026 (Node HTTP error texts in internal logs).
> - GAP-FORM-6 → DEC-027 (mask format for CHG-011).
> - GAP-FORM-7 → DEC-028 (CHG-013 status 0→2→1 / back to 0; CHG-012 in-memory attempt counter) and the CHG-012 amendment: clear the captcha only after a WRONG captcha; 5 wrong attempts end the session.
> - GAP-FORM-8 → DEC-029 (CHG-020: 2000 characters on formSubmission query_text and pii-nlp text, `err_query_length`).
> - GAP-FORM-9 → DEC-030 (CHG-016 limiter after the blank check and script gate).
> - GAP-FORM-10 → DEC-031 (regex-only on model load failure, as legacy).
> - GAP-FORM-11 → keep SQL verbatim (`LIMIT 1` without ORDER BY stays DB-defined).
> - GAP-FORM-12 → settled: `api/spokenDigits.json` and the pii-guard lexicon copy are byte-identical (sha256 prefix 0fbd51e906d7281a); use `services/pii/legacy/lexicon/spokenDigits.json`.
> - Also applicable: CHG-011, CHG-012 (amended), CHG-013, CHG-015 (no /api/contact, no /api/health), CHG-016, CHG-020, CHG-021, CHG-026, CHG-033 Parts A and B (names from the validated rows; mission checked against the city), CHG-034 (partner certificate verified unless PARTNER_TLS_VERIFY=false; redirects only to https on the same host), CHG-035 (per-IP limits: formSubmission 10, PII checks 120 per minute); DEC-002, DEC-005, DEC-006, DEC-011, DEC-013, DEC-014, DEC-021, DEC-024, DEC-025. Rejected → legacy behaviour: CHG-010 (Others reason), CHG-018 (no retry job), CHG-019 (name/script rules unchanged). Superseded: CHG-014; CHG-017 (rejected 2026-12-23) by CHG-034.

# FORM implementation appendix: exact legacy backend behaviour (static source reading only)

All citations refer to the unversioned snapshot of 2026-12-23. Paths are relative to `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\` (`api/…`, `pii-guard/server/…`). I only read the source. Nothing was executed, no database was touched, nothing went over the network, and nothing here has been checked at runtime. I did not open `api/conParams.php`. No credential, access key, ticket URL, token or hard-coded IP appears below.

**Evidence tags**
- **[SRC]**: a source fact.
- **[DEC]/[CHG]**: an orchestrator decision or an approved change.
- **[PHP]**: a PHP/PCRE/libcurl semantic I am relying on. It has not been observed.
- **GAP-FORM-n**: something that cannot be settled from source.

This appendix depends on the FND appendix (`migration/flows/FND-implementation-appendix.md`) and does not repeat it:
- §0: pipeline, local DBQuery, `readJsonBody`.
- §1: CORS. §2: host allow-list.
- §6: `decryptEnvelope`/`loadSession`. §7: `jsonExit`/sealing. §8: `writeErrorLog`.
- §3: `getRealIpAddr`, as changed by CHG-009.
- §5e: `json_encode` (no flags) for sealed replies. §9: result types.
- PHP coercion helpers (phpCompat / CHG-024).

**Decisions applied**
- DEC-002: pii-guard runs in-process.
- DEC-005: the local DBQuery is live. Values are bound as PARAM_STR, `null` becomes NULL, PDO exceptions propagate, non-SELECT statements return `true`.
- DEC-006: fail-closed.
- DEC-008: UTC.
- DEC-011: model defaults, hybrid mode.
- DEC-013: copy the rules exactly.
- DEC-014: local model files.
- DEC-021: PHP ≥ 8.1, so numeric DB columns are numbers.

---

## 0. PHP helper semantics used throughout (target must emulate)

| Helper | Exact semantics |
|---|---|
| `trim(x)` | Strips only these characters from both ends: `" \t\n\r\0\x0B"` (no `\f`, no NBSP, no Unicode spaces). |
| `trim($v ?? '')` on JSON values | `null` or missing → `''`. int → decimal string. float → PHP string cast (precision 14, `%.14G`, e.g. `1e20` → `"1.0E+20"`) [PHP]. `true` → `"1"`, `false` → `""`. **array → TypeError** (escapes `catch (Exception)` → HTTP 500; under CHG-021/CHG-024 the target returns the generic message). |
| `trim((string)($v ?? ''))` (query_text, reason_other) | Same, except **array → `"Array"`** (a warning, not an error) [PHP]. Under CHG-021 ("validate field types") the target rejects with the generic message instead. |
| `strtolower` / `stripos` / `strcasecmp` | **ASCII only** (C locale; PHP ≥ 8.2 always ASCII) [PHP]. Use an ASCII-only lowercase in JS, **not** `toLowerCase()`. This matters for Cyrillic labels (§4d). |
| `mb_strtolower` | Full Unicode lowercase, equivalent to JS `toLowerCase()`. Final-sigma handling differs before PHP 8.3 (edge case). |
| `empty(x)` | True for `''`, `'0'`, `0`, `0.0`, `null`, `false`, `[]`. |
| `$a ?: $b` | `$a` unless it is falsy in the `empty()` sense. A string `"0"` is falsy. |
| `intval` | `"12abc"` → 12, `" 12"` → 12, `"1e3"` → 1000, `"abc"` → 0, `true` → 1, non-empty array → 1, `null` → 0, float truncates. A numeric string above int max saturates. |
| `x != 1` (string x) | PHP 8: if x is a numeric string (optional leading/trailing `[ \t\n\r\v\f]`, sign, decimal, exponent; no hex), compare numerically. Otherwise compare as strings against `"1"`. Accepted: `"1"`, `"01"`, `"1.0"`, `"1e0"`, `"+1"`. Rejected: `"true"`, `"yes"`, `""`. |
| `strlen` | Counts UTF-8 bytes. |
| Regex `/u` | PCRE2 with UTF **and UCP**: `\d` = `\p{Nd}`; `\w` = `[\p{L}\p{N}_]`; `\b` is a Unicode word boundary; `\s` = `\p{Z}` ∪ `[\t\n\v\f\r\x85\u180E]`. **JS `u` keeps `\d \w \b` ASCII, and JS `\s` lacks `\x85`/`\u180E` but includes `\uFEFF`.** Translate explicitly (macros in §4j). |
| Regex without `/u` | Byte-level. `\s` = `[ \t\n\v\f\r]`. `\d` = `[0-9]`. `\b` is ASCII. `.` = any byte except `\n` (JS `.` also excludes `\r\u2028\u2029`, so use `[^\n]`). |
| PCRE `$` (no `m`, no `D`) | Matches at the end **or before a final `\n`**. JS `$` is end only. Where it matters, translate as `\n?$` at the pattern end (noted per regex). |
| `preg_*` on invalid UTF-8 with `/u` | Returns `false` (treated as no match / error). |
| `json_decode` | Rejects invalid UTF-8. Request strings are therefore valid UTF-8, and the `/u` failures are unreachable except for byte-sliced windows (§5f). |

---

## 1. `api/formSubmission/index.php`

### 1.1 Pre-try (:1-8)
- Includes: `conn.php` (FND §0 pipeline, endpoint folder `formSubmission`), `commonFns.php`, `piiDetector.php` (functions only, no top-level code), `piiNlpClient.php` (which requires `spokenNumberDetector.php`) (:2-5; piiNlpClient.php:3).
- `$post = readJsonBody()` (:7).
- `$sessionId = trim($post['session_id'] ?? '')` (:8). This runs **outside** the try, so an array value gives a TypeError → 500 (CHG-021/CHG-024: generic reply).

### 1.2 Envelope (:11-12)
- `[$formData, $session] = decryptEnvelope($db, $post, 'formSubmission')` (FND §6).
- Then `$sessionId = $session['session_id']` (the DB row value).
- If decryptEnvelope throws before this point (a DB error), `$sessionId` keeps the trimmed post value, possibly `''`. It is logged as `''`, not NULL (§1.12).

### 1.3 Input reading, in exact order (:14-34)

| Var | Expression |
|---|---|
| countryId | `trim(fd.country_id ?? '')` |
| countryName | `XSSFilter(trim(fd.country_name ?? ''))` |
| missionId | `trim(fd.mission_id ?? '')` |
| cityId | `trim(fd.city_id ?? '')` |
| cityName | `XSSFilter(trim(fd.city_name ?? ''))` |
| firstName / lastName | `XSSFilter(trim(fd.first_name/last_name ?? ''))` |
| email | `trim(fd.email ?? '')` (**not** filtered) |
| reasonId | `trim(fd.reason_id ?? '')` |
| reasonName | `XSSFilter(trim(fd.reason_name ?? ''))` |
| rawReasonOther | `trim((string)(fd.reason_other ?? ''))` |
| rawQueryText | `trim((string)(fd.query_text ?? ''))` |
| reasonOther / queryText | `XSSFilter(raw…)` |
| captcha | `trim(fd.captcha ?? '')` (case kept, not filtered) |
| privacy / terms | `trim(fd.privacy_accepted / terms_accepted ?? '')` |
| languageId | `trim(fd.language_id ?? '')` |
| languageCode | `XSSFilter(trim(fd.language_code ?? ''))` (not lowercased here) |

- The client's `country_code` is never read.
- `referrer` is read later (:209): `XSSFilter(trim(fd.referrer ?? ''))`.
- Then, **on every request and before any validation**:
  - `resolvedLanguageId = resolveLanguageId(db, languageId, languageCode)` (§2b).
  - `ticketId = generateMiootTicketId(db)` (§2c): up to 25 DB reads.
  - A DB exception in either goes to the catch.

### 1.4 `$fail(type, message, errorCode='', field='')` (:36-46)
- Captures `$sessionId`, the session row id.
- Calls `writeErrorLog(db, sessionId, 'formSubmission', type, message)`.
- Payload is built in this key order: `{status:0, message}`, then `error_code` only if non-empty, then `field` only if non-empty.
- `jsonExit(payload)` returns it **sealed**, HTTP 200, and stops.

### 1.5 Validation order (first failure wins; all type `validation` unless noted)

| # | Condition | message | error_code |
|---|---|---|---|
| 1 | `countryId === ''` | `Please select the country where you will apply.` | — |
| 2 | `cityId === ''` | `Please select a city.` | — |
| 3 | `firstName === ''` (after XSSFilter) | `First name is required.` | — |
| 4 | `lastName === ''` | `Last name is required.` | — |
| 5 | `email === ''` | `Email address is required.` | — |
| 6 | `reasonId === ''` | `Please select a reason.` | — |
| 7 | `queryText === ''` (**after** XSSFilter, so `"()"` fails here) | `Please enter your query.` | — |
| 8 | `captcha === ''` | `Please enter the captcha.` | `err_captcha` |
| 9 | `expected = strtolower(trim((string)(session.captcha_code ?? '')))`; fail if `expected === ''` or `strtolower(captcha) !== expected` (ASCII case-insensitive, exact otherwise) | `Invalid captcha. Please try again.` | `err_captcha_invalid` |
| 10 | `privacy != 1` (§0) | `Please accept the Privacy Notice.` | — |
| 11 | `terms != 1` | `Please accept the Terms & Conditions.` | — |
| 12 | first **or** last name fails `/^[\p{L}]+(?:\s+[\p{L}]+)*$/u` | `Names may only contain letters and spaces.` | — |
| 13 | for first, then last: `len < min \|\| len > 50` | `Names must be between 2 and 50 characters.` (always "2", even for CJK) | — |
| 14 | `strlen(email) > 100` (bytes) | `Email address must be at most 100 characters.` | — |
| 15 | email fails `/^[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}$/` (no `/u`) | `Please enter a valid email address.` | — |

Notes on the rules:
- **Captcha (row 9):**
  - The stored code is the row loaded at decrypt time (`SELECT *` in loadSession).
  - Legacy never clears or rotates it.
  - **CHG-012 (approved):** clear `captcha_code` after every check. After 5 failed attempts in one session, end the session with the FND session-expired reply. The counter storage is not settled (GAP-FORM-7). *Settled 2026-12-24: amended to clear only after a WRONG captcha; counter in memory (DEC-028).*
- **Name length (row 13):**
  - `len` = `preg_match_all('/./us')`, i.e. the code-point count, newlines included.
  - `min` = 1 if the value contains any `[\p{Han}\p{Hiragana}\p{Katakana}\p{Hangul}]` (anywhere, `/u`), else 2.
  - JS: use `\p{Script=Han}` etc. (GAP-FORM-1 covers sc vs scx).
- **Name regex quirk (row 12):** PCRE `$` lets a trailing `\n` through, and the name is trimmed **before** XSSFilter. So `"Ann\n)"` becomes `"Ann\n"`, which passes, and the length counts the `\n`.
  - JS translation: `/^\p{L}+(?:S+\p{L}+)*\n?$/u`, where `S` is the PCRE-UCP `\s` class from §0.
- **Email regex (row 15):** a final `\n` is impossible because email is trimmed and not filtered.

### 1.6 DB lookups (SQL verbatim, whitespace may be normalised; params are the raw strings above)

Values are bound as strings, so MySQL implicit conversion applies. For example `country_id "12abc"` matches 12. Pass the same strings in the target.

1. Country (:92-102). On an empty result: `$fail('validation','Invalid country.')`. `$country = rows[0]`.
   ```
   SELECT country_id, country_name FROM country_list WHERE country_id = :country_id AND country_status = 1 LIMIT 1
   ```
2. City (:106-117). On an empty result: `'Invalid city.'`. There is no city status or mission filter and no ORDER BY, so with several city_map rows the first row is DB-defined.
   ```
   SELECT cl.city_id, cl.city_name, cm.mission_id, cm.country_id FROM city_map cm INNER JOIN city_list cl ON cl.city_id = cm.city_id WHERE cl.city_id = :city_id AND cm.country_id = :country_id LIMIT 1
   ```
3. Mission id (:119): `missionId = missionId !== '' ? missionId : (cityRows[0].mission_id ?? '')`.
   - The client value wins and is not checked against city_map.
   - The DB value is an int under DEC-021 and is bound as a string.
4. Mission name (:121-128): `missionName = rows[0].mission_name ?? ''`. There is no failure branch.
   ```
   SELECT mission_id, mission_name FROM mission_list WHERE mission_id = :mission_id LIMIT 1
   ```
5. Reason (:130-149). On an empty result: `'Invalid reason.'`. `$reason = rows[0]`.
   ```
   SELECT rl.reason_id, rl.is_others, rl.reason_code, rl.reason_name FROM reason_list rl INNER JOIN reason_list_map rlm ON rlm.reason_id = rl.reason_id WHERE rl.reason_id = :reason_id AND rl.status = 1 AND rlm.status = 1 AND rlm.country_id = :country_id AND rlm.mission_id = :mission_id LIMIT 1
   ```
6. Others (:152-156):
   - `isOthers = intval(is_others) === 1 || strtolower(reason_code) ∈ {'others','other'} || strtolower(reason_name) ∈ {'others','other'}`.
   - Checks run in that order. NULL becomes `''` (a PHP 8.1 deprecation only). The comparison is exact after ASCII lowercase, with no trim.
7. `if (isOthers && reasonOther === '')`: `$fail('validation','Please describe the reason.')` (:158-160).
   - This is always the outcome for Others, because the client never sends `reason_other`. DEC-004 / CHG-010 rejected: keep it.

### 1.7 PII checks (:162-172)
- `queryScan = scanPiiNlp(db, rawQueryText, languageCode)`. This uses the **raw** text: trimmed, but not XSS-filtered.
  - If `!empty(blocked) || !empty(warned)`: `$fail('pii', piiBlockMessage(queryScan) ?: 'Personally Identifiable Information (PII) detected in query text.', 'err_pii', 'queryText')`.
- If isOthers: the same with `rawReasonOther`. The fallback text is `'… detected in others text.'`, and the field is `'othersText'`.
- `piiBlockMessage(r)` (piiDetector.php:1206-1216):
  - Returns `''` if both flags are empty.
  - Otherwise returns `r.message` if non-empty, else `'Please remove personal information from this field' + (labels ? ' (detected: ' + labels.join(', ') + ')' : '') + '.'`.
  - On the live path the message is always non-empty, so the reply message is the scan message:
    - the "(detected: …)" text,
    - `Please enter this field in the selected language only.`, or
    - `Unable to validate this field. Please try again later.`
  - All three use error_code `err_pii`.
- The logged error message holds type labels only, never values.
- **CHG-016 (approved):** these submit-time scans count toward the 30-per-minute-per-session limit. Over the limit, the scan returns the `config` result (§4i).
- **CHG-020 (approved):** query_text and reason_other are limited to 2000 characters, with a server check and a new message key. Where the check goes and its exact text are not yet specified (GAP-FORM-8). *Settled: DEC-029 (position, message, `err_query_length`); DEC-029 names query_text only.*

### 1.8 Double-submit check (:174-190)
```
SELECT id FROM form_sessions WHERE session_id = :session_id AND session_token = :session_token AND mac_id = :mac_id AND status = 1 LIMIT 1
```
- Params: sessionId, `session.session_token ?? ''`, `session.mac_id ?? ''`.
- A non-empty result gives `$fail('session','This session has already been submitted.')`.
- **CHG-013 (approved):** replace this with an atomic claim before the INSERT: a conditional UPDATE from status 0 to an in-progress value. Losers get the same message, and on failure the status goes back to 0. The in-progress value is not yet chosen *(settled: 2, DEC-028)* (GAP-FORM-7).

### 1.9 Partner map (:192-209)
```
SELECT partner_id, skill_id, ticket_url, access_key FROM mission_country_map WHERE country_id = :country_id AND mission_id = :mission_id AND status = 1 LIMIT 1
```
- `partnerId = intval(rows[0].partner_id ?? 0)`; `skillId` the same way.
- `ticketUrl = trim((string)(… ?? ''))`; `accessKey = trim((string)(… ?? ''))`. The access key is a secret DB column and must never be logged.
- No `partner_id > 0` filter and no ORDER BY.
- `referredUrl = XSSFilter(trim(fd.referrer ?? ''))`.

### 1.10 INSERT request_master (:211-298), 27 columns in this order

| # | Column | Bound value |
|---|---|---|
| 1 | mioot_ticket_id | ticketId (`CFS-XXXXX`) |
| 2 | partner_id | partnerId (int, sent as a string) |
| 3 | skill_id | skillId |
| 4 | access_token | `session.session_token ?? ''` |
| 5 | captcha_code | captcha (submitted, trimmed, original case) |
| 6 | ip_address | `getRealIpAddr()` (CHG-009: trusted-proxy IP) |
| 7-9 | language_id, request_language_id, preferred_language | resolvedLanguageId (int, or `null` → NULL) |
| 10 | mission_id | missionId (§1.6.3) |
| 11 | mission_name | missionName (`''` if missing) |
| 12 | country_id | countryId |
| 13 | country_name | `countryName ?: (country.country_name ?? '')` (client `"0"` → DB) |
| 14 | city_id | cityId |
| 15 | city_name | `cityName ?: (cityRows[0].city_name ?? '')` |
| 16-17 | first_name, last_name | filtered |
| 18 | mobile_number | `''` |
| 19 | email_id | email |
| 20 | category_id | reasonId |
| 21 | category_name | `reasonName ?: (reason.reason_name ?? '')` |
| 22 | subject | `isOthers ? 'Other - ' + reasonOther : reasonName`. This is the **client** name with no DB fallback, so it can be `''` (GAP-022). |
| 23 | query | queryText (XSS-filtered) |
| 24 | referred_url | `referredUrl !== '' ? referredUrl : null` |
| 25-26 | added_on, submited_on (sic) | `NOW()` literal |
| 27 | request_status | `1` literal |

- A failure throws to the catch (DEC-005), before any ticket call.
- `requestId` (:300) = `$db->lastInsertId()`, which is PDO's **string** (e.g. `"123"`, or `"0"` if there is no auto-increment).
  - Target: `String(insertId)` from the same connection's INSERT result.

### 1.11 Ticket message and partner call (:302-370)
- `resolvedCountryName` / `resolvedCityName` / `resolvedReasonName`: the same `?:` expressions as INSERT columns 13, 15 and 21.
- `categoryName = isOthers ? 'Other' : resolvedReasonName`.
- `ticketSubject = isOthers ? 'Other - ' + reasonOther : resolvedReasonName`. This **differs** from INSERT `subject`, which has no DB fallback.
- `queryRows`, an ordered map: `Mission Name → missionName`, `Country Name → resolvedCountryName`, `City Name → resolvedCityName`, `Category Name → categoryName`, then `Category → reasonOther` only if isOthers.
- `queryMessage = cfs_query_message_table(queryRows, queryText)` (§2d).
- `partnerTicketId = 0`. **Only if `accessKey !== ''`:**
  1. `r = createPartnerConsoleTicket(ticketUrl, accessKey, info)` (§2e). `info` in key order:
     ```
     first_name, last_name, email_id, response_attachments:'', response_attachmentsURL:'', attachment:false, ticket_subject, query_message, sme:1, ticket_status:1, team_id:1, ticket_level:1, location_id:1, isUpload:0
     ```
  2. `logTicketApiCall(db, sessionId, session.session_token ?? '', requestId, r.request_payload ?? '', r.response ?? (r.error ?? ''))` (§2f). Always called.
  3. If `!empty(r.ok)`:
     - `partnerTicketId = intval(r.ticket_id ?? 0)`.
     - If `partnerTicketId > 0 && requestId !== '' && requestId !== null`:
       ```
       UPDATE request_master SET ticket_id = :ticket_id, ticket_created_on = NOW() WHERE request_id = :request_id
       ```
       A throw here goes to the catch, which gives the customer the generic error **after** the ticket exists, with form_sessions still 0.
  4. Else: `writeErrorLog(db, sessionId, 'formSubmission', 'ticket', r.error ?? 'Partner ticket was not created.')`. The fallback is unreachable because `error` is always set.
- No access key: no call, no log, no error.

### 1.12 Close and reply (:372-394)
- Session close:
  ```
  UPDATE form_sessions SET status = 1, submitted_on = NOW() WHERE session_id = :session_id AND session_token = :session_token AND mac_id = :mac_id
  ```
  - There is no status filter and the result is unchecked (CHG-013 reshapes this).
- Success reply, sealed: `{status:1, message:"Form submitted successfully.", ticket_id: partnerTicketId ?: ticketId}`.
  - **The type varies:** `ticket_id` is a JSON **number** when the partner id is > 0, else a **string** `"CFS-XXXXX"`.
- `catch (Exception $e)`:
  - PHP `error_log(message)`.
  - `writeErrorLog(db, sessionId, 'formSubmission', 'exception', 'Form submission failed.')`.
  - Reply `{status:0, message:"Something went wrong. Please try again later."}`. It is sealed if `__enc_session` is set, plaintext otherwise.
  - **CHG-021:** catch all errors and validate field types, with the same reply.

---

## 2. `api/commonFns.php` FORM helpers

### 2a. XSSFilter (:3-8)
- Sequential `str_replace` with `''`. It is case-sensitive, and each search runs left to right over the result of the previous one with no rescan, which is equivalent to chained `replaceAll(x, '')`.
- Exact order: `<`, `>`, `&lt;`, `&gt;`, `&#x3C;`, `&#x3E;`, `'`, `&apos;`, `&#x27;`, `(`, `)`.
- Order matters. `"&l<t;"` → `"&lt;"` → `""`. But `"&#x2(7;"` → `"&#x27;"`, which survives because `(` is removed after the `&#x27;` step.

### 2b. resolveLanguageId(db, id, code) (:143-175)
- `id = trim((string)id)`; `code = strtolower(trim((string)code))`.
- If `id !== ''`: run `SELECT language_id FROM language_master WHERE language_id = :language_id LIMIT 1`. A row returns `intval(row.language_id)`.
- If `code !== ''`: run `SELECT language_id FROM language_master WHERE language_code = :language_code LIMIT 1`. A row returns `intval(...)`.
- Otherwise return `null`.

### 2c. generateMiootTicketId(db) (:120-141)
- Charset `ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789` (36 characters).
- Up to 25 attempts. Each attempt:
  - builds `'CFS-'` + 5 × `charset[random_int(0,35)]` (CSPRNG, uniform);
  - runs `SELECT 1 FROM request_master WHERE mioot_ticket_id = :ticket LIMIT 1`;
  - returns the id if the result is empty.
- After 25 collisions: `'CFS-' + strtoupper(substr(bin2hex(random_bytes(4)),0,5))`, i.e. 5 uppercase hex characters with **no** uniqueness check.

### 2d. cfs_query_message_table(rows, queryText='') (:10-42)

Exact strings. `B` = `#c5d0dc`.

- `labelStyle` = `border:1px solid #c5d0dc;padding:8px 12px;font-size:14px;line-height:20px;font-weight:bold;width:200px;vertical-align:top;text-align:left;background:#f4f7fb;color:#1e3a5f;border-left:4px solid #e86020;`
- `valueStyle` = `border:1px solid #c5d0dc;padding:8px 12px;font-size:14px;line-height:20px;font-weight:normal;vertical-align:top;text-align:left;background:#ffffff;color:#222;`
- `queryLabelStyle` = `border:1px solid #c5d0dc;padding:8px 12px;font-size:14px;line-height:20px;font-weight:bold;text-align:left;background:#f4f7fb;color:#1e3a5f;border-left:4px solid #e86020;`
- `queryValueStyle` = `border:1px solid #c5d0dc;padding:10px 12px;font-size:14px;line-height:22px;font-weight:normal;text-align:left;background:#ffffff;color:#222;white-space:pre-wrap;`

Output, concatenated with no whitespace or newlines between tags:
- Open: `<table width="100%" cellpadding="8" cellspacing="0" border="1" style="border-collapse:collapse;border:1px solid #c5d0dc;width:100%;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#222;background:#fff;">`
- For each `(label, value)` in insertion order, skipping a label equal to `Query` (ASCII case-insensitive): `<tr><td width="200" style="{labelStyle}">{H(label)}</td><td style="{valueStyle}">{nl2br(H(value))}</td></tr>`
- If `queryText !== ''`: `<tr><td colspan="2" style="{queryLabelStyle}">Query</td></tr><tr><td colspan="2" style="{queryValueStyle}">{nl2br(H(queryText))}</td></tr>`
- Close: `</table>`

Helpers:
- `H` = `htmlspecialchars(s, ENT_QUOTES, 'UTF-8')`: `&`→`&amp;` (double-encodes), `"`→`&quot;`, `'`→`&#039;`, `<`→`&lt;`, `>`→`&gt;`. Values are cast `(string)`.
- `nl2br` inserts `<br />` **before** each `\r\n`, `\n\r`, `\n` or `\r`, keeping the newline. Regex: `/(\r\n|\n\r|\n|\r)/g` → `'<br />$1'`.

### 2e. createPartnerConsoleTicket(ticketUrl, accessKey, info) (:806-902)

**Request payload**
1. `base = rtrim(trim((string)ticketUrl), '/')`. All trailing slashes are removed. `accessKey = trim(...)`.
2. `info.access_key = accessKey` is appended as the **last** key.
3. `request_payload = json_encode(info, JSON_UNESCAPED_UNICODE)`. Target: `JSON.stringify(info)`, then:
   - escape `/` as `\/` (PHP default; the HTML gives `<\/td>`, `<br \/>`);
   - escape U+2028/U+2029 as `\u2028`/`\u2029`.
   - Other escapes match JS: `\b \f \n \r \t`, `\u00xx` lowercase, `\"`, `\\`. Non-ASCII stays raw. `attachment` is `false`; numbers are ints.

**Early returns**
- `base === '' || accessKey === ''`: return `{ok:false, ticket_id:0, request_payload, response:'Missing ticket_url or access_key.', error:'Missing ticket_url or access_key.'}`.
- If curl is missing: `{… response/error:'cURL is not available.'}`. Not applicable in Node.

**URL and body**
- URL = `base` if it matches `#/partnerConsoleAddTicket$#i`, else `base + '/partnerConsoleAddTicket'`.
- Body = `http_build_query({ticketinfo: request_payload})` = `"ticketinfo=" + urlencode(payload)` using PHP `urlencode`:
  - unreserved: `[A-Za-z0-9_.-]`;
  - space → `+`;
  - everything else → `%XX` uppercase, **including `~ * ! ' ( )`**. Neither `encodeURIComponent` nor `URLSearchParams` matches exactly; write a custom encoder.

**HTTP options**
- POST, header `Content-Type: application/x-www-form-urlencoded`.
- TLS peer and host verification **off** in legacy. Target: **on** by CHG-034 (supersedes the CHG-017 rejection); `PARTNER_TLS_VERIFY=false` turns it off for one environment.
- Follow redirects on. libcurl defaults apply: a 301/302/303 re-sends as GET, a 307/308 keeps POST, and the max-redirect default depends on the version (GAP-FORM-5). Target: CHG-034 follows a redirect only to https on the same host and port; any other redirect fails the call through the ticket-failure path.
- Total timeout 60 s, no connect timeout, no retry, no User-Agent.
- The HTTP status is recorded as `http_code` but **never checked**.

**Transport failure** (`curl_exec === false`)
- `raw = curl_error || 'Ticket API request failed.'`.
- Return `{ok:false, ticket_id:0, http_code, request_payload, response:raw, error:raw}`.
- The libcurl error texts (e.g. "Operation timed out after … milliseconds …") cannot be reproduced byte-exact in Node (GAP-FORM-5).

**Parse** (`response` = body string)
1. `d = json_decode(response, true)`. If it is not an array: `d = json_decode(trim(response, "\" \t\n\r"), true)`. This strips `"`, space, tab, CR and LF from both ends, which only rescues an **unescaped** quoted object like `"{"ticket_id":5}"`.
2. `ticketId = is_array(d) ? intval(d.ticket_id ?? 0) : 0` (§0 intval). A JSON list is an array without the key, giving 0.
3. If `ticketId <= 0` and `/"ticket_id"\s*:\s*(\d+)/` matches the raw response (no `/u`, ASCII): `ticketId = intval(m[1])`.
4. If `ticketId <= 0`: return `{ok:false, ticket_id:0, http_code, request_payload, response, error:'Ticket API did not return ticket_id.'}`.
5. Else return `{ok:true, ticket_id, http_code, request_payload, response, payload: is_array(d) ? d : []}`.

DEC-007: reproduce this parsing exactly. Any other partner contract is unknown (GAP-003).

### 2f. logTicketApiCall (:904-923)
```
INSERT INTO ticket_api_log (session_id, session_token, request_id, payload, response, created_on) VALUES (:session_id, :session_token, :request_id, :payload, :response, NOW())
```
- Each value becomes NULL if it is `''`. `request_id` also becomes NULL if it is null.
- `catch (Exception)` → PHP error_log, and the failure is swallowed.
- **CHG-011 (approved):** the stored `payload` must have:
  - `access_key` replaced by a redaction marker;
  - first_name, last_name and email_id masked;
  - `query_message` omitted.
  - The mask format and marker text are not specified (GAP-FORM-6).
- `response` is stored as legacy: the raw partner body or the error text.

---

## 3. `api/pii-nlp/index.php`
1. `post = readJsonBody()`. `[payload, session] = decryptEnvelope(db, post, 'pii-nlp')` (:7-10).
2. `field = trim(payload.field ?? '')` (an array gives a TypeError). If not `in_array(field, ['othersText','queryText'], true)` (exact, case-sensitive):
   - `writeErrorLog(db, session.session_id, 'pii-nlp', 'validation', 'Invalid field.')`;
   - sealed `{status:0, message:"Invalid field."}` (:12-17).
3. `text = is_string(payload.text) ? payload.text : ''`. The text is **not trimmed and not filtered**. `language_id` is ignored.
4. `languageCode = strtolower(trim(payload.language_code ?? 'en'))`; `''` → `'en'` (:20-23).
5. `scan = scanPiiNlp(db, text, languageCode)`.
6. Sealed reply, in key order:
   ```
   {status:1, field, blocked: bool(!empty), warned: bool(!empty), message: string, warning: string, types: string[], labels: string[], highlights: string[], nlpReady: bool}
   ```
   (:26-37). Empty lists are `[]`.
7. `catch (Exception)`:
   - PHP error_log;
   - `writeErrorLog(db, post.session_id ?? null (raw), 'pii-nlp', 'exception', 'PII NLP validate failed.')`;
   - `{status:0, message:"Something went wrong. Please try again later."}` (:38-42).
   - In practice only decrypt-stage DB errors reach this, because scan errors are swallowed or fail-closed.
- A blocked scan is **not** logged by this endpoint.
- Legacy has no length or rate limit here. CHG-016 adds 30 per minute per session. Whether CHG-020's 2000-character limit also applies here is open (GAP-FORM-8). *Settled: yes (DEC-029); reply adds `field` (DEC-032).*

---

## 4. `api/piiNlpClient.php`

### 4a. scanPiiNlp(db, text, languageCode='en') (:354-383)
1. `source = is_string(text) ? text : ''`. If `trim(source) === ''` (PHP trim set, so text containing only NBSP is **not** blank), return the empty result (§4h).
2. `code = cfs_normalize_language_code(languageCode)`; `script = cfs_load_pii_script(db, code)`. The DB is queried even for `en`; for `en` the result is unused.
3. `pattern = cfs_allowed_script_regex(code, script)`. If it is non-empty, which is always the case:
   - `safe = str_replace('#', '\#', pattern)`;
   - test `@preg_match('#'.safe.'#u', source)`. A result **`!== 1`**, meaning no match or a compile/UTF error, returns:
     ```
     {blocked:true, warned:false, types:['language_script'], labels:['selected language'], highlights:[], message:'Please enter this field in the selected language only.', warning:'', nlpReady:false}
     ```
   - JS: build `new RegExp(translate(pattern), 'u')`, without the `#` escaping. A `SyntaxError` → blocked (see §6).
4. Return `cfs_nlp_validate(source)`. The **untrimmed** source is used for the detector.

### 4b. Endpoint config (:32-39)
- `getenv('PII_NLP_URL')`, trimmed, else `http://127.0.0.1:3001/api/validate-pii`.
- Under DEC-002 this is obsolete: the call is in-process and `PII_NLP_URL` is unused.

### 4c. cfs_nlp_validate(text) (:218-352)

**Legacy transport**
- Blank → empty result.
- `payload = json_encode({text: source}, JSON_UNESCAPED_UNICODE)`.
- curl: POST, `Content-Type: application/json`, connect timeout 3 s, total 20 s; `httpCode = intval(CURLINFO_HTTP_CODE)`. On false: `error_log('PII NLP curl error: ' + curl_error)`.
- Without curl: `file_get_contents` with `ignore_errors`, `httpCode` stays 0 (GAP-017; historical).
- **CONFIG block** if `raw === false || httpCode >= 500`, or if `json_decode(raw)` is not an array. The result is:
  ```
  {blocked:true, warned:false, types:['config'], labels:[], highlights:[], message:'Unable to validate this field. Please try again later.', warning:'', nlpReady:false}
  ```
  - Legacy cases that land here: pii-guard down; a 500 `{severity:"none",matches:[],message:"PII validation failed."}`; a 413 from a body over 32768 bytes (express returns HTML, which is not JSON); a 429 from the limiter (text body).

**In-process mapping (DEC-002/DEC-006)**
```
if limiter (CHG-016) exceeded → CONFIG
[optional legacy parity, GAP-FORM-8] if byteLength(phpJson({text})) > 32768 → CONFIG
try { r = await detectPiiHybrid(source) } catch → CONFIG
decoded = { severity: r.severity, matches: publicMatches(r.matches), nlpReady: r.nlpReady }   // §7b
```
- `phpJson` escapes `/` as `\/` and U+2028/U+2029, and keeps Unicode raw.

**Post-processing (identical in both cases)**
```
matches = Array.isArray(decoded.matches) ? decoded.matches : []
types = []; highlights = []
for m of matches:
  if !matchHasValue(source, m) continue                      // §4d
  type = trim(String(m.type ?? ''))
  resolved = resolveHighlight(source, m.highlight ?? '')     // §4e
  if resolved !== '' && (isUrl(resolved) || !isLabelOnly(source, resolved)):
     highlights.push(resolved)                               // no dedupe here
     if type !== '' && !types.includes(type) types.push(type)
for s of spokenNumberHighlights(source):                     // §5
  resolved = resolveHighlight(source, s) || s
  if resolved !== '' && !highlights.includes(resolved):
     highlights.push(resolved); add type 'Spoken phone / ID number' once
for f of formatHighlights(source):                           // §4f
  resolved = resolveHighlight(source, f) || f
  if resolved === '' || highlights.includes(resolved) || isLabelOnly(source, resolved) continue
  highlights.push(resolved)
  t = /\b(?:street|st\.?|road|rd\.?|avenue|lane|drive|nagar|colony|gali|marg)\b/i.test(resolved) ? 'Address' : 'Date of birth'
  add t once
blocked = highlights.length > 0; warned = false; labels = types (same list)
return {
  blocked, warned, types, labels,
  highlights: unique(highlights)   // first occurrence kept, original order
  message: blocked ? 'Please remove personal information, URLs, or unsafe content from this field' + (labels.length ? ' (detected: ' + labels.join(', ') + ')' : '') + '.' : '',
  warning: '',   // legacy text when warned (never): 'This field may contain sensitive terms. Please avoid sharing personal details such as name, nationality, date of birth, or reference numbers.'
  nlpReady: !empty(decoded.nlpReady)
}
```
- Key order: `blocked, warned, types, labels, highlights, message, warning, nlpReady`.
- The Address regex has no `/u` (ASCII `\b`), so the JS form above (no `u`) is equivalent.
- `severity` is ignored entirely, so any surviving `medium` match blocks.
- The `(detected: …)` part is omitted when `types` is empty, which happens when blocked only by NLP matches with an empty type.

### 4d. Match filter and label-only test (:83-202)

**`matchHasValue(source, m)`**
- `type = trim(String(m.type ?? ''))`; `hl = trim(String(m.highlight ?? ''))`.
- If `/^Keyword:/i` matches the type and `/^Keyword\+Value:/i` does not: return false.
- If `hl !== '' && isLabelOnly(source, hl) && !isUrl(hl)`: return false.
- Otherwise return `type !== '' || hl !== ''`.

**`LABELS`** (verbatim, in order):
```
'date of birth','d.o.b','d.o.b.','dob','birth date','birthdate','birthday',
'passport','passport number','passport no','passport no.','pp no','pp no.',
'national id','national id number','nationality','citizenship',
'applicant','applicant name','full name','my name is',
'reference number','appointment id','appointment number',
'bank account','credit card','debit card','upi id','upi','pan','aadhaar',
'email','phone','mobile','address','identity document','identity card',
'identity proof','residence permit','travel document','travel document number',
'visa application reference number','immigration file number','visa number',
'date de naissance','pasaporte','passeport','nacionalidad','nationalité',
'дата рождения','паспорт','национальность'
```

**`VOCAB`**: this base set, plus every word of every label split by `/[^\p{L}0-9]+/u` and ASCII-lowercased:
```
of the a an and or my your is are no number id card account document documents details information personal proof valid equivalent process renewal date birth dob passport nationality national identity visa applicant name reference appointment phone mobile email address citizenship citizen not none never given disclosed provided want give
```
The split adds: `d o b birthdate birthday pp full bank credit debit upi pan aadhaar residence permit travel application immigration file de naissance pasaporte passeport nacionalidad nationalité дата рождения паспорт национальность`. These are constant and can be computed once.

**`isLabelOnly(source, h)`**
1. `hit = asciiLower(trim(h))`. If `''`, return true.
2. If `/\d/` (ASCII) matches or the hit contains `@`, return false.
3. If `hit` equals any LABEL exactly, return true.
4. `words = hit.split(/[^\p{L}]+/u)` with empties dropped. If there are none, return true.
5. If every `asciiLower(word)` is in VOCAB, return true.
6. If there is exactly 1 word: for each LABEL, `lw` = LABEL split by `/[^\p{L}0-9]+/u`. If `lw.includes(token)` and (`src === ''` or `asciiLower(source).includes(LABEL)`), return true.
7. Otherwise return false.
- ASCII-only lowercasing means a capitalised Cyrillic highlight such as `Паспорт` is **not** label-only. JS `toLowerCase` would wrongly make it label-only.

**`isUrl(h)`**: `hit = asciiLower(trim(h))`. Return false if empty. Return true on any of:
- `/^(https?|ftp|ftps|hxxps?|hxxp):\/\//`;
- `hit.startsWith('www.')`;
- the domain test below (non-`/u`, `i`; in JS replace `.*` with `[^\n]*`):
  ```
  /^(?:xn--[a-z0-9-]{2,}|[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(com|org|net|edu|gov|io|co|uk|info|biz|xyz|online|site|app|dev|ai|me|us|ca|au|de|fr|ru|cn|jp|br|in|id|ph|my|nz|nl|es|it|ch|se|no|dk|fi|pl|cz|tr|sa|qa|lk|np|vn|th|mx|cc|tv|ly|eu|be|at|ie|pt|kr|tw|ar|cl)\b(?:[\/?#:].*)?$/i
  ```

### 4e. resolveHighlight(source, hit) (:41-81)
1. `needle = trim(hit.replaceAll('##',''))`. Return `''` if the needle is `''`, the source is `''`, or the needle contains `*` (masked values are rejected).
2. `pos` = ASCII case-insensitive `indexOf(needle)` (first occurrence). If found, return `source.substr(pos, needle.length)`: the source's own casing, possibly an earlier occurrence.
3. `tokens = needle.split(/[ \t\n\v\f\r]+/)` with empties dropped. If there are fewer than 2, return `''`.
4. `lower = asciiLower(source)`, `first = asciiLower(tokens[0])`, `last = asciiLower(tokens.at(-1))`, `from = 0`.
5. While `from < lower.length`:
   - `start = lower.indexOf(first, from)`. Break if it is -1.
   - `end = lower.indexOf(last, start + first.length)`.
   - If `end !== -1`: `span = source.slice(start, end + tokens.at(-1).length)`. If `asciiLower(span.replace(/[ \t\n\v\f\r]+/g,''))` equals `asciiLower(tokens.join(''))`, return `span`.
   - `from = start + 1`.
6. Return `''`.
- PHP works in bytes, but ASCII-only lowercasing keeps lengths, so UTF-16 indices give identical results.

### 4f. formatHighlights(text) (:5-30)
- Blank → `[]`.
- `MONTH` = `jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?`
- `STREET` = `rue|via|street|st\.?|road|rd\.?|avenue|ave\.?|lane|ln\.?|drive|dr\.?|blvd|boulevard|way|place|pl\.?|court|ct\.?|circle|crescent|strasse|straat|plaza|nagar|layout|colony|gali|marg|sector|block`
- Patterns, flags `/iu`, as PCRE text (the PHP `\'` is a plain `'`):
  1. `\b\d{1,2}(?:st|nd|rd|th)?[\s.\/\-]+(?:MONTH)\.?[\s.\/\-]+\d{2,4}\b`
  2. `\b(?:MONTH)\.?[\s.\/\-]+\d{1,2}(?:st|nd|rd|th)?[,\s.\/\-]+\d{2,4}\b`
  3. `\b\d{1,5}(?:\s*,\s*|\s+)(?:(?:STREET)\s+[\p{L}0-9][\p{L}0-9'.\-]*|[\p{L}][\p{L}0-9'.\-]*(?:\s+[\p{L}][\p{L}0-9'.\-]*){0,5}\s+(?:STREET))(?:\s*,\s*[\p{L}0-9'.\-]+(?:\s+[\p{L}0-9'.\-]*){0,4}){0,4}\b`
- For each pattern in order: all matches (`@preg_match_all`, non-overlapping). Each hit is trimmed and appended if non-empty and not already present (strict).
- JS translation (flags `giu`):
  - `\d` → `\p{Nd}` (UCP);
  - `\s` → the UCP class S from §0, also inside `[...]`;
  - `\b` → `WB` = `(?:(?<=W)(?!W)|(?<!W)(?=W))` with `W` = `[\p{L}\p{N}_]`.

### 4g. Message helpers
`piiBlockMessage`: see §1.7.

### 4h. Empty result (:204-216)
```
{blocked:false, warned:false, types:[], labels:[], highlights:[], message:'', warning:'', nlpReady:false}
```

### 4i. CHG-016 limiter
- 30 checks per minute per session, covering pii-nlp and the submit-time scans. Over the limit, return the CONFIG result.
- In legacy, the limiter sat at the HTTP hop, i.e. after the blank check and the script gate. Placement is to be confirmed (GAP-FORM-9).

---

## 5. `api/spokenNumberDetector.php`

All offsets are **UTF-8 byte offsets**. Implement over a `Buffer`, or convert UTF-16 indices to byte counts.

### 5a. Lexicon (:3-32)
- The first readable file that decodes to an array is used:
  1. `api/spokenDigits.json`
  2. `<CFS>/pii-guard/server/lexicon/spokenDigits.json` (fallback)
- The two copies were not compared (GAP-FORM-12).
- If neither works, the lexicon is `[]` and the detector returns `[]`.
- It is cached per PHP process-request (`static`). It is constant data, so a one-time load is fine.
- Built structure:
  - `words` = the object as-is: key → digit **string**, `"0"`–`"9"`; also `"10"`–`"19"` for ten…nineteen / dix…seize / diez…quince; tens such as `twenty` map to their single leading digit, e.g. `"2"`.
  - `double`, `triple` and `connectors` become sets of `String(x)`.
- `spokenDigits.json` structure: `{ "words": {token: "digits"}, "double": [...], "triple": [...], "connectors": [...] }`.
  - double: `double doble doppel doppio dubbel duplo дважды ضعف दोहरा สองเท่า 两倍`
  - triple: `triple triples triplo dreifach трижды तीनगुना`
  - connectors: `and n et y e och und en и و और และ và dan ve plus then slash dash hyphen punkt comma`
  - Copy the file verbatim as data.
- **Lexicon keys are used raw.** Only lookup keys are normalised.

### 5b. norm(s) (:34-44)
- NFKC if `normalizer_normalize` exists (the intl extension; its presence on the server is GAP-FORM-3), then `mb_strtolower`.
- JS: `s.normalize('NFKC').toLowerCase()`.

### 5c. unicodeDigit(ch) (:46-73)
- The code point's digit value if it falls in one of these ranges (base = range start); otherwise null:
  - 0030–0039
  - 0660–0669
  - 06F0–06F9
  - 0966–096F
  - 09E6–09EF
  - 0E50–0E59
  - 1040–1049
  - FF10–FF19

### 5d. Hit collection (:146-190)
- Tokens are matches of `/[\p{L}\p{N}]+/u`, with byte offsets. Combining marks (`\p{M}`) **split** tokens, so many Indic lexicon words never match whole. Keep as-is.
- For each token, with `key = norm(token)`:
  - if `key` is in words: hit `{start, end:start+bytes(token), digit:words[key], repeat:0}`;
  - else if `key` is in double: `{digit:null, repeat:2}`;
  - else if `key` is in triple: `{digit:null, repeat:3}`;
  - else per code point `ch`: `digit = words[norm(ch)] ?? unicodeDigit(ch)` (unicodeDigit uses the **original** `ch`). If not null, push a hit `{start:offset, end:offset+bytes(ch), digit, repeat:0}`. The offset advances by `bytes(ch)` either way.
- Plain ASCII and Unicode digit strings are therefore detected too.
- Sort by start (stable; already in order).

### 5e. Runs (:213-247)
- Walk the hits in order. A hit joins the current run if `looseGap(gap) && (hit.start - prev.end) <= 24`, where `gap` = `source bytes [prev.end, hit.start)`. Otherwise the current run closes and a new one starts.
- `looseGap(gap)`:
  - true if `gap === ''` or the gap matches `/^[\s,.\-\/|:;()+~*#]+$/u` (`\s` is UCP);
  - else `toks = norm(gap).split(/[^\p{L}\p{N}]+/u)` with empties dropped; true if there are **no** tokens (e.g. `"!"` or an emoji);
  - else true only if every token is in connectors, double or triple.

### 5f. Decode and decide (:113-127, :192-208, :249-261)
- `decode(run)`:
  - `digits = ''`, `pending = 1`.
  - For each item: if `repeat > 0`, set `pending = repeat` and continue (the last repeat wins). If `digit === null`, continue. Otherwise `digits += digit.repeat(pending)` and `pending = 1`.
  - A trailing repeat is ignored.
- `count = digits.length` (ASCII).
- `shouldBlock(text, start, end, count)`, with start/end = the run's first start and last end:
  1. If `count < 4 || count > 19`, return false.
  2. `pii = nearest(text, start, end, PII_RE)`; `benign = nearest(…, BENIGN_RE)`.
  3. If `benign !== null && (pii === null || benign <= pii) && count < 8`, return false.
  4. If `pii !== null`, return true.
  5. Otherwise return `count >= 8`.
- `nearest(text, start, end, re)`:
  - `from = max(0, start-90)`, `to = min(byteLen, end+48)`, `window = bytes[from, to)`.
  - **If `window` is empty, or `from`/`to` split a multi-byte character (invalid UTF-8, so preg returns false), return null.**
  - Otherwise, over all non-overlapping matches in the window (leftmost; alternation order decides length):
    - `absStart = from + byteOffset`, `absEnd = absStart + bytes(match)`;
    - `d = absEnd <= start ? start - absEnd : absStart >= end ? absStart - end : 0`.
  - Return the minimum `d`, or null.
  - Windows start mid-word, so a cut word such as `…phone` still matches.
- Output: for each blocking run, `source bytes [start, end)` if non-empty. The list is in order and may contain duplicates.

### 5g. Regexes, verbatim (flags `/iu`, no anchors or boundaries; substring matches such as `no` inside `know` are intended legacy behaviour)

JS: flags `giu`, with each `\s` replaced by the UCP S class. `\/` and `\.` are valid in `u` mode.

`PII_RE` (:77):
```
(?:call|phone|mobile|cellphone|cell|whatsapp|whats\s*app|contact|reach|ring|dial|tel|telephone|handphone|landline|sms|otp|account|a\/?c|bank|iban|ifsc|swift|upi|vpa|wallet|g-?pay|google\s*pay|paytm|phone\s*pe|phonepe|bhim|paypal|passport|aadhaar|aadhar|pan|ssn|national\s*id|identity|reference|ref(?:erence)?\s*(?:no|number|id|#)?|application\s*(?:id|no|number)|appointment\s*(?:id|no|number)|visa(?:\s*(?:no|number|ref))?|gwf|vaf|urn|token|card|debit|credit|cvv|cvc|pin|password|passcode|number|no\.?|num|digits?|téléphone|telephone|portable|compte|passeport|référence|reference|numéro|numero|teléfono|telefono|móvil|movil|celular|cuenta|pasaporte|conta|cartão|cartao|telefon|handy|konto|passnummer|kontonummer|nummer|mobil|mobilnummer|pass|handynummer|telefoon|rekening|paspoort|cellulare|conto|passaporto|telefonnummer|rachunek|paszport|numara|hesap|pasaport|телефон|мобильн|сч[её]т|паспорт|номер|рахунок|هاتف|جوال|محمول|حساب|جواز|رقم|मोबाइल|फोन|खाता|पासपोर्ट|नंबर|नम्बर|आधार|โทร|มือถือ|บัญชี|พาสปอร์ต|หมายเลข|เลข|điện\s*thoại|di\s*động|tài\s*khoản|hộ\s*chiếu|telepon|handphone|paspor|nomor|nombor|утас|данс|дугаар|ဖုန်း|အကောင့်|ပတ်စပို့|နံပါတ်|电话|手机|账号|护照|号码|银行卡)
```

`BENIGN_RE` (:82):
```
(?:dollar|dollars|usd|euro|euros|eur|gbp|pound|pounds|sek|krona|kronor|inr|rupee|rupees|rs\.?|yen|yuan|baht|dong|lira|ringgit|peso|pesos|fee|fees|amount|cost|price|charge|charges|day|days|week|weeks|month|months|year|years|hour|hours|minute|minutes|slot|slots|times|people|person|persons|document|documents|copy|copies|page|pages|photo|photos|attempt|attempts|working\s*days?|francs?|jours?|semaines?|mois|ans?|fois|personnes?|días?|dias?|semanas?|años?|anos?|personas?|documentos?|tage?|wochen?|jahre?|dagar?|veckor?|år|gånger?|hari|minggu|bulan|tahun|orang|dokumen|rupiah|дней|дня|недел|месяц|лет|года|рубл|доллар|евро|يوم|أيام|دولار|يورو|ريال|درهم|दिन|हफ्ते|महीने|साल|रुपये|डॉलर|วัน|สัปดาห์|เดือน|ปี|บาท|ครั้ง|天|日|周|月|年|元|美元|欧元|次|份|人)
```

Constants: thresholds 4 / 8 / 19; windows 90 bytes before / 48 bytes after; gap ≤ 24 bytes.

---

## 6. `api/piiDetector.php` (live subset only)
- **`cfs_normalize_language_code(c)`** (:416-423): `strtolower(trim((string)c))`. `''` or `'english'` → `'en'`; anything else is returned unchanged (e.g. `eng` stays `eng`).
- **`cfs_load_pii_script(db, code)`** (:489-515):
  - Normalise the code, then check a per-request `static` cache by code (a cached `null` also counts).
  - Query:
    ```
    SELECT language_id, language_code, script_key, allowed_regex FROM pii_language_script WHERE status = 1 AND language_code = :language_code LIMIT 1
    ```
  - Keep the row only if `!empty(rows[0].allowed_regex)` (`"0"` is empty). Otherwise null.
  - **`catch (Exception)` → error_log, null.** A DB failure falls back to the default regex.
  - Target: cache per request, not process-wide, so DB edits are picked up.
- **`cfs_allowed_script_regex(code, script)`** (:478-487):
  - If `code === 'en' || code === 'eng'`: `^[A-Za-z0-9\t\n\r\p{P}\p{S}\p{Zs}]+$`.
  - Else, if the script row has a non-empty `allowed_regex`, apply `allowEnglish(raw)` (:463-476):
    - `raw = trim(...)`; `''` → DEFAULT;
    - if it contains the literal `\p{Latin}`, return raw;
    - if `raw[0]=='^' && raw[1]=='['`, return `'^[' + '\p{Latin}' + raw.slice(2)`;
    - else return raw.
  - Else DEFAULT = `^[\p{Latin}\p{N}\p{P}\p{S}\p{Zs}\p{M}\n\r]+$` (no `\t`: a tab blocks non-English text).
- **Application** (§4a): delimiter `#` (`#` escaped to `\#`), flags `u` only (no `i`), errors suppressed with `@`. Any result other than 1 blocks.
  - A DB regex already containing `\#` becomes `\\#`, which terminates the pattern early: unknown modifier → false → blocked.
- **JS translation rules:**
  - `\p{Latin}` (and any bare script name: `\p{Han}`, `\p{Arabic}`, `\p{Cyrillic}`, `\p{Thai}`, …) must become `\p{Script=Latin}` etc. A bare script name is a SyntaxError in JS.
  - General categories (`\p{L} \p{N} \p{P} \p{S} \p{Zs} \p{M}`) work as-is.
  - `\t \n \r` are fine.
  - A trailing unescaped `$` → `\n?$`. This matters only for DB regexes without `\n` in the class, because pii-nlp text is not trimmed.
  - `\d \w \s \b` → UCP forms (§0).
  - `.` → `[^\n]`.
  - Constructs with no direct JS equivalent, which must be rejected or translated and then reviewed against the actual DB values (GAP-FORM-2):
    - possessive quantifiers `*+ ++ ?+`;
    - atomic groups `(?>…)`;
    - inline flags `(?i)`;
    - `\x{HHHH}` (→ `\u{HHHH}`);
    - `\pL` (short form);
    - `\p{L&}`, `\p{Xan}`/`Xsp`/`Xwd`;
    - POSIX `[[:alpha:]]`;
    - `\h \v \R \A \z \Z \G \Q…\E \e`;
    - recursion and conditionals;
    - identity escapes such as `\#`, `\'`, `\ ` (SyntaxError in `u` mode).
  - Failure policy: a JS SyntaxError blocks, matching PHP's failure branch. But a PCRE-valid regex that JS rejects would wrongly block every non-English submission. The DB values must be checked before go-live.

---

## 7. pii-guard (`pii-guard/server/app.js`) route contract and in-process notes

### 7a. Legacy `/api/validate-pii`
- Middleware order: `app.disable('x-powered-by')`, `express.json({limit:'32kb'})` (32768 bytes; over the limit → 413 HTML; bad JSON → 400), `cors()` (any origin) (:10-12).
- Limiter (express-rate-limit 7.5.1, :14-19):
  - 60 per 60 s, keyed by `req.ip` (in memory);
  - `standardHeaders: true`, `legacyHeaders: false`;
  - over the limit → 429, default text body.
  - Replaced by CHG-016.
- Handler (:40-53):
  - `text = typeof body.text === 'string' ? body.text : ''`;
  - `result = await detectPiiHybrid(text)`;
  - reply 200 `{severity: result.severity, matches: publicMatches(result.matches), nlpReady: result.nlpReady}`.
  - On a throw: `console.error('[validate-pii]', error)`, then 500 `{severity:"none", matches:[], message:"PII validation failed."}`.

### 7b. Route-level shapes
- `publicMatches(ms)` (:21-29) maps over `ms || []`: `{type, value (masked), highlight: item.highlight || "", severity, source: item.source || "regex"}`. It drops `start`, `end` and `score`.
- `severity` is set in `detectPiiHybrid` (hybridPiiDetector.js:272-280): `"high"` if any match is high, else `"medium"` if any is medium, else `"none"`.
- `nlpReady = isNlpReady()`.
- The PHP side uses only `matches[].type`, `matches[].highlight` and `nlpReady`.

### 7c. Removed routes
- `/api/contact`, `/api/health` and the separate listen/port/CORS are dropped (CHG-015).
- `PII_NLP_PORT`/`PORT` (app.js:7) must **not** be read. The backend already owns `PORT`.

### 7d. Modules to copy verbatim, with their import graph

| Module | Notes |
|---|---|
| `hybridPiiDetector.js` | Exports `detectPiiHybrid(text)`, the only one app.js uses. Imports `piiDetector.js` (`detectPII`, `mask`), `nlpEntityDetector.js` (`extractEntities`, `isNlpReady`), `cuePiiDetector.js` (`detectCuePii`, cue constants, `cuePattern`), `spacedPiiNormalizer.js` (`collapseSpacedPii`, `remapPiiHit`), `lexicon/relationCues.js`, `lexicon/piiLabels.js`, `lexicon/commonNameExclusions.js`, `lexicon/nameOriginCues.js`, `lexicon/signoffCues.js`, and `node:fs` (:1-18). |
| `nlpEntityDetector.js` | Exports `preloadModel`, `isNlpReady`, `getNlpLoadError`, `extractEntities`. |
| `piiDetector.js` | Imports `lexicon/piiPhrases.js`, `countryAliases.js`, `piiLabels.js`, `nameOriginCues.js`, `sentenceHints.js`, `spokenNumberDetector.js`, `spacedPiiNormalizer.js`. |
| `spokenNumberDetector.js` | Imports `lexicon/spokenDigits.js` (the JS module, **not** the JSON). |
| `cuePiiDetector.js` | Imports `placePiiDetector.js`, lexicons and the normaliser. |
| `placePiiDetector.js` | Imports `countryAliases.js`, `cityNames.js`, `nameOriginCues.js`, `commonNameExclusions.js`. |
| `lexicon/commonNameExclusions.js` | Imports `sentenceHints.js`. |

Pinned resolved versions (package-lock): `@huggingface/transformers` 3.8.1, `onnxruntime-node` 1.21.0 (native binaries), express 4.22.3, body-parser 1.20.8. Requires Node ≥ 18 (≥ 18.17 / 20.3 for some dependencies). Pin the same versions for identical model results.

### 7e. Node- and path-specific code that must change in-process

1. **Model source** (`nlpEntityDetector.js:3-10`):
   - Env reads: `PII_NER_MODEL` (default `Xenova/bert-base-multilingual-cased-ner-hrl`) and `PII_NLP_MIN_SCORE` (0.5).
   - It sets `env.allowLocalModels = false` and `env.useBrowserCache = false` at **import time**, mutating the global transformers `env` singleton.
   - DEC-014 requires `allowLocalModels = true`, `allowRemoteModels = false` and `localModelPath = <bundled dir>`. These lines must change, or be overridden after import and before `preloadModel()`.
   - The snapshot contains **no model files**; there is no `.cache` under the package (GAP-FORM-4).
   - Pipeline: `pipeline("token-classification", MODEL_ID, {aggregation_strategy:"simple", progress_callback})`, called as `nerPipeline(text, {aggregation_strategy:"simple"})`.
2. **Other env reads:**
   - `hybridPiiDetector.js:21-22`: `PII_NLP_MIN_SCORE` (0.5) and `PII_NLP_TITLE_LOC_MIN_SCORE` (0.8). Both are read at module load.
   - The backend env must define these (or rely on the defaults per DEC-011) **before** the modules are imported.
3. **File read** (`hybridPiiDetector.js:24-34`): `new URL("./lexicon/cityNamesExtended.json", import.meta.url)` with `readFileSync`.
   - This needs ESM. A CommonJS TS build has no `import.meta`.
   - The JSON must sit beside the compiled module (copy-assets step).
   - A failure is **silently** swallowed (`console.warn` and an empty Set), which changes detection without an error. Add a startup assertion that the set is non-empty. This is not a behaviour change.
4. **Startup** (app.js:91-105):
   - Legacy awaits `preloadModel()` before `listen`, so no request ever sees a half-loaded state.
   - On failure it logs and runs regex-only (`isNlpReady() = false`).
   - In-process: await `preloadModel()` before the backend's `listen`, otherwise early requests run regex-only.
   - Load failure: settled by DEC-031 (GAP-FORM-10): start regex-only and log the failure, as legacy. The target awaits the preload before `listen` (server.ts).
5. **Shared state and concurrency:**
   - Module-level state: `nerPipeline`, `loadError`, `EXTENDED_CITY_SET`.
   - Global `/g` regexes reset with `lastIndex = 0` (piiDetector.js:342/351/388/412/446; cuePiiDetector.js:55/113/223/264; placePiiDetector.js:62/137; spokenNumberDetector.js:72/93) are used only inside the synchronous `detectPII`/`detectCuePii`, with no `await` inside those loops, so concurrent requests on one event loop are safe.
   - The only awaits are the NER calls in `collectEntities` (hybrid:228-239).
   - ONNX inference runs asynchronously, but tokenisation and post-processing now share the backend event loop. This affects latency, not results.
6. **Logging:** `console.error('[validate-pii]', error)`. The error could carry text fragments, so route it through the redacting logger (CHG-001 spirit).
7. **TypeScript:** keep the modules as ESM `.js` with `allowJs`, or add `.d.ts` wrappers (DEC-016). Do not re-implement them (DEC-013).
8. The `lexicon/spokenDigits.json` copy under pii-guard is **not** used by the JS. It is only PHP's fallback (§5a).

---

## 8. Response and contract summary

| Endpoint | Request (decrypted `data`) | Replies |
|---|---|---|
| formSubmission | country_id, country_name, mission_id, city_id, city_name, first_name, last_name, email, reason_id, reason_name, reason_other, query_text, captcha, privacy_accepted, terms_accepted, language_id, language_code, referrer | sealed `{status:0, message[, error_code][, field]}`; sealed `{status:1, message:"Form submitted successfully.", ticket_id:int\|string}`; generic error |
| pii-nlp | field, text, language_code | sealed `{status:0, message:"Invalid field."}`; sealed full scan object (§3.6); generic error |

---

## Gaps

| ID | Gap |
|---|---|
| GAP-FORM-1 | PCRE2 build and version on the legacy server. It decides bare `\p{Script}` = Script vs Script_Extensions (10.40+ uses scx) for `\p{Latin}` / `\p{Han}` / `\p{Hiragana}` / `\p{Katakana}` / `\p{Hangul}`, the UCP `\w` membership (10.43+ adds Mn/Pc), and the Unicode version versus V8. |
| GAP-FORM-2 | Actual `pii_language_script.allowed_regex` values (DB content, not read). They are needed to confirm JS translatability (§6). Requires approved metadata or content access. |
| GAP-FORM-3 | Whether the intl extension (`normalizer_normalize`) and mbstring are loaded on the server. Without intl, PHP skips NFKC in the spoken detector. |
| GAP-FORM-4 | Model files are not in the snapshot. Unknown: which ONNX variant/dtype transformers 3.8.1 loaded from the Hub in legacy, and which model revision. Both are needed for identical scores (DEC-014 bundling). |
| GAP-FORM-5 | libcurl behaviour not reproducible byte-exact in Node: error texts written to error_log / ticket_api_log, the redirect method conversion and max-redirect default, and proxy environment variables. |
| GAP-FORM-6 | CHG-011 mask format and redaction marker are not specified. |
| GAP-FORM-7 | CHG-013 in-progress status value (column type GAP-005) and its exact insertion point; CHG-012 attempt-counter storage (no new column). Settled: DEC-028. |
| GAP-FORM-8 | CHG-020: check position, message text and key, and whether the 2000-character limit applies to pii-nlp `text`; whether the legacy 32768-byte limit (config block) is reproduced in-process. Settled: DEC-029, DEC-030, DEC-032. |
| GAP-FORM-9 | CHG-016: limiter position (legacy hop is after the blank check and the script gate) and whether blank or script-blocked calls count. |
| GAP-FORM-10 | In-process NER load-failure policy: regex-only (legacy) or fail startup. Settled: DEC-031 (regex-only). |
| GAP-FORM-11 | City_map / mission_country_map / reason rows with `LIMIT 1` and no ORDER BY: the first row is DB-defined (same nature as GAP-FND-3). Keep the SQL verbatim. |
| GAP-FORM-12 | `api/spokenDigits.json` and the pii-guard JSON copy were not compared. The api copy is primary. |

Existing gaps still apply: GAP-003, GAP-005, GAP-015, GAP-018, GAP-022.

---

## Acceptance-scenario inputs (synthetic; add to FORM-A*)

- **FORM-A17:** first_name `"Testa\n)"`. Expected: passes the letters rule (trailing `\n` after XSSFilter); the stored name has a trailing newline.
- **FORM-A18:** query `"(("`. Expected: `Please enter your query.` (empty after XSSFilter).
- **FORM-A19:** privacy_accepted values `"1.0"` / `true` / `"true"`. Expected: accepted / accepted / `Please accept the Privacy Notice.`
- **FORM-A20:** client country_name `"0"`. Expected: the stored country_name is the DB name; client reason_name `"0"` gives subject `"0"` but category_name from the DB.
  - Target after CHG-033 Part A (2026-12-26): every client name is ignored; subject and category_name both come from the DB reason name.
- **FORM-A21:** stub partner response `"{"ticket_id":"42"}"` (wrapped in quotes) → ticket 42. Response `{"data":1,"ticket_id" : 7}` (non-JSON tail) → 7 via the regex. HTTP 500 with `{"ticket_id":5}` → success 5.
- **FORM-A22:** ticket_url ending in `/partnerConsoleAddTicket/` → posts to `…/partnerConsoleAddTicket` (no duplicated suffix).
- **FORM-A23:** query containing `/` and `~*'` → the partner body percent-encodes `~ * ' ( )`, and the payload JSON has `\/`.
- **FORM-A24:** pii-nlp language `ru`, DB regex without `\n`, text ending in `"\n"` → PHP passes; the JS translation must also pass.
- **FORM-A25:** language `fr`, no pii_language_script row, text with a tab → `language_script` block (the DEFAULT has no `\t`).
- **FORM-A26:** spoken `"ref one two three four"` → blocked (4 digits, PII context). `"one two three four days"` → not blocked (benign, < 8). `"double five six seven eight nine one two"` → 8 digits, blocked.
- **FORM-A27:** a spoken run whose 90-byte window starts inside a multi-byte character → context distance null (no PII context).
- **FORM-A28:** detector highlight `"Паспорт"` → **not** label-only, so blocked; `"passport number"` → label-only, dropped.
- **FORM-A29:** match type `Keyword: passport` → dropped; `Keyword+Value: passport` with value highlight → kept.
- **FORM-A30:** formatted date `"12 March 1990"` → type `Date of birth`; `"221 Baker Street"` → `Address`.
- **FORM-A31:** in-process detector throws → `Unable to validate this field. Please try again later.`, types `config` (DEC-006).
- **FORM-A32:** UPDATE request_master throws after a successful ticket → generic error, ticket_api_log row present, form_sessions still 0 (legacy baseline; CHG-013 interplay).

Relevant files:
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\api\formSubmission\index.php`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\api\commonFns.php`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\api\conn.php`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\api\pii-nlp\index.php`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\api\piiNlpClient.php`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\api\spokenNumberDetector.php`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\api\spokenDigits.json`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\api\piiDetector.php`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\pii-guard\server\app.js`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\pii-guard\server\hybridPiiDetector.js`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\pii-guard\server\nlpEntityDetector.js`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\pii-guard\server\package.json`
- `d:\react-node-projects\vfseu-cfs-aicode\legacy\CFS\pii-guard\server\package-lock.json`