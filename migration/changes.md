# Changes from legacy

Proposals CHG-001..CHG-009 (flow FND) and CHG-010..CHG-021 (flow FORM), 2026-12-23. Decided 2026-12-23 (open-questions): 13 APPROVED, 6 REJECTED, 2 SUPERSEDED. CHG-022..025 approved 2026-12-24; CHG-026 approved 2026-12-24. FORM backend CHGs 011, 012, 013, 015, 016, 020, 021, 026 implemented 2026-12-24. Implementation status per record. Core logic and UI appearance remain the baseline. Use one record per proposed deviation; do not replace original legacy evidence with the new design. Explicit approval is required before affected implementation. DDL application and runtime side effects are separately authorized.

## Change record structure

Copy this structure only when a real proposal exists; it is not a pre-approved change.

```text
CHG ID:
Status: PROPOSED | APPROVED | REJECTED | IMPLEMENTED | VERIFIED | SUPERSEDED
Feature/flow IDs:
Legacy behavior:
Legacy evidence: file/line + source revision, or sanitized DB definition version
Exact proposed behavior:
Reason for change:
Alternatives and tradeoffs:
Impact: UI, endpoints/contracts, roles, procedures, tables/columns, jobs, integrations
Acceptance scenarios:
Human decision: approved/rejected, exact scope and conditions
Approval date and recognizable message/reference:
Implementation: affected files + commit when available
Verification: scenario IDs, actual outcomes/evidence, environment and date
Remaining gaps:
Supersedes/superseded by:
```

An agent recommendation, silence, a TODO, or a general request to implement does not approve a deviation. Implementation status does not imply runtime verification. Expanded behavior needs an amended proposal and explicit approval for that expansion.

## Proposed changes (flow FND)

```text
CHG ID: CHG-001
Status: IMPLEMENTED
Feature/flow IDs: FND
Legacy behavior: Commented DB credentials in db_functions.php:9-10; die() with PDO message on connect failure (:15-17)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: No credentials in target code; generic error to client, details to redacted log
Reason for change: Secret exposure and information leak (S1, S2)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Backend config/error handling only; no UI or contract change
Acceptance scenarios: to be added on approval
Human decision: Approved as proposed: no credentials in target code; on DB connection failure return a generic client error and log details only to a redacted server log. No UI or contract change.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/middleware/errorHandler.ts, src/services/errorLog.ts (code written 2026-12-24, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-002
Status: IMPLEMENTED
Feature/flow IDs: FND
Legacy behavior: AES session key stored in plaintext hex twice (encrypt_key, decrypt_key) with session_token (getSession:27-63)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Keep columns (no DDL); store a wrapped key or a single copy — exact form to be approved
Reason for change: DB readers can decrypt traffic and impersonate sessions (S3)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: form_sessions column contents; protocol unchanged for the browser
Acceptance scenarios: to be added on approval
Human decision: Approved: store the session key wrapped with a server-side key from the secret store; same form_sessions columns, no DDL, browser protocol unchanged. Use of decrypt_key (same wrapped value or empty) to be settled during implementation.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/services/crypto.ts (AES-256 single-block wrap, DEC-020), src/services/session.ts, src/config/env.ts (code written 2026-12-24, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-003
Status: IMPLEMENTED
Feature/flow IDs: FND
Legacy behavior: Captcha code from mt_rand (getCaptcha:89)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Use a CSPRNG (crypto.randomInt); same character set, length and image
Reason for change: Predictable captcha (S4)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: None visible
Acceptance scenarios: to be added on approval
Human decision: Approved as proposed: generate the captcha with crypto.randomInt; same character set, 6-character length and image style.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/services/captcha.ts (crypto.randomInt) (code written 2026-12-24, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-004
Status: IMPLEMENTED
Feature/flow IDs: FND
Legacy behavior: Disallowed Origin echoed in ACAO on the 403 (cors.php:45)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Omit ACAO for disallowed origins; same 403 body
Reason for change: Misleading CORS header (S6)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Response headers only
Acceptance scenarios: to be added on approval
Human decision: Approved as proposed: omit Access-Control-Allow-Origin for disallowed origins; same 403 body.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/middleware/cors.ts (code written 2026-12-24, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-005
Status: REJECTED
Feature/flow IDs: FND
Legacy behavior: getSession unthrottled (S5)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Per-IP rate limit on getSession; limits to be approved
Reason for change: Row-insert flooding
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: New 429 response branch; UI message needed
Acceptance scenarios: to be added on approval
Human decision: Rejected: no rate limit on getSession; keep legacy behaviour.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by: Superseded by CHG-035 (user re-decided 2026-12-26 after the read-only security scan)
```

