# Flow evidence format

Create `<flow-id>.md` only for a real discovered flow. A batch normally implements a complete business flow; split large flows along usable dependency boundaries. Track features with stable IDs so a screen and its multiple endpoints/procedures remain connected.

Use these sections when relevant, without copying unrelated checklists into each flow:

1. Scope: batch/feature IDs, main app, approved dependencies, role(s), source revision/date, required/excluded items, inventory links.
2. Trigger and UI baseline: navigation/direct URL/job/callback, existing design/assets/fields/messages, interactions and responsive states; synthetic capture references if available.
3. Execution chain: screen/trigger -> request URL + method -> PHP handler -> relevant library functions -> DB/procedure -> response and side effects. Link shared foundation notes rather than duplicating them.
4. Behavior: actual validation, permissions/session checks, calculations, state transitions, success/error/edge branches, retries/idempotency if evidenced. Every material claim has source path/line and revision or a separately labelled decision/DB/runtime reference.
5. DB/procedure contracts: exact argument order/types, output result sets/parameters, writes/side effects, errors, definition version/source. Unknown internals remain GAP IDs. No DB connection is implied by drafting this section.
6. Jobs/integrations: scheduler config or ops evidence, schedule/timezone, external callers, affected data and provider effects, cleanup. Missing deployment configuration stays a gap.
7. Gaps/changes: link GAP and CHG records; keep the original legacy baseline intact. Human-supplied rules are decisions, not source evidence.
8. Acceptance scenarios: success, errors, permissions, visual parity, state changes and privacy expectations. Link actual runs separately.
9. Implementation plan: ready/excluded feature IDs, dependencies, target files, exact contracts, approved CHG IDs, remaining blockers. Progress/actual verification are cross-references to their single authoritative logs.

No fabricated file/line evidence, guessed stored-procedure shapes, assumed schedules, or whole-app coverage claims. Revalidate affected sections when source/definitions change.
