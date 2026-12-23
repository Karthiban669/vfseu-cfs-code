# Changes from legacy

Proposals CHG-001..CHG-009 (flow FND) and CHG-010..CHG-021 (flow FORM), 2026-12-23; none approved. Core logic and UI appearance remain the baseline. Use one record per proposed deviation; do not replace original legacy evidence with the new design. Explicit approval is required before affected implementation. DDL application and runtime side effects are separately authorized.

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
Status: PROPOSED
Feature/flow IDs: FND
Legacy behavior: Commented DB credentials in db_functions.php:9-10; die() with PDO message on connect failure (:15-17)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: No credentials in target code; generic error to client, details to redacted log
Reason for change: Secret exposure and information leak (S1, S2)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Backend config/error handling only; no UI or contract change
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-002
Status: PROPOSED
Feature/flow IDs: FND
Legacy behavior: AES session key stored in plaintext hex twice (encrypt_key, decrypt_key) with session_token (getSession:27-63)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Keep columns (no DDL); store a wrapped key or a single copy — exact form to be approved
Reason for change: DB readers can decrypt traffic and impersonate sessions (S3)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: form_sessions column contents; protocol unchanged for the browser
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-003
Status: PROPOSED
Feature/flow IDs: FND
Legacy behavior: Captcha code from mt_rand (getCaptcha:89)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Use a CSPRNG (crypto.randomInt); same character set, length and image
Reason for change: Predictable captcha (S4)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: None visible
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-004
Status: PROPOSED
Feature/flow IDs: FND
Legacy behavior: Disallowed Origin echoed in ACAO on the 403 (cors.php:45)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Omit ACAO for disallowed origins; same 403 body
Reason for change: Misleading CORS header (S6)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Response headers only
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-005
Status: PROPOSED
Feature/flow IDs: FND
Legacy behavior: getSession unthrottled (S5)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Per-IP rate limit on getSession; limits to be approved
Reason for change: Row-insert flooding
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: New 429 response branch; UI message needed
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-006
Status: PROPOSED
Feature/flow IDs: FND
Legacy behavior: API base URL hard-coded to UAT in bundle (L27)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Base URL from build-time environment config
Reason for change: Environment portability (S10)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Frontend build config
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-007
Status: PROPOSED
Feature/flow IDs: FND
Legacy behavior: GetCity/getReason accept any country_id/mission_id (S9)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Check IDs against the session's resolved mission maps
Reason for change: Data enumeration
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: New error branch; legacy-valid requests unchanged
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-008
Status: PROPOSED
Feature/flow IDs: FND
Legacy behavior: Global DBQuery swallows PDO errors; getSession returns success even if INSERT failed (S11)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Check INSERT/UPDATE results explicitly and return the existing error messages
Reason for change: Misleading success
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Error branches only; depends on GAP-007
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-009
Status: PROPOSED
Feature/flow IDs: FND
Legacy behavior: getRealIpAddr trusts CLIENT_IP/X-Forwarded-For (S8)
Legacy evidence: see flows/FND-foundation.md, snapshot 2026-12-23
Exact proposed behavior: Trust proxy headers only from configured proxies
Reason for change: Spoofable IP in logs/sessions
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Logged ip_address values
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

## Proposed changes (flow FORM)

```text
CHG ID: CHG-010
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: "Others" reasons require reason_other but the UI never renders that input, so they always fail (formSubmission:158-160; bundle De=!1)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Either render the reason_other input or drop the server rule — option to be chosen
Reason for change: Customers cannot use "Others" reasons (GAP-015)
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: UI field and/or validation; request_master.subject
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-011
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: ticket_api_log.payload stores the partner access_key and the customer's names, email and query (commonFns.php:810-811, 907-919)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Redact access_key in the stored payload; minimise or mask PII in the log
Reason for change: Secret and PII exposure in logs
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: ticket_api_log contents only; partner call unchanged
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-012
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: Captcha never cleared or rotated server-side and no attempt limit (formSubmission:57-60)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Clear or rotate the code after each check; cap attempts per session
Reason for change: Captcha brute force
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: New error branch after the cap; UI message needed
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-013
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: form_sessions.status set to 1 only after the partner call (up to 60 s), so concurrent submits can both pass (formSubmission:174-190, :372-383)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Mark the session as submitting atomically before the ticket call
Reason for change: Duplicate requests and tickets
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: form_sessions status values (no new column if an existing value can be used)
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-014
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: Under the global DBQuery a failed request_master INSERT is swallowed, then the ticket is still created and success returned (formSubmission:211-300)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Stop and return the generic error when the INSERT fails
Reason for change: Lost requests reported as success
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Error branch only; depends on GAP-007; related to CHG-008
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-015
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: pii-guard binds all interfaces, allows every CORS origin, exposes unauthenticated /api/contact and error text on /api/health (app.js:10-12, :31-38, :55-103)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Bind to loopback, restrict CORS, remove or guard /api/contact, hide error text
Reason for change: Unauthenticated service exposure
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: pii-guard config and routes; SV-02/SV-03
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-016
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: pii-guard limit of 60/min per IP is shared by all users because PHP calls from one loopback address (app.js:14-19)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Key the limit per session or raise it; limits to be approved
Reason for change: Validation denied to everyone under load
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: pii-guard limiter
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-017
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: Partner ticket call has TLS verification off and follows redirects (commonFns.php:806-902)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Enable TLS verification; disable or limit redirects
Reason for change: Man-in-the-middle exposure of PII and access key
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Partner integration; needs a valid certificate chain
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-018
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: No retry or reconciliation for failed partner tickets; failures only logged
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Add a retry/reconciliation job for requests with ticket_id NULL
Reason for change: Lost tickets
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: New scheduled job (cron-setup); partner idempotency unknown (GAP-003)
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-019
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: Name rule `^[\p{L}]+(?:\s+[\p{L}]+)*$` rejects combining marks, so names in Devanagari/Tamil etc. with vowel signs fail; client strips the marks; English script gate rejects accented letters
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Allow \p{M} in names; review the English script gate
Reason for change: Valid names rejected or altered
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Validation rules client and server
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-020
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: No length limit on query_text / reason_other (GAP-019)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Add a documented maximum length client and server
Reason for change: Oversized input surfaces as "Unable to validate"
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: New validation message
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

```text
CHG ID: CHG-021
Status: PROPOSED
Feature/flow IDs: FORM
Legacy behavior: formSubmission catches only Exception; TypeError from array-valued fields gives HTTP 500 (formSubmission:390-394)
Legacy evidence: see flows/FORM-submission.md, snapshot 2026-12-23
Exact proposed behavior: Catch Throwable and validate field types; return the existing generic message
Reason for change: Unhandled errors
Alternatives and tradeoffs: keep legacy behavior unchanged
Impact: Error branch only
Acceptance scenarios: to be added on approval
Human decision: PENDING
Approval date and recognizable message/reference:
Implementation:
Verification:
Remaining gaps:
Supersedes/superseded by:
```