```text
CHG ID: CHG-006
Status: IMPLEMENTED
Feature/flow IDs: FND
Legacy behavior: API base URL hard-coded to UAT in bundle (L27)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Base URL from build-time environment config
Reason for change: Environment portability (S10)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Frontend build config
Acceptance scenarios: to be added on approval
Human decision: Approved as proposed: API base URL from build-time environment config (e.g. VITE_API_BASE_URL per environment); same path shape.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/frontend src/api/client.ts, vite.config.ts, .env.example (code written 2026-12-24, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-007
Status: IMPLEMENTED
Feature/flow IDs: FND
Legacy behavior: GetCity/getReason accept any country_id/mission_id (S9)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Check IDs against the session's resolved mission maps
Reason for change: Data enumeration
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: New error branch; legacy-valid requests unchanged
Acceptance scenarios: to be added on approval
Human decision: Approved: GetCity/getReason check country_id/mission_id against the session's resolved mission maps; mismatch returns the existing 'Please select a country.' / 'Please select a city.' messages. Condition: no new column without a separate approval (legacy form_sessions does not store the resolved maps; the mechanism must be settled in implementation).
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/services/missionStore.ts (DEC-018), controllers getCountry.ts, getCity.ts, getReason.ts (code written 2026-12-24, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-008
Status: SUPERSEDED
Feature/flow IDs: FND
Legacy behavior: Global DBQuery swallows PDO errors; getSession returns success even if INSERT failed (S11)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Check INSERT/UPDATE results explicitly and return the existing error messages
Reason for change: Misleading success
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Error branches only; depends on GAP-007
Acceptance scenarios: to be added on approval
Human decision: Withdrawn by user: superseded by DEC-005 (local fallback DBQuery is live; failed writes already throw and return the generic error).
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-009
Status: IMPLEMENTED
Feature/flow IDs: FND
Legacy behavior: getRealIpAddr trusts CLIENT_IP/X-Forwarded-For (S8)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Trust proxy headers only from configured proxies
Reason for change: Spoofable IP in logs/sessions
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Logged ip_address values
Acceptance scenarios: to be added on approval
Human decision: Approved as proposed: trust proxy headers only from configured proxy addresses (Express trust proxy), otherwise the socket address, for every stored ip_address. Proxy list comes from deployment config.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/app.ts (trust proxy), src/services/clientIp.ts (code written 2026-12-24, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps:
Supersedes/superseded by:
```

## Proposed changes (flow FORM)

```text
CHG ID: CHG-010
Status: REJECTED
Feature/flow IDs: FORM
Legacy behavior: "Others" reasons require reason_other but the UI never renders that input, so they always fail (formSubmission:158-160; bundle De=!1)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Either render the reason_other input or drop the server rule — option to be chosen
Reason for change: Customers cannot use "Others" reasons (GAP-015)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: UI field and/or validation; request_master.subject
Acceptance scenarios: to be added on approval
Human decision: Rejected: keep legacy behaviour exactly (no reason_other input; server rule unchanged). DEC-004.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-011
Status: IMPLEMENTED
Feature/flow IDs: FORM
Legacy behavior: ticket_api_log.payload stores the partner access_key and the customer's names, email and query (commonFns.php:810-811, 907-919)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Redact access_key in the stored payload; minimise or mask PII in the log
Reason for change: Secret and PII exposure in logs
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: ticket_api_log contents only; partner call unchanged
Acceptance scenarios: to be added on approval
Human decision: Approved: in ticket_api_log.payload replace access_key with a redaction marker, mask first_name, last_name and email_id, and omit the query/query_message. Log row still written; partner call unchanged.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/controllers/formSubmission.ts, src/services/partnerTicket.ts (masks per DEC-027) (code written 2026-12-24, typecheck passed RUN-003; not run; uncommitted)
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-012
Status: IMPLEMENTED
Feature/flow IDs: FORM
Legacy behavior: Captcha never cleared or rotated server-side and no attempt limit (formSubmission:57-60)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Clear or rotate the code after each check; cap attempts per session
Reason for change: Captcha brute force
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: New error branch after the cap; UI message needed
Acceptance scenarios: to be added on approval
Human decision: Approved: clear form_sessions.captcha_code after every captcha check; after 5 failed captcha attempts in one session, end the session (existing session-expired reply/page). Conditions: attempt counter needs storage; no new column without separate approval. Note for implementation: the client reloads the captcha only after err_captcha_invalid, so a later validation/PII error after a correct captcha needs a reload too (confirm before implementing). AMENDED 2026-12-24 by user (implement-batch FORM): clear the stored captcha only after a WRONG captcha (a correct one stays valid until success); wrong attempts count toward the 5-attempt cap; no client change.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/services/captchaAttempts.ts (in-memory counter, DEC-028), src/services/session.ts, src/controllers/formSubmission.ts (code written 2026-12-24, typecheck passed RUN-003; not run; uncommitted)
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-013
Status: IMPLEMENTED
Feature/flow IDs: FORM
Legacy behavior: form_sessions.status set to 1 only after the partner call (up to 60 s), so concurrent submits can both pass (formSubmission:174-190, :372-383)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Mark the session as submitting atomically before the ticket call
Reason for change: Duplicate requests and tickets
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: form_sessions status values (no new column if an existing value can be used)
Acceptance scenarios: to be added on approval
Human decision: Approved: claim the session atomically (conditional UPDATE from status 0 to an in-progress value) before the INSERT/ticket call; concurrent losers get 'This session has already been submitted.'; on failure the status returns to 0. No DDL; the in-progress value must fit the existing status column (check type via GAP-005).
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/controllers/formSubmission.ts (status 0->2->1, reset to 0 on failure, DEC-028), src/config/db.ts (dbExecuteCount) (code written 2026-12-24, typecheck passed RUN-003; not run; uncommitted)
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-014
Status: SUPERSEDED
Feature/flow IDs: FORM
Legacy behavior: Under the global DBQuery a failed request_master INSERT is swallowed, then the ticket is still created and success returned (formSubmission:211-300)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Stop and return the generic error when the INSERT fails
Reason for change: Lost requests reported as success
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Error branch only; depends on GAP-007; related to CHG-008
Acceptance scenarios: to be added on approval
Human decision: Withdrawn by user: superseded by DEC-005 (local fallback DBQuery is live; a failed INSERT throws before the ticket call and returns the generic error).
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-015
Status: IMPLEMENTED
Feature/flow IDs: FORM
Legacy behavior: pii-guard binds all interfaces, allows every CORS origin, exposes unauthenticated /api/contact and error text on /api/health (app.js:10-12, :31-38, :55-103)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Bind to loopback, restrict CORS, remove or guard /api/contact, hide error text
Reason for change: Unauthenticated service exposure
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: pii-guard config and routes; SV-02/SV-03
Acceptance scenarios: to be added on approval
Human decision: Approved: with pii-guard merged into the backend (DEC-002) there is no separate port or CORS; drop /api/contact and /api/health (SV-02, SV-03). An ops health check without error details may be added separately.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/app.ts (no /api/contact or /api/health), src/services/pii/piiEngine.ts (in-process) (code written 2026-12-24, typecheck passed RUN-003; not run; uncommitted)
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-016
Status: IMPLEMENTED
Feature/flow IDs: FORM
Legacy behavior: pii-guard limit of 60/min per IP is shared by all users because PHP calls from one loopback address (app.js:14-19)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Key the limit per session or raise it; limits to be approved
Reason for change: Validation denied to everyone under load
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: pii-guard limiter
Acceptance scenarios: to be added on approval
Human decision: Approved: limit PII checks to 30 per minute per session (pii-nlp and the submit-time check); over the limit return the existing 'Unable to validate this field. Please try again later.' (types config).
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/services/pii/piiRateLimit.ts, src/services/pii/scanPii.ts, src/controllers/piiNlp.ts, src/controllers/formSubmission.ts (position per DEC-030) (code written 2026-12-24, typecheck passed RUN-003; not run; uncommitted)
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-017
Status: REJECTED
Feature/flow IDs: FORM
Legacy behavior: Partner ticket call has TLS verification off and follows redirects (commonFns.php:806-902)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Enable TLS verification; disable or limit redirects
Reason for change: Man-in-the-middle exposure of PII and access key
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Partner integration; needs a valid certificate chain
Acceptance scenarios: to be added on approval
Human decision: Rejected: keep legacy partner call settings (TLS verification off, redirects followed).
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by: Superseded by CHG-034 (user re-decided 2026-12-26 after the read-only security scan)
```

