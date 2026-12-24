# Project profile

This is the single source for scope, foundational choices, permissions, and adapter configuration. Store only non-sensitive metadata. Unset fields are unresolved, not implied defaults.

## Identity and scope

| Setting | Value |
|---|---|
| Template app ID | sample-app (starter metadata, superseded) |
| Confirmed app name / app ID | CFS / cfs (full product name UNCONFIRMED) |
| Project root | d:\react-node-projects\vfseu-cfs-aicode |
| Main PHP application path | legacy/CFS (deployed path per conn.php: /var/www/html/vfseu_mioot/…) |
| Main-project confirmation date/reference | 2026-12-23, user answer in session ("legacy/CFS") |
| Legacy revision / source snapshot | Unversioned drop (legacy/ is git-ignored). Snapshot 2026-12-23: SHA-256 over sorted per-file hashes of legacy/CFS *.php/*.js/*.html/*.json (excluding node_modules, flags) = 1557b043c73d4aa83194d0d06a7a2a78d3050a7262f7439cab6e75f7d3864245; legacy/globalAPIs/db/db_functions.php = 08485f3afb26fe0c565ba9dc5811e68ce796e837c9e9ddfe97dde37cd2ca8985 |
| Migration documentation path | migration/ |
| Modern target path | modern-repo/ |
| Consolidation model | Single legacy app: legacy/CFS (user, 2026-12-23) |

### Main application surface (shallow, setup-level)

- `legacy/CFS/index.html` + `legacy/CFS/assets/` — built SPA bundle (React; source not supplied, see GAP-002).
- `legacy/CFS/api/<Endpoint>/index.php` — 9 endpoint folders: GetCity, GetCountry, IamLive, formSubmission, getCaptcha, getLanguageStrings, getReason, getSession, pii-nlp. Shared: conn.php, cors.php, conParams.php (credentials — not read), commonFns.php, piiDetector.php, piiNlpClient.php, spokenNumberDetector.php.
- `legacy/CFS/pii-guard/server/` — Node PII-detection service (`app.js`), called by piiNlpClient.php at a loopback address. Part of the main app.
- Backup copies `*.php-30-11-2026` are not live code; dependency candidates only if referenced.

## Derived dependency boundaries

Populate from main-project include/require/autoload references, then confirm scope. Missing libraries are gaps; paths alone do not grant deep access.

| Dependency path | Main-app reference evidence | Relevant symbols/surface | Allowed depth | Confirmation reference |
|---|---|---|---|---|
| legacy/globalAPIs/db/db_functions.php | legacy/CFS/api/conn.php:5-9 (`$globalDb` path, included when the file exists; else local PDO + local DBQuery class at conn.php:11-49) | `Database::getInstance`, `getConnection`; `DBQuery` (query, queryMail, find, insert, update, delete, sanitise, rowCount) | Symbol-level for these symbols | CONFIRMED 2026-12-23, user answer in session |

No other include/require from legacy/CFS reaches globalAPIs. The other globalAPIs folders (BGRemover, FileUploads*, GraphMail, SMTPMail, SendEmailNofication, admin, cLogin, vLogin, corporate, forms, etc.) and the dated db_functions*.php copies are OUT OF SCOPE (user confirmed 2026-12-23) unless discovery finds a reference. External HTTP targets (partner console ticket API in commonFns.php `createPartnerConsoleTicket`; vfsglobal.com links) are integrations, not libraries — see GAP-003.

## Roles and UI

- Roles: customer only (anonymous, referred from the VFS Global site); no admin role (DEC-003, 2026-12-23).
- UI policy: preserve existing design, assets, wording, interactions, error states, and responsive behavior.
- Visual baseline locations/version: UNRECORDED; use synthetic or pre-sanitized captures only.
- Required business flows: FND (flows/FND-foundation.md) and FORM (flows/FORM-submission.md); no admin pages, no scheduled jobs (DEC-003, 2026-12-23).

## Foundational choices

Read the decision records rather than carrying choices from another project. Do not install a stack just because folders exist.

| Choice | Selected value | Decision date/reference |
|---|---|---|
| Frontend framework/language | React + Vite, TypeScript | DEC-001, DEC-016 (2026-12-23) |
| Backend framework/language | Node.js + Express, TypeScript | DEC-001, DEC-016 (2026-12-23) |
| Package manager/workspace | npm workspaces | DEC-001, 2026-12-23 (open-questions Q1) |
| Router/styling approach | react-router, axios, react-select; legacy CSS and assets ported as-is | DEC-017 (2026-12-23) |
| Database driver/procedure access | mysql2 (prepared statements); existing DB and procedures retained | DEC-001, 2026-12-23 (open-questions Q1) |
| Authentication/session representation | No login (customer only, DEC-003). Legacy server-side session in form_sessions: ECDH P-256 + HKDF + AES-128-GCM envelope, 30-minute fixed expiry; stored session key wrapped with a server secret (CHG-002, DEC-020); missions held in memory (CHG-007, DEC-018) | DEC-003, DEC-018, DEC-020, CHG-002 (2026-12-23) |
| Validation/email/payment libraries | Choose only when required by a discovered flow | |
| PII detection service | pii-guard merged into the Express backend (in-process) | DEC-002, 2026-12-23 |
| Test/check commands | `npm run typecheck` (backend and frontend workspaces, from modern-repo). No automated test suite yet. Each run needs a user request | RUN-002..006 (2026-12-24) |

## Database and PII

- Preserve existing tables and columns; no new tables, drops, renames, type/constraint changes. Necessary additive columns need an approved CHG record. Applying DDL requires separate authorization.
- Preserve existing stored procedures and their evidenced contracts. Reading definitions does not authorize executing them.
- DB inspection state: OFF / UNCONFIGURED. UAT is the suggested environment, not an approved destination. Setup never connects. Requested discovery may use active standing metadata approval once the validated adapter is ready. Secrets belong in the project's secret mechanism and never in this profile.
- Protected adapter path/version: UNCONFIGURED.
- Adapter operations/environment: UNCONFIGURED.
- Output policy: default redaction of unknown fields; allowlist non-sensitive metadata. Fully redact all credentials/passwords/tokens/OTPs/secrets. Protect aliases, nested JSON, free text, binaries, procedure source, stdout/stderr/errors. Partial masks require a documented need.
- Synthetic adapter validation reference/date: NOT_VALIDATED.
- Read-only/bounded-result enforcement and least-privilege credential confirmation: UNVERIFIED.
- Existing protected-helper compatibility notes: UNRECORDED. Do not replace or trust a helper solely by its name.

### UAT configuration worksheet (non-secret)

| Setting | Value |
|---|---|
| Intended environment | UAT; destination UNCONFIRMED |
| Engine/version | UNCONFIRMED |
| Connection profile / secret reference | UNCONFIGURED; reference only, no values or connection strings |
| Approved destination identity | UNCONFIRMED; adapter-enforced server/database binding, recorded as a non-secret alias |
| Adapter destination/read-only enforcement evidence | UNVERIFIED |
| Standing metadata approval status | BLOCKED: user approved read-only UAT metadata access 2026-12-24, but no validated protected adapter exists (UNCONFIGURED / NOT_VALIDATED). No connection made |
| Approval reference/date and approving user | 2026-12-24, user message in session: "approve read-only UAT DB metadata access" (project owner) |
| Approved project/database/adapter-policy version | UNCONFIRMED |
| Allowed metadata operations | Proposed: list tables, describe columns/indexes, retrieve procedure definitions/parameters; not yet authorized |
| Allowed object scope and purpose | Metadata (columns, types, keys, indexes) of form_sessions, error_log, allowed_networks, mission_country_map, country_list, city_map, city_list, reason_list, reason_list_map, language_master, language_map, language_strings, pii_language_script, tracking_link_map, request_master, ticket_api_log; purpose GAP-005, GAP-018. GAP-006, GAP-022 and GAP-FORM-2 need row/content reads, which this approval does not cover |
| Expiry / revocation conditions | Not stated by the user: treated as this request only, not standing |
| Row reads / arbitrary SQL / connectivity probes | EXCLUDED from standing metadata approval |
| Procedure execution / writes / DDL | EXCLUDED from inspection permission |

Keep this worksheet and the authorization row below consistent; discrepancies block access. No copied starter contains an active approval. Record sanitized DB evidence in the relevant flow note with object, destination alias, inspection time, approval reference, adapter policy version, and definition hash/version when available. Record unavailable freshness/version evidence explicitly.

## Execution permissions

Default: requested documentation and target-code writing only. No installs, builds, runtime checks, DB probes/queries, provider calls, schema application, or deployment without the applicable explicit request. Local synthetic/UAT only for approved runtime checks; never production.

| Action and exact scope | Environment | Authorized side effects | Human authorization reference/date | Conditions/expiry |
|---|---|---|---|---|

## Git conventions

Reuse the host project's convention if present. Starter suggestions: `discover/<app>/<slug>`, `implement/<app>/<slug>`, `chore/<slug>`, `fix/<slug>`; short-lived branches from the agreed base. Base/working branch: `uat` (user instruction 2026-12-23: "work in only uat not in main branch"). Do not commit to or push `main`. GitHub default branch to become `uat` (DEC-015; not yet applied). Conventional Commits with Why/What and optional Notes/Refs. Local commit never implies push.
