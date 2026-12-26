# FND — Shared foundation (session, encryption, access checks, lookups)

Discovery status: **STATICALLY_DOCUMENTED with gaps** (2026-12-23). Static source reading only: nothing executed, no DB access, no runtime observation. Traced by the `legacy-discovery` agent; key claims (session TTL, IamLive no-write, captcha RNG, HKDF call, global DBQuery error swallowing) spot-checked against source by the main session.

## 1. Scope

| Item | Value |
|---|---|
| Feature IDs | FND-01 request plumbing (CORS, headers, host allow-list, DB connection); FND-02 session + encryption (getSession, envelope); FND-03 keep-alive (IamLive); FND-04 captcha issue (getCaptcha); FND-05 language/mission resolution (getLanguageStrings); FND-06 country list (GetCountry); FND-07 city list (GetCity); FND-08 reason list (getReason); FND-09 client routing for access-denied / session-expired |
| Inventory items | PG-01, PG-02, PG-04, PG-05, EP-01..EP-07 |
| Main app | legacy/CFS |
| Dependencies | legacy/globalAPIs/db/db_functions.php — `Database`, `DBQuery` (symbol level, confirmed 2026-12-23) |
| Role | customer (anonymous, referred from VFS Global site) |
| Source revision | Unversioned snapshot 2026-12-23: CFS set hash `1557b043…4245`, db_functions.php `08485f3a…8985` (see project.md). Bundle: `assets/index-Cvg7Zbx3.js` (minified; refs are line L11/L27/L29 + identifier) |
| Excluded | formSubmission, pii-nlp, piiDetector, piiNlpClient, spokenNumberDetector, pii-guard (flow FORM); `createPartnerConsoleTicket`; dated backup files |
| Files not read | `api/conParams.php` (credentials — intentionally unread) |

## 2. Trigger and UI baseline

- Shell `index.html:8-9` loads the bundle and CSS from `/vfseu_mioot/forms/CFS/assets/`.
- Routes (L29): `/` and `/login` → form; `/success`; `/session-expired`; `/access-denied`.
- API base URL is hard-coded to UAT `https://uat.mioot.com/vfseu_mioot/forms/CFS/api/`, JSON (L27 `cL`); no environment switch (GAP-014).
- Bootstrap (L29 `rw`/`Ut`, once):
  1. Resolve referrer/country/language/mission (L27 `jc`). `?referrer=` only honoured on UAT/localhost or with `is_from=mioot`; else `document.referrer`. No referrer → access denied.
  2. getSession → getLanguageStrings → GetCountry. Zero countries or status≠1 → access denied; exactly one country → auto-selected.
  3. Referrer locked in memory and the query string stripped from the URL.
- Country select → (maybe getLanguageStrings again when `country_required`) → GetCity(country_id, mission_id). Error keys: `err_cities`, or "Please configure the language and contact the administrator."
- City select → getReason(country_id, city.mission_id). Error key `err_reasons`.
- Captcha: loaded when form ready, on image click (title `captcha_refresh`, 70px high), and after `err_captcha_invalid`; failure `err_captcha_unavailable`.
- Header language selector (L11 `Ij`): Select over `language_list`; when `language_locked`, a `span.header-language-label` instead.
- Labels: `country_label`, `city_label`, `reason_label`, `captcha_label`, `captcha_placeholder`, `captcha_alt` (from language_strings).
- Session-expired page: "Session expired" / "Your session has expired." / "Please return to the VFS Global website and submit the contact form again." Access-denied page: "Access denied" / "This request is not allowed." / same hint.
- Keep-alive (L29 `B4`): on click/keydown/change/focusin (capture), debounced 400 ms, one in flight → IamLive. Skipped on /session-expired, /access-denied, /success or with no session. Activity-driven, not a timer.
- Visual baseline (CSS, assets, captures): not yet recorded (GAP-002).

## 3. Execution chain