```text
CHG ID: CHG-018
Status: REJECTED
Feature/flow IDs: FORM
Legacy behavior: No retry or reconciliation for failed partner tickets; failures only logged
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Add a retry/reconciliation job for requests with ticket_id NULL
Reason for change: Lost tickets
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: New scheduled job (cron-setup); partner idempotency unknown (GAP-003)
Acceptance scenarios: to be added on approval
Human decision: Rejected for now: no ticket retry job until the partner contract and idempotency are known (GAP-003); may be re-proposed then.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-019
Status: REJECTED
Feature/flow IDs: FORM
Legacy behavior: Name rule `^[\p{L}]+(?:\s+[\p{L}]+)*$` rejects combining marks, so names in Devanagari/Tamil etc. with vowel signs fail; client strips the marks; English script gate rejects accented letters
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Allow \p{M} in names; review the English script gate
Reason for change: Valid names rejected or altered
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Validation rules client and server
Acceptance scenarios: to be added on approval
Human decision: Rejected: keep the legacy name rule and English script gate exactly (combining marks and accented letters rejected/stripped as today).
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-020
Status: IMPLEMENTED
Feature/flow IDs: FORM
Legacy behavior: No length limit on query_text / reason_other (GAP-019)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Add a documented maximum length client and server
Reason for change: Oversized input surfaces as "Unable to validate"
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: New validation message
Acceptance scenarios: to be added on approval
Human decision: Approved: query_text (and reason_other, if ever sent) limited to 2000 characters — textarea maxLength plus server check; new message key (e.g. err_query_length) with text and translations to be supplied in language_strings before go-live.
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/services/pii/scanPii.ts, src/controllers/piiNlp.ts, src/controllers/formSubmission.ts (2000 code points, err_query_length, DEC-029) (code written 2026-12-24, typecheck passed RUN-003; not run; uncommitted) pii-nlp length error adds field per DEC-032 (src/controllers/piiNlp.ts, RUN-005).
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-021
Status: IMPLEMENTED
Feature/flow IDs: FORM
Legacy behavior: formSubmission catches only Exception; TypeError from array-valued fields gives HTTP 500 (formSubmission:390-394)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Catch Throwable and validate field types; return the existing generic message
Reason for change: Unhandled errors
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Error branch only
Acceptance scenarios: to be added on approval
Human decision: Approved as proposed: validate field types and catch all errors in formSubmission, returning the existing 'Something went wrong. Please try again later.'
Approval date and recognizable message/reference: 2026-12-23, user answer in session (open-questions)
Implementation: modern-repo/backend src/controllers/formSubmission.ts, src/middleware/errorHandler.ts (code written 2026-12-24, typecheck passed RUN-003; not run; uncommitted)
Verification:
Remaining gaps:
Supersedes/superseded by:
```

## Changes approved during FND implementation

```text
CHG ID: CHG-022
Status: IMPLEMENTED
Feature/flow IDs: FND-04
Legacy behavior: Captcha text drawn with getCaptcha/monofont.ttf, which is Times New Roman Bold (Monotype/Microsoft licence, not redistributable); imagettftext size 39 (implementation appendix §9)
Legacy evidence: flows/FND-implementation-appendix.md, snapshot 2026-12-23
Exact proposed behavior: Draw the captcha with Liberation Serif Bold (SIL OFL, metrically compatible with Times New Roman); all other drawing parameters unchanged
Reason for change: The legacy font cannot be shipped in the new repo
Alternatives and tradeoffs: Licensed font installed by ops at runtime; defer captcha
Impact: Captcha glyph shapes differ slightly; same size, layout, colours and noise
Acceptance scenarios: Captcha image is 200x70 JPEG, 6 characters legible, same layout
Human decision: Approved by user 2026-12-24 (implement-batch FND, option "Liberation Serif Bold")
Approval date and recognizable message/reference: 2026-12-24, user answer in session (implement-batch FND)
Implementation: modern-repo/backend src/services/captcha.ts; assets/fonts/LiberationSerif-Bold.ttf (code written 2026-12-24, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps: Font file must be added to the repo (download not yet authorized) — GAP-026
Supersedes/superseded by:
```

