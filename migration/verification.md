# Verification evidence

Static checks only so far (install + typecheck, 2026-12-24); no runtime scenario has run. Plans are not results. Use approved local synthetic or staging/UAT environments; never production. No real PII or credentials in evidence, captures, logs, or fixtures.

## Planned scenarios

| Scenario ID | Feature/CHG IDs | Preconditions / role | Synthetic data | Actions | Expected UI/request/response/state | Side effects / provider controls | Cleanup | Authorization reference |
|---|---|---|---|---|---|---|---|---|

## Actual runs

| Run ID / date | Environment + source/target revisions | Scenario ID | Actions actually executed | Sanitized actual result | Outcome | Evidence location | Cleanup outcome | Untested scope / blockers |
|---|---|---|---|---|---|---|---|---|
| RUN-001 / 2026-12-24 | Local dev machine (Node 24.14.0, npm 11.7.0); target uat e9de864 + crypto.ts type fix | STATIC-INSTALL | `npm install` in modern-repo (workspaces) | 278 packages added; npm audit reports 7 vulnerabilities (1 critical vite, 4 high: @huggingface/transformers via sharp, react-router, sharp, tar; 2 moderate esbuild, react-router-dom); all fixes need major upgrades except tar | PASSED (install) | Terminal output in session | None | Vulnerability upgrades not applied (decision pending) |
| RUN-002 / 2026-12-24 | Same | STATIC-TYPECHECK | `npm run typecheck` backend and frontend (TypeScript 5.9.3) | Backend: no errors. Frontend: 1 error TS2769 in src/api/crypto.ts (Uint8Array vs BufferSource under TS 5.7+); fixed by typing base64ToBytes as Uint8Array<ArrayBuffer> (no runtime change); re-run: no errors | PASSED after fix | Terminal output in session | tsconfig.tsbuildinfo added to .gitignore | Build, runtime, DB, crypto interop and acceptance scenarios NOT_RUN |
| RUN-003 / 2026-12-24 | Same machine; target uat 6c91e55 + uncommitted FORM backend | STATIC-TYPECHECK | `npm run typecheck` backend and frontend (TypeScript 5.9.3), run twice (after implementer, after restoring load-before-listen) | Backend: no errors. Frontend: no errors | PASSED | Terminal output in session | None | Build, server start, model load, DB, partner call, PII detection parity and acceptance scenarios NOT_RUN |
| RUN-004 / 2026-12-24 | Same machine; target uat 62818a2 + CHG-027 edits | STATIC-TYPECHECK | `npm run typecheck` backend after removing the is_from IP guard | No errors | PASSED | Terminal output in session | None | Runtime check of getLanguageStrings/GetCountry with is_from=1 NOT_RUN |
| RUN-005 / 2026-12-24 | Same machine; target uat dcfae5d + DEC-032/CHG-028 edits | STATIC-TYPECHECK | `npm run typecheck` backend | No errors | PASSED | Terminal output in session | None | hasNestedQuantifier behaviour on sample patterns and on the real DB patterns (GAP-FORM-2) NOT_RUN |
| RUN-006 / 2026-12-24 | Same machine; target uat a7dcfd1 (clean) | STATIC-TYPECHECK | `npm run typecheck` backend and frontend | Backend: no errors. Frontend: no errors | PASSED | Terminal output in session | None | Build, runtime, DB, model, partner and acceptance scenarios NOT_RUN |
| RUN-007 / 2026-12-24 | Same machine; target uat a1e84ca + CHG-029/030/031 edits | STATIC-TYPECHECK | `npm run typecheck` backend | No errors | PASSED | Terminal output in session | None | CHG-029 synthetic timing test (ReDoS text, normal address hit), worker crash path and CHG-030 against a DB NOT_RUN |

Outcomes: PASSED, FAILED, BLOCKED. Missing coverage stays NOT_RUN in progress. For appearance, compare agreed baseline layout/assets/messages/states and representative viewport sizes. For behavior, include success, failures, permissions, state transitions, procedure effects, callbacks/jobs, and approved changes as relevant.

Privacy scenarios use distinctive synthetic values to check logs/errors/URLs/telemetry and unauthorized responses. Required personal fields in an authorized feature response are evaluated against its approved contract. Captures must use synthetic or already protected data before emission. An application test does not independently validate a database adapter's masking policy.