Common prefix, every endpoint (`<ep>/index.php:2` → `conn.php`):
1. `cors.php` (conn.php:2), `conParams.php` (conn.php:3).
2. DB: global `Database::getInstance(...)->getConnection()` if `/var/www/html/vfseu_mioot/globalAPIs/db/db_functions.php` exists, else local PDO (conn.php:5-16). Local `DBQuery` defined only if the class is absent (conn.php:18-49). Behaviour differs materially — see §5 and GAP-007.
3. JSON content type, `commonFns.php`, `enforceAllowedHost($db, <endpoint folder>)` (conn.php:51-57).
4. No endpoint checks the method; all are called as POST. CORS advertises GET, POST, OPTIONS (cors.php:26).

| Endpoint | Chain |
|---|---|
| getSession (EP-01) | plaintext `{mac_id, client_pub}` → `normalizeMacId` (commonFns.php:338-345) → random 32-char session_id/session_token (:109-118) → ECDH + HKDF (§6) → INSERT form_sessions (getSession:27-63) → `{status:1, session_id, server_pub, enc_data}` (:68-73) |
| getCaptcha (EP-04) | GD check (:78-80) → `decryptEnvelope` (:82, payload unused) → 6-char code (:85-90) → UPDATE form_sessions.captcha_code (:92-105) → JPEG 200x70 data URI, sealed (:15-73, :118-121) |
| IamLive (EP-03) | `decryptEnvelope` → `{status:1, alive:1}` sealed (:8-13). No DB write; does not extend the session |
| getLanguageStrings (EP-04) | `decryptEnvelope` → `cfs_guard_is_from` (:8-9) → `resolveMissionMaps` (:18) → languages, strings, scripts (:33-163) → response (:165-173) |
| GetCountry (EP-05) | `decryptEnvelope` → is_from guard (:8-9) → `resolveMissionMaps` → countries (:35-53) → tracking links (:59-129) → response (:141-147) |
| GetCity (EP-06) | `decryptEnvelope` (:8) → city query (:17-33) → `{status:1, cities}` (:35-38) |
| getReason (EP-07) | `decryptEnvelope` (:8) → reason query (:22-35) → `{status:1, reasons}` (:37-40) |

## 4. Behavior

### Request plumbing (FND-01) — cors.php, commonFns.php
- `display_errors=0`, `log_errors=1` (cors.php:2-4).
- Both Content-Length and Transfer-Encoding → 400 text/plain "Bad Request" (cors.php:7-14).
- Allowed origins: `https://uat.mioot.com`, `https://vfseu.mioot.com` (cors.php:16-19). Allowed origin → ACAO = origin, Methods GET/POST/OPTIONS, Headers Content-Type/Authorization/X-Requested-With, Credentials true, Vary: Origin (:24-29). OPTIONS → 204 (:31-34).
- POST/PUT/PATCH with non-empty non-JSON Content-Type → 415 `{error:"Unsupported Media Type. Expected application/json"}` (:36-43).
- Disallowed origin → ACAO still echoes it, then 403 `{status:0, access_denied:1, message:"Access denied.", error:"Forbidden - Origin not allowed"}` (:44-57). No Origin header → CORS checks skipped.
- Security headers on every non-CLI request (:60-68): CSP `default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'`; X-Frame-Options DENY; nosniff; Referrer-Policy strict-origin-when-cross-origin; Permissions-Policy disabling interest-cohort/camera/microphone/geolocation; HSTS 1 year + includeSubDomains + preload when HTTPS.
- Host allow-list `enforceAllowedHost` (commonFns.php:388-464): host from Origin, else Referer; exact match against normalised `allowed_networks.allowed_host` (status=1). Empty host / no rows / no match → log 'host', 403 `{status:0, access_denied:1, message:"Access denied."}`. Runs on every endpoint, including getSession.
- `is_from` guard (commonFns.php:85-107), used by getLanguageStrings and GetCountry only: applies when `payload.is_from == 1`; bypassed when HTTP_HOST contains "uat." or is localhost/127.0.0.1; else client IP must be in `CFS_IS_FROM_ALLOWED_IPS` (one hard-coded IP, value withheld, commonFns.php:56). Client IP = REMOTE_ADDR, or right-most public X-Forwarded-For entry when REMOTE_ADDR is private (:63-79). Denial → log + sealed access_denied.

