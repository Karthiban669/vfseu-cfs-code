# Migration progress

No discovery or implementation has started. This is the single implementation-status tracker. Verification evidence lives in `verification.md`; flow notes contain behavior and evidence, not duplicate status tables.

| Batch/flow | Feature ID | Scope acceptance reference | Discovery status | Implementation status | Verification status | Target files | GAP/CHG IDs | Latest evidence revision | Next action |
|---|---|---|---|---|---|---|---|---|---|

- Discovery: NOT_ANALYZED, PARTIAL, STATICALLY_DOCUMENTED, BLOCKED.
- Implementation: NOT_STARTED, IN_PROGRESS, IMPLEMENTED, EXCLUDED_WITH_APPROVAL.
- Verification: NOT_RUN, PASSED, FAILED, BLOCKED.

IMPLEMENTED requires all included required parts to be connected without invented behavior. An empty scaffold or backend-only fragment of a full UI feature remains IN_PROGRESS. PASSED requires the recorded scoped scenarios actually ran and passed; builds/static documentation alone are not end-to-end evidence.

## Batch checkpoints

| Date | Batch | Completed scope | Blockers / approved deviations | User's scope decision/reference | Recommended next batch |
|---|---|---|---|---|---|

Checkpoints do not authorize another batch automatically. Reuse prior authorization when it explicitly covers continued work. Record source changes that stale previous evidence and revalidate affected features only.
