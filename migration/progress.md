# Migration progress

Discovery started 2026-12-23 (flow FND). This is the single implementation-status tracker. Verification evidence lives in `verification.md`; flow notes contain behavior and evidence, not duplicate status tables.

| Batch/flow | Feature ID | Scope acceptance reference | Discovery status | Implementation status | Verification status | Target files | GAP/CHG IDs | Latest evidence revision | Next action |
|---|---|---|---|---|---|---|---|---|---|
| 2026-12-23 | FND | Static discovery of shared foundation (9 features) | GAP-005..014 open; CHG-001..009 proposed, none approved | User chose "Foundation first" | FORM (formSubmission + PII checks) |
| FND | FND-01 (Request plumbing) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-007, GAP-010; CHG-001, CHG-004 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-02 (Session + encryption) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-005, GAP-007, GAP-008; CHG-002, CHG-005, CHG-008, CHG-009 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-03 (IamLive keep-alive) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-008 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-04 (Captcha issue) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-012; CHG-003 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-05 (Language/mission resolution) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-005, GAP-006 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-06 (Country list) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-005, GAP-006, GAP-011 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-07 (City list) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-005; CHG-007 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-08 (Reason list) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-005; CHG-007 | snapshot 2026-12-23 | Choose stack; resolve gaps |
| FND | FND-09 (Client access/expiry routing) | flows/FND-foundation.md | STATICALLY_DOCUMENTED | NOT_STARTED | NOT_RUN | stack UNDECIDED | GAP-002, GAP-014; CHG-006 | snapshot 2026-12-23 | Choose stack; resolve gaps |

- Discovery: NOT_ANALYZED, PARTIAL, STATICALLY_DOCUMENTED, BLOCKED.
- Implementation: NOT_STARTED, IN_PROGRESS, IMPLEMENTED, EXCLUDED_WITH_APPROVAL.
- Verification: NOT_RUN, PASSED, FAILED, BLOCKED.

IMPLEMENTED requires all included required parts to be connected without invented behavior. An empty scaffold or backend-only fragment of a full UI feature remains IN_PROGRESS. PASSED requires the recorded scoped scenarios actually ran and passed; builds/static documentation alone are not end-to-end evidence.

## Batch checkpoints

| Date | Batch | Completed scope | Blockers / approved deviations | User's scope decision/reference | Recommended next batch |
|---|---|---|---|---|---|

Checkpoints do not authorize another batch automatically. Reuse prior authorization when it explicitly covers continued work. Record source changes that stale previous evidence and revalidate affected features only.