```text
CHG ID: CHG-023
Status: IMPLEMENTED
Feature/flow IDs: FND (all responses)
Legacy behavior: json_encode failure on invalid UTF-8 gives an empty body or a sealed empty plaintext (appendix GAP-FND-10)
Legacy evidence: flows/FND-implementation-appendix.md, snapshot 2026-12-23
Exact proposed behavior: Node always encodes; the DB driver replaces invalid UTF-8 bytes with U+FFFD and the response carries the data
Reason for change: JSON encoding cannot fail in Node; reproducing the empty body has no business value
Alternatives and tradeoffs: Detect replacement characters and return an empty body
Impact: Only rows containing invalid UTF-8; no effect on valid data
Acceptance scenarios: Row with invalid bytes returns the data with U+FFFD
Human decision: Approved by user 2026-12-24 (implement-batch FND, option "Accept the Node behaviour")
Approval date and recognizable message/reference: 2026-12-24, user answer in session (implement-batch FND)
Implementation: modern-repo/no code needed (Node JSON encoding) (code written 2026-12-24, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps: None
Supersedes/superseded by:
```
```text
CHG ID: CHG-024
Status: IMPLEMENTED
Feature/flow IDs: FND (all endpoints)
Legacy behavior: Errors that escape the endpoint catch (TypeError from array-valued fields where PHP trim() is uncast; allowed_networks query failure) give HTTP 500 with an empty body (appendix §0, GAP-FND-6)
Legacy evidence: flows/FND-implementation-appendix.md, snapshot 2026-12-23
Exact proposed behavior: Send the generic JSON {status:0, message:"Something went wrong. Please try again later."} with HTTP 200 from the Express error handler; no error_log row (as legacy); details only in the redacted server log
Reason for change: Consistent generic error transport; no empty 500s
Alternatives and tradeoffs: Reproduce HTTP 500 with an empty body
Impact: Error transport for malformed requests only; valid requests unchanged
Acceptance scenarios: Array-valued country_id on GetCity returns the generic JSON, HTTP 200, no error_log row
Human decision: Approved by user 2026-12-24 (implement-batch FND review)
Approval date and recognizable message/reference: 2026-12-24, user answer in session (implement-batch FND)
Implementation: modern-repo/backend/src/middleware/errorHandler.ts; src/services/phpCompat.ts (code written, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps: None
Supersedes/superseded by:
```

```text
CHG ID: CHG-025
Status: IMPLEMENTED
Feature/flow IDs: FND client
Legacy behavior: Bundle logs console.error("<Name> Error:", error) with the full axios error (request config incl. session_id and sealed body); keep-alive timer not recorded as cleared on unmount
Legacy evidence: flows/FND-implementation-appendix.md, snapshot 2026-12-23
Exact proposed behavior: Log only the label and error message; clear the pending keep-alive debounce timer on unmount
Reason for change: No session identifiers or payloads in the browser console; tidy cleanup
Alternatives and tradeoffs: Log the full error object
Impact: Browser console output only; no visible UI or API change
Acceptance scenarios: Failed call logs '<label> <message>' with no request config
Human decision: Approved by user 2026-12-24 (implement-batch FND review)
Approval date and recognizable message/reference: 2026-12-24, user answer in session (implement-batch FND)
Implementation: modern-repo/frontend/src/api/envelope.ts; src/session/SessionGuard.tsx (code written, not compiled or run; uncommitted)
Verification: NOT_RUN
Remaining gaps: Exact legacy console labels unknown; endpoint names used
Supersedes/superseded by:
```
```text
CHG ID: CHG-026
Status: IMPLEMENTED
Feature/flow IDs: FORM-03
Legacy behavior: Partner ticket failures write libcurl error texts (e.g. timeout wording) to error_log and ticket_api_log; libcurl redirect/proxy handling
Legacy evidence: flows/FORM-implementation-appendix.md §2, GAP-FORM-5, snapshot 2026-12-23
Exact proposed behavior: Use Node's HTTP client error texts in those internal logs; redirect/proxy details follow Node's client; customer and partner-facing behaviour unchanged
Reason for change: libcurl texts cannot be reproduced byte-exact in Node
Alternatives and tradeoffs: Map Node errors onto libcurl-style texts
Impact: Internal log message wording only
Acceptance scenarios: Partner timeout writes an error_log 'ticket' row with Node wording; customer still gets success with the CFS id
Human decision: Approved by user 2026-12-24 (implement-batch FORM)
Approval date and recognizable message/reference: 2026-12-24, user answer in session (implement-batch FORM)
Implementation: modern-repo/backend src/services/partnerTicket.ts (node:https error texts), src/controllers/formSubmission.ts (code written 2026-12-24, typecheck passed RUN-003; not run; uncommitted)
Verification:
Remaining gaps: None
Supersedes/superseded by:
```

```
CHG ID: CHG-027
Status: IMPLEMENTED
Feature/flow IDs: FND-01, FND-05, FND-06
Legacy behavior: When payload is_from == 1 on a non-UAT, non-localhost host, getLanguageStrings and GetCountry allow the request only if the client IP is in CFS_IS_FROM_ALLOWED_IPS; otherwise they write an error_log 'access' row and send the sealed access_denied reply
Legacy evidence: flows/FND-implementation-appendix.md §3 (commonFns.php:56, :63-79, :85-107), flows/FND-foundation.md FND-A11, snapshot 2026-12-23
Exact proposed behavior: Remove the is_from IP guard and the CFS_IS_FROM_ALLOWED_IPS setting. Both endpoints accept is_from=1 from any client IP. The host allow-list (Origin/Referer against allowed_networks) and every other check stay unchanged. The frontend still sends is_from; the backend ignores it for access
Reason for change: User decision: the origin check is enough
Alternatives and tradeoffs: Keep the guard with an IP list from deployment config. Removing it means any client from an allowed origin can use the ?referrer= override outside UAT
Impact: Access control on getLanguageStrings and GetCountry; no more 'is_from used from a non-allowed IP' error_log rows; acceptance scenarios FND-A11 and FND-A11b no longer apply
Acceptance scenarios: is_from=1 on a non-UAT host from any IP with an allowed origin gets the normal reply; a disallowed origin is still refused by the host allow-list
Human decision: Approved by user 2026-12-24 ("CFS_IS_FROM_ALLOWED_IPS remove this ip check only origin check is enough")
Approval date and recognizable message/reference: 2026-12-24, user message in session after commit 62818a2
Implementation: modern-repo/backend src/services/access.ts (guardIsFrom removed), src/services/clientIp.ts (cfsClientIp and public-IP helpers removed), src/controllers/getCountry.ts, src/controllers/getLanguageStrings.ts, src/config/env.ts, .env.example (typecheck passed RUN-004; not run)
Verification:
Remaining gaps: None
Supersedes/superseded by:
```