### Session (FND-02, FND-03)
- `decryptEnvelope` (commonFns.php:742-804): session_id `^[A-Za-z0-9]{32}$`, enc_data non-empty; `form_sessions` row with status=0 and `expires_on >= NOW()`; encrypt_key 32 hex; GCM opens with AAD=session_id; JSON has mac_id, session_token, data. `loadSession` re-queries and compares all three with `hash_equals` (:347-386); mac mismatch logged "Session device mismatch."; `created_on` older than 1800 s → expired (:790-793).
- Any envelope/session failure → log 'session' → plaintext HTTP 200 `{status:0, session_expired:1, message:"Your session has expired. Please return to the VFS Global website and submit the form again."}`. Non-array payload → log 'decrypt' → sealed `{status:0, message:"Invalid Payload"}`.
- After verification `$GLOBALS['__enc_session']` is set and every `jsonExit` reply is sealed (commonFns.php:295-310).
- Lifetime: fixed 30 minutes from creation (getSession:50; commonFns.php:791); no sliding renewal.
- getSession errors: invalid mac_id or client key → log 'validation' → `{status:0, message:"Unable to start session."}` (getSession:11-15, :21-24). Throwable → `{status:0, message:"Something went wrong. Please try again later."}` (:75-79). No is_from guard.
- IamLive failure branch → `{status:0, session_expired:1, …}` (IamLive:14-21).

### Captcha (FND-04)
- Character set `bcdfghjkmnpqrstvwxyz23456789`, 6 chars via `mt_rand` (getCaptcha:85-90). Each call replaces the stored code.
- Image: 200x70 JPEG q92, ink #142864, 50 dots, 18 lines, `monofont.ttf` with `imagestring` fallback (:15-73).
- Errors: GD missing → plaintext `{status:0, message:"Captcha is unavailable."}` (:78-80); update falsy → log 'update' → "Unable to create captcha." (:107-110); empty image → log 'image', same message (:113-116); exception (:122-126).
- Captcha validation happens in formSubmission (flow FORM).

### Language and mission resolution (FND-05)
- Inputs `country_code`, `mission_code` (lowercased, trimmed), `referrer` (getLanguageStrings:11-13).
- `resolveMissionMaps` (commonFns.php:564-693):
  1. `mission_country_map` rows whose `referer_url` prefixes the referrer (status=1, partner_id>0, skill_id>0), filtered by mission_code (:607-626).
  2. Fallback by UPPER country_code/mission_code (:630-642).
  3. Domain-only referrer: Sweden (`CFS_MISSION_CODE='swe'`, :655) rows with a live language; `*.vfsglobal.com` returns every Sweden row, otherwise rows whose referer_url host equals the referrer host ignoring www (:664-693).
  4. De-duplicated by country_id:mission_id (:564-579).
- `country_required = 1` when the referrer is domain-only AND country or mission empty AND more than one map (getLanguageStrings:19-20). partner_id/skill_id from the first map unless country_required (:22-24); codes backfilled (:26-31).
- Languages: English only when country_required (:33-40); else language_map join (:41-66). Empty → log 'config' → `{status:0, no_language_configured:1, error_code:"err_no_language_configured", message:"Invalid Request"}` (:69-77).
- Default language: URL language segment if configured (sets `language_locked=1`, list reduced to it) → 'en' → first configured (:80-107). en/fr/sv IDs always added to the string set (:111-123).
- Response `{status:1, default_language_code, language_locked, country_required, language_list, language_strings, language_scripts}` (:165-173). Script query failure swallowed → `[]` (:143-163).

