# Changes from legacy

Proposals CHG-001..CHG-009 from flow FND (2026-12-23); none approved. Core logic and UI appearance remain the baseline. Use one record per proposed deviation; do not replace original legacy evidence with the new design. Explicit approval is required before affected implementation. DDL application and runtime side effects are separately authorized.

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