```
CHG ID: CHG-028
Status: IMPLEMENTED
Feature/flow IDs: FORM-04
Legacy behavior: Per-language allowed-text patterns from pii_language_script.allowed_regex run in PHP PCRE, whose backtrack limit stops a catastrophic pattern quickly; a pattern that fails to compile takes the invalid-regex branch (blocked, language_script)
Legacy evidence: flows/FORM-implementation-appendix.md §6 and GAP-FORM-2, snapshot 2026-12-23
Exact proposed behavior: Before use, refuse a DB pattern that contains a nested quantifier (a quantified group whose body itself contains a quantifier, e.g. (a+)+, (a*)*, (a|b+)*) and treat it exactly like the legacy invalid-regex branch (blocked, language_script). All other patterns run unchanged
Reason for change: Node's regex engine has no backtrack limit, so a bad DB pattern could stall the server (ReDoS)
Alternatives and tradeoffs: Review the DB values at UAT first; accept the risk. The check may refuse a safe pattern that has a nested quantifier, which then blocks that script until the pattern is rewritten
Impact: FORM-04 script gate only; behaviour unchanged for patterns without nested quantifiers
Acceptance scenarios: Synthetic pattern ([a-z]+)+ is refused and the field is blocked as language_script; synthetic pattern ^[\p{Latin}\s]+$ runs as before
Human decision: Approved by user 2026-12-24 ("Add a safety check")
Approval date and recognizable message/reference: 2026-12-24, user answer in session, open-questions Q4
Implementation: modern-repo/backend src/services/pii/pcre.ts (hasNestedQuantifier), src/services/pii/scanPii.ts (scriptGatePasses). Only quantifiers that can repeat (max > 1: *, +, {n,}, {n,m} with m > 1) count, on both the group and its body; ? and {0,1} are ignored, so (a+)? is allowed. Note: a pattern like ^\p{L}+(?:\s+\p{L}+)*$ IS refused under this rule (code written 2026-12-24, typecheck passed RUN-005; not run)
Verification:
Remaining gaps: GAP-FORM-2 (actual DB values) stays open; confirm no real pattern is refused once UAT access is approved
Supersedes/superseded by:
```

```
CHG ID: CHG-029
Status: IMPLEMENTED
Feature/flow IDs: FORM-04 (formSubmission scan and pii-nlp)
Legacy behavior: formatHighlights runs three fixed format patterns with @preg_match_all. PCRE stops a runaway match at its backtrack/match limit; preg_match_all then returns false and that pattern contributes no hits
Legacy evidence: flows/FORM-implementation-appendix.md §4f (pattern 3, :5-30), snapshot 2026-12-23; static code-quality review 2026-12-24
Exact proposed behavior: Run format pattern 3 (street address) with a time budget of 100 ms per scan, in a worker thread so it can be stopped. If the budget runs out, stop the match and treat the pattern as having no hits, the same result legacy gives when its limit is hit. The pattern text, patterns 1 and 2, and all other steps stay unchanged
Reason for change: Node's regex engine has no backtrack limit. A synthetic text such as "1 street a,b" followed by about 1,900 spaces and "!" makes pattern 3 try billions of paths and blocks every request on the server (ReDoS). The 2,000-character limit (CHG-020) and the 30-per-minute limit (CHG-016) do not prevent it
Alternatives and tradeoffs: (a) Rewrite pattern 3 into an equivalent form that cannot backtrack badly: no worker, but the regex text changes and needs a careful equivalence review. (b) Use a linear-time regex library (RE2): no lookaround support, so the custom word boundaries would need rewriting. (c) Accept the risk. The budget cannot reproduce PCRE's exact limit; an input that PCRE finishes within its limit but takes over 100 ms in Node would lose its hits (very unlikely for real text)
Impact: Format-hit detection for pattern 3 only; normal texts finish in well under 1 ms and are unaffected. Adds a small worker-thread cost per scan
Acceptance scenarios: The synthetic ReDoS text returns within about 100 ms with no pattern-3 hit and the server keeps answering other requests; the synthetic "12 Main Street, Springfield" still gives the same hit as before
Human decision: Approved by user 2026-12-24 ("approve CHG-029, CHG-030 and CHG-031"), exact scope as proposed above
Approval date and recognizable message/reference: 2026-12-24, user message in session after commit a1e84ca (static code-quality review)
Implementation: modern-repo/backend src/services/pii/budgetedRegex.ts (eval worker, 100 ms per job from worker ready, terminate + respawn on timeout), src/services/pii/scanPii.ts (formatHighlights/postProcess async; pattern 3 via BudgetedRegex; worker crash -> config result, DEC-006 fail-closed). Code written 2026-12-24, typecheck passed RUN-007; timing test NOT_RUN
Verification: RUN-008 PASSED 2026-12-24 (synthetic timing test: attack stopped at ~105 ms with no hits, normal address still flagged, main thread responsive). Endpoint-level and worker-crash paths not run
Remaining gaps: Worker-crash path untested. Fix 2026-12-24 (found by the unit tests, RUN-012): the worker was unref'd before its message listener re-referenced the port, so an idle worker kept the process alive (blocked clean shutdown; no effect while the server runs). Now referenced only while it has work. terminate() confirmed to stop a worker stuck in backtracking within 7 ms
Supersedes/superseded by:
```