### Country, city, reason (FND-06..08)
- GetCountry: deny branch = log 'access' + sealed `{status:0, access_denied:1, message:"Access denied."}` (:15-22) for no maps (:24-27), map without partner/skill (:29-33, effectively redundant: commonFns.php:568), or no countries (:55-57). Tracking links per mission:country; `active_status` query falls back to `status=1` on exception; any error → empty links (:59-129). Response `{status:1, countries:[{country_id, country_name, country_code, iso2_code, iso_country_code, mission_id, mission_code, map_country_code, language_links:[{language_id, language_code, track_application_url, terms_conditions_url}]}], country_code, mission_code, language_code}` (:131-147); language_code default 'en'.
- GetCity: `country_id` required → else log 'validation' + "Please select a country." (:12-15); `mission_id` optional. Response `{status:1, cities:[{city_id, city_name, country_id, mission_id}]}`.
- getReason: `country_id` → "Please select a country."; `mission_id` → "Please select a city." (:12-20). Response `{status:1, reasons:[{reason_id, reason_name, reason_code, is_others}]}`, ordered is_others then name.
- GetCity/getReason have no is_from guard and do not check IDs against the session's resolved maps.
- Every endpoint's exception branch → `{status:0, message:"Something went wrong. Please try again later."}`.

### Error transport and client handling (FND-09)
- Business errors are HTTP 200 + `status:0`; 403 only from host/origin checks; 400/415 from cors.php.
- Client (L27): `oc()` decrypts `enc_data`; a plaintext `{status:1}` is rejected ("Invalid server response."). Access denied detected by `access_denied===1`, the "Forbidden - Origin not allowed" error, or status 0 + "access denied" message; `session_expired===1` → session expired. `B4` clears session_id/session_token/encrypt_key and navigates (replace) to the matching page (L29). Network errors map to per-call messages (e.g. "Network error while creating session.").

## 5. DB contracts

No stored procedures are called in this flow. All statements are prepared with named parameters. Table schemas are not yet inspected (GAP-005).

| Feature | R/W | Statement | Source |
|---|---|---|---|
| FND-01 | R | `SELECT allowed_host FROM allowed_networks WHERE status=1` | commonFns.php:432-436 |
| all (`writeErrorLog`) | W | `INSERT INTO error_log (session_id, endpoint, error_type, message, ip_address, created_on=NOW())`; IP from `getRealIpAddr` (CLIENT_IP → XFF → REMOTE_ADDR) | commonFns.php:317-336, 44-53 |
| FND-02 | W | `INSERT INTO form_sessions (session_id, session_token, mac_id, encrypt_key, decrypt_key, ip_address, user_agent, expires_on=DATE_ADD(NOW(), INTERVAL 30 MINUTE), status=0, created_on=NOW())`; encrypt_key and decrypt_key both hold the same AES key (hex) | getSession:27-63 |
| FND-02 | R | `SELECT * FROM form_sessions WHERE session_id=? AND status=0 AND expires_on>=NOW() LIMIT 1` | commonFns.php:761-769 |
| FND-02 | R | same plus `session_token`, `mac_id` | commonFns.php:356-370 |
| FND-04 | W | `UPDATE form_sessions SET captcha_code=? WHERE session_id, session_token, mac_id AND status=0` | getCaptcha:92-105 |
| FND-05/06 | R | `mission_country_map` (referer prefix / code fallback / Sweden domain-only with `language_map ⋈ language_master` live check) | commonFns.php:607-693 |
| FND-05 | R | `language_master` ('en'); `language_map ⋈ language_master` (+ LEFT JOIN by code) WHERE partner_id, skill_id, is_live 1/NULL, GROUP BY language_id, ORDER BY MIN(COALESCE(order_by,99)), name; `language_strings (string_id, string_code, language_id, string_type, language_string, language_code)`; `pii_language_script (language_id, language_code, script_key, allowed_regex) WHERE status=1` | getLanguageStrings:35-159 |
| FND-06 | R | `mission_country_map ⋈ country_list` DISTINCT, status=1, partner/skill >0, OR-list of (country_id, mission_id) pairs, ORDER BY country_name; `tracking_link_map WHERE active_status=1` (fallback `status=1`) AND mission_id IN AND country_id IN | GetCountry:37-111; commonFns.php:581-593 |
| FND-07 | R | `city_map ⋈ city_list WHERE country_id=? AND status=1 [AND mission_id=?] ORDER BY city_name` | GetCity:17-33 |
| FND-08 | R | `reason_list_map ⋈ reason_list WHERE both status=1 AND country_id AND mission_id ORDER BY is_others, reason_name` | getReason:22-35 |

