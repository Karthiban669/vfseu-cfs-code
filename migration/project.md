# Project profile

This is the single source for scope, foundational choices, permissions, and adapter configuration. Store only non-sensitive metadata. Unset fields are unresolved, not implied defaults.

## Identity and scope

| Setting | Value |
|---|---|
| Template app ID | sample-app |
| Confirmed app name / app ID | UNCONFIRMED |
| Project root | UNCONFIRMED |
| Main PHP application path | UNCONFIRMED |
| Main-project confirmation date/reference | NOT_CONFIRMED |
| Legacy revision / source snapshot | UNRECORDED |
| Migration documentation path | migration/ |
| Modern target path | modern-repo/ |
| Consolidation model | UNDECIDED: single legacy app or explicitly agreed consolidation |

## Derived dependency boundaries

Populate from main-project include/require/autoload references, then confirm scope. Missing libraries are gaps; paths alone do not grant deep access.

| Dependency path | Main-app reference evidence | Relevant symbols/surface | Allowed depth | Confirmation reference |
|---|---|---|---|---|

## Roles and UI

- Initial role hypothesis: customer, admin. Actual permissions and any other roles: UNCONFIRMED.
- UI policy: preserve existing design, assets, wording, interactions, error states, and responsive behavior.
- Visual baseline locations/version: UNRECORDED; use synthetic or pre-sanitized captures only.
- Required business flows and excluded scope: UNCONFIRMED.

## Foundational choices

Read the decision records rather than carrying choices from another project. Do not install a stack just because folders exist.

| Choice | Selected value | Decision date/reference |
|---|---|---|
| Frontend framework/language | UNDECIDED | |
| Backend framework/language | UNDECIDED | |
| Package manager/workspace | UNDECIDED | |
| Router/styling approach | UNDECIDED; preserve legacy appearance | |
| Database driver/procedure access | UNDECIDED; existing DB and procedures retained | |
| Authentication/session representation | UNDECIDED; preserve evidenced semantics | |
| Validation/email/payment libraries | Choose only when required by a discovered flow | |
| Test/check commands | UNDECIDED; execution separately requested | |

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
| Standing metadata approval status | NOT_APPROVED |
| Approval reference/date and approving user | UNRECORDED |
| Approved project/database/adapter-policy version | UNCONFIRMED |
| Allowed metadata operations | Proposed: list tables, describe columns/indexes, retrieve procedure definitions/parameters; not yet authorized |
| Allowed object scope and purpose | UNCONFIRMED; relevant objects for requested migration discovery |
| Expiry / revocation conditions | UNCONFIRMED; never infer indefinite permission |
| Row reads / arbitrary SQL / connectivity probes | EXCLUDED from standing metadata approval |
| Procedure execution / writes / DDL | EXCLUDED from inspection permission |

Keep this worksheet and the authorization row below consistent; discrepancies block access. No copied starter contains an active approval. Record sanitized DB evidence in the relevant flow note with object, destination alias, inspection time, approval reference, adapter policy version, and definition hash/version when available. Record unavailable freshness/version evidence explicitly.

## Execution permissions

Default: requested documentation and target-code writing only. No installs, builds, runtime checks, DB probes/queries, provider calls, schema application, or deployment without the applicable explicit request. Local synthetic/UAT only for approved runtime checks; never production.

| Action and exact scope | Environment | Authorized side effects | Human authorization reference/date | Conditions/expiry |
|---|---|---|---|---|

## Git conventions

Reuse the host project's convention if present. Starter suggestions: `discover/<app>/<slug>`, `implement/<app>/<slug>`, `chore/<slug>`, `fix/<slug>`; short-lived branches from the agreed base. Base/stable branch: UNCONFIRMED. Conventional Commits with Why/What and optional Notes/Refs. Local commit never implies push.