```
CHG ID: CHG-030
Status: IMPLEMENTED
Feature/flow IDs: FND-02 (session expiry), all DB writes using NOW()
Legacy behavior: PHP and MySQL both run in UTC (ops fact, DEC-008); the connection does not set a time zone; created_on = NOW() and strtotime() agree only because both are UTC
Legacy evidence: decisions.md DEC-008; flows/FND-implementation-appendix.md §6 (session age check), snapshot 2026-12-23; static code-quality review 2026-12-24
Exact proposed behavior: Run SET time_zone = '+00:00' on every new mysql2 pool connection, so NOW() and DATETIME values are always UTC whatever the MySQL server's own zone is
Reason for change: mysql2's timezone option only converts JS Date values and does nothing with dateStrings. If the MySQL server's zone ever differs from UTC, every session would expire at once (zone west of UTC) or never (zone east of UTC)
Alternatives and tradeoffs: Keep relying on the ops fact (no code change; risk if a server is moved or reconfigured)
Impact: None while the MySQL server is in UTC (current fact). Protects session expiry and all stored timestamps if it is not
Acceptance scenarios: With a test MySQL session zone of -05:00, a new session is not reported as older than 30 minutes; with UTC, behaviour is identical to today
Human decision: Approved by user 2026-12-24 ("approve CHG-029, CHG-030 and CHG-031"), exact scope as proposed above
Approval date and recognizable message/reference: 2026-12-24, user message in session after commit a1e84ca (static code-quality review)
Implementation: modern-repo/backend src/config/db.ts (pool.pool 'connection' handler runs SET time_zone = '+00:00'; connection destroyed if it fails), .env.example comment. Code written 2026-12-24, typecheck passed RUN-007; not run against a DB
Verification:
Remaining gaps: None
Supersedes/superseded by:
```

```
CHG ID: CHG-031
Status: IMPLEMENTED
Feature/flow IDs: FND-01 (request pipeline, every endpoint)
Legacy behavior: $post = json_decode(file_get_contents('php://input'), true) ?: []. An unreadable body (too large for PHP, compressed, or invalid JSON) becomes [] and the endpoint still runs, normally ending in its own envelope or validation reply
Legacy evidence: flows/FND-implementation-appendix.md §0 step 8 (commonFns.php:312-315), snapshot 2026-12-23; FND-foundation.md lists the target's limit as an implementer choice without legacy evidence; static code-quality review 2026-12-24
Exact proposed behavior: Keep the current target behaviour: a body over 100 kb (HTTP 413 inside Express) or sent with a Content-Encoding (415) goes to the error handler and gets the generic {status:0, message:"Something went wrong. Please try again later."} reply (CHG-024 transport), without running the endpoint
Reason for change: Reading an unlimited or compressed body is a memory/decompression risk; real clients send small uncompressed JSON (the largest is a 2,000-character query)
Alternatives and tradeoffs: Restore legacy: treat an oversized or encoded body as [] and run the endpoint (keep a size cap but discard the body instead of failing). If this alternative is chosen, reject this CHG and fix the code to parity
Impact: Only malformed or abusive requests; legacy-valid requests are unchanged. The reply for those requests differs (generic error instead of the endpoint's own envelope-failure reply), and no error_log row is written for them
Acceptance scenarios: A 200 kb body to getSession returns the generic reply and runs no query; a normal getSession request is unchanged
Human decision: Approved by user 2026-12-24 ("approve CHG-029, CHG-030 and CHG-031"), exact scope as proposed above
Approval date and recognizable message/reference: 2026-12-24, user message in session after commit a1e84ca (static code-quality review)
Implementation: modern-repo/backend src/middleware/readJsonBody.ts (express.raw default 100 kb limit, inflate:false), src/middleware/errorHandler.ts (CHG-024 transport); behaviour already in code since the FND batch, approval recorded 2026-12-24
Verification:
Remaining gaps: None
Supersedes/superseded by:
```


```
CHG ID: CHG-032
Status: VERIFIED
Feature/flow IDs: FND-01 (request pipeline), platform health contract (DEC-037)
Legacy behavior: Legacy cors.php sets CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy and HSTS (on HTTPS) for every endpoint script. A path with no endpoint script is answered by the web server (Apache 404 page), not by the app. Legacy has no /health route (added by DEC-037)
Legacy evidence: flows/FND-implementation-appendix.md §1 (cors.php header order), snapshot 2026-12-23; target before this change: middleware/cors.ts set the headers only inside the endpoint pipeline, app.ts had no 404 handler (Express default HTML "Cannot <METHOD> <path>") and /health had no headers. Read-only security scan 2026-12-26, finding VULN-04 (migration/vulnerability-report.md, local only)
Exact proposed behavior: The same header set (middleware/cors.ts setSecurityHeaders, unchanged values) is also sent on GET /health and on every unmatched path. Unmatched paths (including wrong-case endpoint names) get HTTP 404, Content-Type application/json, body {"status":0,"message":"Not found."}, with no DB query. Endpoint answers, the CORS 403/415 answers and the /health body are unchanged
Reason for change: Missing headers on 404s and the default Express page are standard penetration-test findings (fingerprinting, PT-4/PT-5)
Alternatives and tradeoffs: Leave 404s to the web server or proxy (depends on server config not yet known); set the headers app-wide before CORS (would also change the CORS refusal answers, out of the requested scope)
Impact: Only requests to paths with no endpoint and the health check; the frontend never calls unknown paths. No DB, contract or UI change
Acceptance scenarios: /health returns 200 with its body and the headers; "/", "/nope", "<API_BASE_PATH>/unknown/" and "<API_BASE_PATH>/getsession/" return the JSON 404 with the headers, no X-Powered-By and no DB query; all endpoint tests unchanged
Human decision: Approved by user 2026-12-26 ("yes add the headers to 404 and health"), exact scope as above
Approval date and recognizable message/reference: 2026-12-26, user message in session after the read-only security scan
Implementation: modern-repo/backend src/middleware/cors.ts (setSecurityHeaders extracted, used by the pipeline), src/app.ts (/health sets the headers; JSON 404 handler before the error handler); tests in test/fnd.endpoints.test.ts
Verification: RUN-015 (5 new checks; 103/103 tests passed; typecheck clean)
Remaining gaps: Headers on the SPA pages themselves are set by the web server that serves the frontend (not yet configured; GAP-002)
Supersedes/superseded by:
```

