# Migration progress

Discovery started 2026-12-23 (flows FND, FORM). This is the single implementation-status tracker. Verification evidence lives in `verification.md`; flow notes contain behavior and evidence, not duplicate status tables.

| Batch/flow | Feature ID | Scope acceptance reference | Discovery status | Implementation status | Verification status | Target files | GAP/CHG IDs | Latest evidence revision | Next action |
|---|---|---|---|---|---|---|---|---|---|
| 2026-12-23 | FND | Static discovery of shared foundation (9 features) | GAP-005..014 open; CHG-001..009 proposed, none approved | User chose "Foundation first" | FORM (formSubmission + PII checks) |
| 2026-12-23 | FORM | Static discovery of form submission, PII checks, pii-guard, success page (7 features) | GAP-015..025 open, GAP-012 resolved; CHG-010..021 proposed, none approved | User asked to discover formSubmission next | Choose target stack; then implementation planning |
| 2026-12-23 | SCAFFOLD | modern-repo skeleton: npm workspaces, frontend (Vite/React/TS, router with legacy routes, axios client, legacy CSS/images/flags), backend (Express/TS, env, mysql2 pool, error handler, /health, empty API router). No feature implemented | Nothing installed, built or run | User asked to scaffold | Implement FND (implement-batch) |
| FND | FND-01 (Request plumbing) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-007, GAP-010; CHG-001, CHG-004 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-02 (Session + encryption) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-005, GAP-007, GAP-008; CHG-002, CHG-005, CHG-008, CHG-009 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-03 (IamLive keep-alive) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-008 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-04 (Captcha issue) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-012; CHG-003 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-05 (Language/mission resolution) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-005, GAP-006 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-06 (Country list) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-005, GAP-006, GAP-011 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-07 (City list) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-005; CHG-007 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-08 (Reason list) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-005; CHG-007 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-09 (Client access/expiry routing) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-002, GAP-014; CHG-006 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FORM | FORM-01 (Form fields + validation) | flows/FORM-submission.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-015, GAP-019, GAP-020; CHG-010, CHG-019, CHG-020 | snapshot 2026-12-23 | Choose stack; decide CHG-010; resolve gaps |
| FORM | FORM-02 (Submission + persistence) | flows/FORM-submission.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-007, GAP-018, GAP-022; CHG-013, CHG-014, CHG-021 | snapshot 2026-12-23 | Choose stack; decide CHG-010; resolve gaps |
| FORM | FORM-03 (Partner console ticket) | flows/FORM-submission.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-003; CHG-011, CHG-017, CHG-018 | snapshot 2026-12-23 | Choose stack; decide CHG-010; resolve gaps |
| FORM | FORM-04 (Server PII check) | flows/FORM-submission.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-017, GAP-023; CHG-012 | snapshot 2026-12-23 | Choose stack; decide CHG-010; resolve gaps |
| FORM | FORM-05 (pii-guard service) | flows/FORM-submission.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-016, GAP-024, GAP-025; CHG-015, CHG-016 | snapshot 2026-12-23 | Choose stack; decide CHG-010; resolve gaps |
| FORM | FORM-06 (Client PII highlighting) | flows/FORM-submission.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-002, GAP-021 | snapshot 2026-12-23 | Choose stack; decide CHG-010; resolve gaps |
| FORM | FORM-07 (Success page) | flows/FORM-submission.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-002 | snapshot 2026-12-23 | Choose stack; decide CHG-010; resolve gaps |

- Discovery: NOT_ANALYZED, PARTIAL, STATICALLY_DOCUMENTED, BLOCKED.
- Implementation: NOT_STARTED, IN_PROGRESS, IMPLEMENTED, EXCLUDED_WITH_APPROVAL.
- Verification: NOT_RUN, PASSED, FAILED, BLOCKED.

IMPLEMENTED requires all included required parts to be connected without invented behavior. An empty scaffold or backend-only fragment of a full UI feature remains IN_PROGRESS. PASSED requires the recorded scoped scenarios actually ran and passed; builds/static documentation alone are not end-to-end evidence.

## Batch checkpoints

| Date | Batch | Completed scope | Blockers / approved deviations | User's scope decision/reference | Recommended next batch |
|---|---|---|---|---|---|

Checkpoints do not authorize another batch automatically. Reuse prior authorization when it explicitly covers continued work. Record source changes that stale previous evidence and revalidate affected features only.
