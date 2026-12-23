# Scope inventory

One compact inventory for confirmed pages, HTTP endpoints, callbacks, and jobs. Track supporting library files as dependencies instead of inflating endpoint counts. Breadth inventory of legacy/CFS, 2026-12-23. Flows: FND = shared foundation (flows/FND-foundation.md); FORM = form submission + PII checks (flows/FORM-submission.md). Base URL in bundle: UAT host + `/vfseu_mioot/forms/CFS/api/`; Content-Type JSON; request wrapper `_i` (likely encrypted, to be traced).

| Item ID | Kind | Path / URL + method / trigger | Role | Caller or scheduler evidence | Reachability | Feature/flow IDs | Source revision | Analysis status |
|---|---|---|---|---|---|---|---|---|
| PG-01 | PAGE | SPA route `/` (form) | customer | assets/index-*.js router | CANDIDATE | FND, FORM | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| PG-02 | PAGE | SPA route `/login` | customer | assets/index-*.js router | CANDIDATE | FND | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| PG-03 | PAGE | SPA route `/success` | customer | assets/index-*.js router | CANDIDATE | FORM | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| PG-04 | PAGE | SPA route `/session-expired` | customer | assets/index-*.js router | CANDIDATE | FND | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| PG-05 | PAGE | SPA route `/access-denied` | customer | assets/index-*.js router | CANDIDATE | FND | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| EP-01 | ENDPOINT | POST api/getSession/ | customer | bundle `getSession/` (client_pub, mac_id) | CONFIRMED | FND | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| EP-02 | ENDPOINT | POST api/getCaptcha/ | customer | bundle `getCaptcha/` | CONFIRMED | FND | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| EP-03 | ENDPOINT | POST api/IamLive/ | customer | bundle `IamLive/` | CONFIRMED | FND | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| EP-04 | ENDPOINT | POST api/getLanguageStrings/ | customer | bundle `getLanguageStrings/` | CONFIRMED | FND | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| EP-05 | ENDPOINT | POST api/GetCountry/ | customer | bundle `GetCountry/` | CONFIRMED | FND | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| EP-06 | ENDPOINT | POST api/GetCity/ | customer | bundle `GetCity/` (country_id, mission_id) | CONFIRMED | FND | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| EP-07 | ENDPOINT | POST api/getReason/ | customer | bundle `getReason/` (country_id, mission_id) | CONFIRMED | FND | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| EP-08 | ENDPOINT | POST api/formSubmission/ | customer | bundle `formSubmission/` | CONFIRMED | FORM | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| EP-09 | ENDPOINT | POST api/pii-nlp/ | customer | bundle `pii-nlp/` (field, text, language_code) | CONFIRMED | FORM | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| SV-01 | ENDPOINT | pii-guard POST /api/validate-pii (loopback :3001) | internal | api/piiNlpClient.php:38 | CONFIRMED | FORM | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| SV-02 | ENDPOINT | pii-guard GET /api/health | internal/ops | pii-guard/server/app.js:31; no caller found in CFS | UNCONFIRMED_EXTERNAL | FORM | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| SV-03 | ENDPOINT | pii-guard POST /api/contact | unknown | pii-guard/server/app.js:55; no caller found in CFS | UNCONFIRMED_EXTERNAL | FORM | legacy snapshot 2026-12-23 (project.md) | STATICALLY_DOCUMENTED (gaps) |
| JOB | JOB | None found at breadth level | — | no scheduler config in snapshot; see GAP-004 | — | — | legacy snapshot 2026-12-23 (project.md) | NOT_ANALYZED |

Kinds: PAGE, ENDPOINT, CALLBACK, JOB. Reachability: CANDIDATE, CONFIRMED, UNCONFIRMED_EXTERNAL, CONFIRMED_UNUSED_WITHIN_SCOPE. Analysis: NOT_ANALYZED, PARTIAL, STATICALLY_DOCUMENTED, BLOCKED. A missing internal caller does not establish safe removal.

## Reconciliation

- Pages/navigation -> UI requests -> endpoint handlers -> existing DB/procedures.
- External callbacks and direct URLs are accounted for separately from UI callers.
- Job code -> scheduler/ops confirmation -> side effects and cleanup.
- Each required item belongs to a flow; shared infrastructure is documented once and linked.
- Unresolved/out-of-scope items link to GAP records with examined scope and next evidence needed.
- Changes to the source baseline invalidate affected rows; no blanket full-coverage claim.