> **Decision DEC-005 (2026-12-23):** the local fallback DBQuery in conn.php is live (global db_functions.php absent on servers, per user). Reproduce raw parameter binding and thrown PDO errors reaching the endpoint catch blocks; global-class consequences below are historical only.

DBQuery variant (GAP-007):
- Global `db_functions.php` trims every parameter and binds it as `htmlspecialchars(strip_tags(v), ENT_QUOTES)` (db_functions.php:45-48). SELECT/CALL → fetchAll, INSERT → lastInsertId, other → true (:52-68). **PDOException is logged and returns false, not thrown** (:69-74). Connection failure → `die()` with the PDO message (:15-17).
- Local fallback (conn.php:28-42) binds raw values, and exceptions propagate.
- Under the global class: endpoint DB catch blocks and the tracking_link_map fallback never fire; getCaptcha's check fails only on a PDO error; the getSession INSERT result is unchecked (success returned even if it failed); values with `& " ' <` are entity-encoded before storage or matching; a null error_log.session_id becomes ''.
- The migration must reproduce whichever variant is live; the decision is blocked on GAP-007.

## 6. Encryption and session mechanism

1. Client `DE()`: mac_id = 32-char random string, persisted as `cfs_form_mac_id` in localStorage and sessionStorage, validated `^[A-Za-z0-9]{32,64}$`.
2. Client `rL()`: non-extractable ECDH P-256 key pair; raw public key → base64 `client_pub`. POST getSession `{client_pub, mac_id}` in plaintext.
3. Server: validates the 65-byte uncompressed point, wraps it in a fixed SPKI header (OpenSSL rejects off-curve points) (commonFns.php:189-201); ephemeral prime256v1 key; `openssl_pkey_derive` → 32-byte shared secret (:218-237).
4. Key = `hash_hkdf('sha256', shared, CFS_GCM_KEY_BYTES=16, CFS_HKDF_INFO="cfs.session.v2", salt=session_id)` → AES-128-GCM (:241). Stored as hex in form_sessions.encrypt_key and decrypt_key.
5. Response `session_id, server_pub, enc_data = base64(iv12 ‖ ciphertext ‖ tag16)` of `{"session_token"}`, AAD = session_id (:255-273).
6. Client derives the same non-extractable key and decrypts session_token. session_id, session_token and the CryptoKey live only in memory (object `K`); only mac_id is stored, so a reload starts a new session.
7. Each request: `{session_id, enc_data: seal({session_token, mac_id, data})}`, random 12-byte IV, AAD = session_id. Each verified response: `{enc_data}` sealed with the same key. Pre-verification errors are plaintext.

## 7. Jobs and integrations

- No scheduler or cron code in legacy/CFS/api or assets (case-insensitive grep, 0 matches, including dated backups). Ops confirmation still pending (GAP-004).
- No outbound HTTP in this flow.
- Side effects: form_sessions INSERT/UPDATE, error_log INSERT on error branches, PHP `error_log()`.
- Runtime dependencies: conParams.php, the global db_functions.php (deployment-dependent), PHP GD and OpenSSL extensions, `getCaptcha/monofont.ttf`.

## 8. Gaps and changes

- Gaps: GAP-002, GAP-004, GAP-005..GAP-014 (migration/gaps.md).
- Proposed changes (none approved): CHG-001..CHG-009 (migration/changes.md). Legacy behaviour above remains the baseline.
- Security observations S1–S12 are recorded as proposals or gaps; S1 (commented credentials in db_functions.php:9-10, values withheld) should be treated as exposed — rotation is an ops decision.

## 9. Acceptance scenarios (draft, synthetic inputs only)

| ID | Scenario | Expected |
|---|---|---|
| FND-A1 | getSession, valid synthetic P-256 client_pub, 32-char mac_id, allowed Origin | `{status:1, session_id(32), server_pub, enc_data}`; decrypts to 32-char session_token; form_sessions row with expires_on = created_on + 30 min, status 0 |
| FND-A2 | getSession with mac_id "abc" or off-curve client_pub | `{status:0, message:"Unable to start session."}`; error_log type 'validation' |
| FND-A3 | Origin `https://evil.example`; no Origin and no Referer | 403 origin JSON; 403 `{status:0, access_denied:1, message:"Access denied."}` + error_log 'host' |
| FND-A4 | OPTIONS from allowed origin; POST text/plain; CL+TE together | 204; 415; 400 |
| FND-A5 | IamLive valid; IamLive > 30 min after creation | sealed `{status:1, alive:1}`; plaintext session_expired → client at /session-expired with the three strings |
| FND-A6 | Envelope tampered / wrong session_token / different mac_id | session_expired; logs 'Envelope failed authentication.' / 'Invalid or expired session.' / 'Session device mismatch.' |
| FND-A7 | getCaptcha twice | sealed `{status:1, captcha_image:"data:image/jpeg;base64,…"}`; captcha_code 6 chars from the set; replaced by second call |
| FND-A8 | getLanguageStrings: synthetic referrer with language segment; domain-only referrer matching several Sweden maps; no language configured | locked single language; country_required=1 + English only; err_no_language_configured response |
| FND-A9 | GetCountry with unmatched referrer; single matching country | sealed access_denied → /access-denied; auto-selected country with language_links |
| FND-A10 | GetCity without country_id; getReason without mission_id; valid IDs | "Please select a country."; "Please select a city."; sorted lists, is_others last |
| FND-A11 | is_from=1 on non-UAT host from non-allow-listed IP; on UAT host | access_denied + log 'access'; allowed |
| FND-A12 | Re-run A1–A11 under the DBQuery variant confirmed live | Matches the confirmed variant (after GAP-007) |
| FND-A13 | Visual parity of header language selector, dropdowns, captcha, expired/denied pages | Matches baseline captures (after GAP-002) |

