# Scope inventory

One compact inventory for confirmed pages, HTTP endpoints, callbacks, and jobs. Track supporting library files as dependencies instead of inflating endpoint counts. No application has been inventoried yet.

| Item ID | Kind | Path / URL + method / trigger | Role | Caller or scheduler evidence | Reachability | Feature/flow IDs | Source revision | Analysis status |
|---|---|---|---|---|---|---|---|---|

Kinds: PAGE, ENDPOINT, CALLBACK, JOB. Reachability: CANDIDATE, CONFIRMED, UNCONFIRMED_EXTERNAL, CONFIRMED_UNUSED_WITHIN_SCOPE. Analysis: NOT_ANALYZED, PARTIAL, STATICALLY_DOCUMENTED, BLOCKED. A missing internal caller does not establish safe removal.

## Reconciliation

- Pages/navigation -> UI requests -> endpoint handlers -> existing DB/procedures.
- External callbacks and direct URLs are accounted for separately from UI callers.
- Job code -> scheduler/ops confirmation -> side effects and cleanup.
- Each required item belongs to a flow; shared infrastructure is documented once and linked.
- Unresolved/out-of-scope items link to GAP records with examined scope and next evidence needed.
- Changes to the source baseline invalidate affected rows; no blanket full-coverage claim.