```
CHG ID: CHG-033
Status: VERIFIED (Parts A and B); Part C PROPOSED
Feature/flow IDs: FORM-01, FORM-02, FORM-03 (formSubmission)
Legacy behavior: (1) country_name, city_name and reason_name are read from the client (XSSFilter only) and used for request_master.country_name / city_name / category_name and for the ticket's Country Name / City Name / Category Name and ticket_subject; the DB name is used only when the client value is empty ("?:" fallback). request_master.subject is the client reason_name with no DB fallback (GAP-022). (2) mission_id is taken from the client when not empty and is never checked against city_map; it then selects mission_name, the reason map and the partner map (mission_country_map: ticket_url, access_key). (3) ticket_subject is sent to the partner without HTML encoding (only XSSFilter, which keeps " and &); query_message is encoded
Legacy evidence: flows/FORM-implementation-appendix.md §1.3 (:14-34 inputs), §1.6 steps 1-5 (:92-149, "The client value wins and is not checked against city_map"), §1.10 INSERT columns 13/15/21 and subject, §1.11 (:302-370 ticket); gaps.md GAP-022; target formSubmission.ts:75-83, 167, 234-236, 264, 272; read-only security scan 2026-12-26, finding VULN-03 (migration/vulnerability-report.md, local only)
Exact proposed behavior:
  Part A (names from the DB). Stored and sent names come only from the validated rows: country.country_name, city.city_name, reason.reason_name. The client country_name, city_name and reason_name are ignored. request_master.subject becomes isOthers ? "Other - " + reasonOther : reason.reason_name (closes GAP-022). Others text (reason_other) stays the user's text, as today.
  Part B (mission must match the city). When the client sends a non-empty mission_id, the city lookup also requires cm.mission_id = :mission_id (same statement plus that condition); no matching row gives the existing "Invalid city." reply. An empty mission_id keeps the legacy fallback to the city's mission. No new message, no session-store (CHG-007) check, so a backend restart does not affect submits.
  Part C (optional; needs the partner's answer first). HTML-encode ticket_subject (htmlspecialchars, as query_message) before sending. Only safe if the partner console does not encode it again, otherwise users of the console would see "&amp;"; recommended: approve A and B now, and C only after the partner confirms how ticket_subject is displayed.
Reason for change: A direct API client can store and send names that differ from the validated ids (spoofed tickets) and route a ticket to the partner of a mission that does not serve the chosen city; a " or & in ticket_subject reaches the partner console unencoded
Alternatives and tradeoffs: Keep legacy (accepted risk, VULN-03 stays open); apply only Part B (routing) and keep client names; check the mission against the CHG-007 session store instead (refuses valid submits after a restart or on another instance)
Impact: For the real frontend, which sends the names and mission it received from GetCountry/GetCity/getReason, stored and sent values stay the same, except names containing ' ( ) < > (for example an apostrophe in a country name): XSSFilter removes those characters from client names today, while DB names keep them, so request_master and the ticket would now show the name exactly as in the DB. request_master.subject is never empty for a non-Others reason any more. A direct API call with a mismatched mission now gets "Invalid city." instead of a ticket. No DB, DDL, UI text or frontend change. Test FORM-A20 (client country_name "0") and the fake-DB endpoint tests change with it
Acceptance scenarios: A client reason_name "Refund approved" with reason id 40 stores and sends "Visa status" (subject, category_name, ticket_subject); client country_name / city_name are ignored in the same way; mission_id of another city's mission gives "Invalid city." with no INSERT and no partner call; empty mission_id still uses the city's mission; Others keeps "Other - <text>"; all other endpoint tests unchanged. Part C only: a reason name with " and & is sent encoded
Human decision: Parts A and B approved by user 2026-12-26 ("approve the names-from-DB and mission-check parts of CHG-033"), exact scope as written; Part C not approved (waits for the partner)
Approval date and recognizable message/reference: 2026-12-26, user message in session after the CHG-033 draft
Implementation: Parts A and B in modern-repo/backend src/controllers/formSubmission.ts (client country_name/city_name/reason_name no longer read; names and subject from the validated rows; city lookup adds cm.mission_id = :mission_id when the client sends a mission); test/helpers/fakeDb.ts (city check honours the mission); tests in test/form.endpoints.test.ts
Verification: RUN-016 (5 new checks; 108/108 tests passed; typecheck clean)
Remaining gaps: Part C waits for the partner's answer on how ticket_subject is rendered
Supersedes/superseded by:
```