## 10. Implementation plan (batch FND, 2026-12-24)

Exact behaviour: [FND-implementation-appendix.md](FND-implementation-appendix.md) (its header lists how each GAP-FND item is settled).

- **Included (backend):** FND-01 (CORS, security headers, CL+TE check, JSON content-type check, host allow-list, is_from guard, error_log writes), FND-02 (getSession, ECDH/HKDF/AES-GCM envelope, session load/expiry, sealed replies), FND-03 (IamLive), FND-04 (getCaptcha), FND-05 (getLanguageStrings + mission resolution), FND-06 (GetCountry), FND-07 (GetCity), FND-08 (getReason).
- **Included (frontend logic, no markup):** mac_id, key exchange and envelope (WebCrypto), API wrappers for the 7 endpoints on the single axios client, referrer/country/language/mission resolution, bootstrap sequence, keep-alive, access-denied / session-expired detection and navigation (FND-09 logic).
- **Excluded / deferred:** FND page and header markup (session-expired, access-denied, language selector) until the React source arrives (DEC-019, GAP-002).
- **Approved deviations applied:** CHG-001, CHG-002 (DEC-020 key wrap), CHG-003, CHG-004, CHG-006, CHG-007 (DEC-018 in-memory store), CHG-009, CHG-022, CHG-023, CHG-032 (2026-12-26), CHG-035 (2026-12-26; per-IP limit on getSession). CHG-005 (rejected 2026-12-23) is superseded by CHG-035.
- **Decisions applied:** DEC-005 (local DBQuery semantics), DEC-008 (UTC), DEC-021 (typed numbers), DEC-022 (@napi-rs/canvas).
- **Dependencies:** express, mysql2, @napi-rs/canvas (listed in backend/package.json; not installed). Font file LiberationSerif-Bold.ttf at `modern-repo/backend/assets/fonts/` is still missing (GAP-026).
- **No DDL, no new columns.** Tables used as in §5.
- **Target layout:** backend `src/routes` (URL → controller), `src/controllers` (request/response shaping per endpoint), `src/services` (crypto, session, host/mission resolution, DB operations, captcha drawing, error log), `src/middleware` (CORS/headers, host allow-list, envelope). Frontend `src/api` (client, crypto, envelope, endpoint wrappers), `src/session` (state, bootstrap, keep-alive, referrer resolution).
- **Remaining blockers:** GAP-026 (font file) for captcha text rendering; GAP-005/006 for runtime verification only.
- Status lives in migration/progress.md; verification in migration/verification.md.

