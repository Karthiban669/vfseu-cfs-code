# Changes from legacy

No changes proposed or approved. Core logic and UI appearance remain the baseline. Use one record per proposed deviation; do not replace original legacy evidence with the new design. Explicit approval is required before affected implementation. DDL application and runtime side effects are separately authorized.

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