```
CHG ID: CHG-034
Status: VERIFIED
Feature/flow IDs: FORM-03 (partner ticket call)
Legacy behavior: The partner call (commonFns.php:806-902) has TLS certificate verification off and follows redirects (libcurl), resending the POST body (applicant name, e-mail, query and the partner access_key) on 307/308 to any host and scheme. Kept in the target by the CHG-017 rejection (partnerTicket.ts:55, 63-89)
Legacy evidence: flows/FORM-submission.md and FORM-implementation-appendix.md §2e, snapshot 2026-12-23; CHG-017; read-only security scan 2026-12-26, finding VULN-01 (High, 7.4; migration/vulnerability-report.md, local only)
Exact proposed behavior: (1) Certificates are verified by default. A new setting PARTNER_TLS_VERIFY turns verification off for one environment only when set to "false"; empty or "true" means on; any other value stops the backend at startup. (2) Redirects are followed only when the target is https and on the same host and port as the current URL; then the libcurl method rules stay (301/302/303 → GET without body, 307/308 keep the POST). Any other redirect is not followed: the call fails with "Redirect to another host or to http refused.", which follows the existing ticket-failure path (ticket_api_log row, error_log 'ticket', request kept, customer still sees success with the CFS ticket id). The initial URL scheme from mission_country_map.ticket_url is unchanged (no scheme still means http, as legacy)
Reason for change: Interception of applicant PII and the partner access key; redirects could move them to another host or to plain http
Alternatives and tradeoffs: Verify with no switch (partner tickets stop if the partner certificate is bad); fix redirects only (interception risk stays); keep legacy (CHG-017)
Impact: If the partner certificate is invalid or not publicly trusted, partner tickets fail (request stored, error logged) until PARTNER_TLS_VERIFY=false is set for that environment or the partner fixes it. New optional setting in Parameter Store. No DB, UI or response change
Acceptance scenarios: Default setting verifies certificates; PARTNER_TLS_VERIFY=false disables it; an invalid value stops startup; a redirect to another host, or to http on the same host, is not followed, the second host receives nothing, error_log gets the 'ticket' row and the customer gets the usual success reply; a normal call is unchanged
Human decision: Approved by user 2026-12-26 (AskUserQuestion: CHG-017 → "Verify, with off switch (Recommended)")
Approval date and recognizable message/reference: 2026-12-26, user answer in session after "set out CHG-017 and CHG-005 again"
Implementation: modern-repo/backend src/config/env.ts (PARTNER_TLS_VERIFY), src/services/partnerTicket.ts (rejectUnauthorized from the setting; redirectAllowed: https and same host/port only, else REDIRECT_REFUSED through the existing failure path), .env.example; tests in test/securityLimits.test.ts with a redirecting partner stub (test/helpers/harness.ts)
Verification: RUN-017 (116/116 tests passed; typecheck clean)
Remaining gaps: Whether the partner certificate is publicly trusted (person check before UAT)
Supersedes/superseded by: Supersedes CHG-017
```

```
CHG ID: CHG-035
Status: VERIFIED
Feature/flow IDs: FND-02 (getSession), FORM-01 (formSubmission), FORM-04 (pii-nlp and submit-time PII scans)
Legacy behavior: No per-client limit on any endpoint. getSession is unthrottled (CHG-005 rejected); the only limits are per session (CHG-016: 30 PII checks per minute; CHG-012: 5 wrong captchas), and a new session costs one request
Legacy evidence: flows/FND-foundation.md (S5), CHG-005, CHG-016; read-only security scan 2026-12-26, finding VULN-02 (Medium, 5.3; migration/vulnerability-report.md, local only)
Exact proposed behavior: Per client IP (clientIp(), i.e. X-Forwarded-For only through TRUSTED_PROXIES, CHG-009), in memory per backend process, fixed one-minute windows: getSession 30 per minute, checked before any key generation or DB write; refused → the existing plaintext {"status":0,"message":"Unable to start session."}. formSubmission 10 per minute, counted for every request after the envelope is verified; refused → the existing sealed generic reply {"status":0,"message":"Something went wrong. Please try again later."}. PII checks 120 per minute, counted together with the CHG-016 per-session counter for every check that reaches the detector (pii-nlp and submit-time scans); refused → the existing config block "Unable to validate this field. Please try again later.". The first refusal per IP, limit and minute writes one error_log row ('rate_limit'); later refusals in the same minute write none. Exception: when the PII limit refuses a submit-time scan, formSubmission still writes its usual 'pii' row for that submission (bounded by the formSubmission limit of 10 per minute)
Reason for change: Session minting resets every per-session limit, so one client can load the CPU (NER), grow form_sessions and spam partner tickets
Alternatives and tradeoffs: getSession only; keep legacy (CHG-005)
Impact: Clients over the limit get existing failure messages; no UI text or DB change. Counters are per process and lost on restart. Requires TRUSTED_PROXIES to be set correctly in every deployed environment, otherwise all users share the proxy's address and reach the limits together
Acceptance scenarios: The 31st getSession from one IP in a minute gets "Unable to start session." with no row inserted; another IP is unaffected; the 11th formSubmission gets the generic reply without validation, INSERT or partner call; the 121st PII check gets the config block; one error_log row per IP, endpoint and minute; all other tests unchanged
Human decision: Approved by user 2026-12-26 (AskUserQuestion: CHG-005 → "Limit 3 endpoints (Recommended)")
Approval date and recognizable message/reference: 2026-12-26, user answer in session after "set out CHG-017 and CHG-005 again"
Implementation: modern-repo/backend src/services/ipRateLimit.ts (limits 30/10/120 per minute, first refusal logged once), src/controllers/getSession.ts, src/controllers/formSubmission.ts, src/controllers/piiNlp.ts, src/services/pii/scanPii.ts (IP count before the CHG-016 session count), .env.example (TRUSTED_PROXIES note); tests in test/securityLimits.test.ts (test env trusts loopback for X-Forwarded-For)
Verification: RUN-017 (116/116 tests passed; typecheck clean)
Remaining gaps: TRUSTED_PROXIES values per environment (platform); limit values are fixed in code
Supersedes/superseded by: Supersedes CHG-005
```