### Implementation record (2026-12-24)

Code written by `legacy-implementer` agents (backend and frontend in parallel); not compiled, run or connected. Status per feature in migration/progress.md (all IN_PROGRESS).

- Backend: `modern-repo/backend/src/` — middleware (cors, hostAllowList, readJsonBody, errorHandler), 7 controllers, services (phpCompat, crypto, clientIp, errorLog, reply, access, session, missionMaps, missionStore, language, lookups, captcha); font `backend/assets/fonts/LiberationSerif-Bold.ttf` (GAP-026 resolved).
- Frontend: `modern-repo/frontend/src/api/` (client, types, crypto, envelope, endpoints) and `src/session/` (state, events, macId, referrer, language, selection, bootstrap, useFormBootstrap, SessionGuard, SessionProvider). Bootstrap starts only when the form page calls `useFormBootstrap` (FORM UI, after GAP-002).
- Implementer choices within the evidence: routes accept every method (legacy never checks it); envelope check inside each controller's try (DB errors reach the endpoint catch as in legacy); no global JSON parser (legacy turns invalid JSON into an empty body); unreachable legacy branches not coded (getCaptcha "Unable to store captcha.", GetCountry partner/skill deny, getLanguageStrings code backfill); `::ffff:` IPv4 addresses normalised; SESSION_KEY_WRAP_SECRET must be 64 hex characters (DEC-020); body limit 100 kb (Express default, no legacy evidence).
- CHG-007 details: GetCity mismatch → "Please select a country."; getReason country mismatch → "Please select a country.", pair mismatch → "Please select a city."; mismatches not logged; IDs compared as exact strings; store filled on GetCountry success.
- Open for verification: approximations of PHP `parse_url`, float-to-string and `intval` on edge inputs; CL+TE 400 may be rejected earlier by Node's HTTP parser; captcha glyph metrics (52 px for GD size 39 at 96 dpi) and visual parity; unordered query results (GAP-FND-2/3); keep-alive registration (GAP-FND-5); browser↔backend crypto interop; CHG-007 after restart; the session_id written to error_log for validation/config/access/image logs (appendix does not say which value legacy passes; the verified session_id is used).

- **2026-12-24, CHG-027:** the is_from IP guard and `CFS_IS_FROM_ALLOWED_IPS` were removed from the target at the user's request; only the host allow-list applies. The legacy description above is kept as evidence. FND-A11 and FND-A11b no longer apply.
