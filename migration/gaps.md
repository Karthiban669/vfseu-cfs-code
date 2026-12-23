# Evidence and implementation gaps

Unknown business rules are blockers for the affected behavior. A TODO does not authorize guessed executable logic. Independent ready features can proceed within their approved scope.

| GAP ID | Feature/flow | Unknown / contradictory evidence | Source references + revision | Impact / blocked behavior | Evidence needed / owner | Status | Resolution reference |
|---|---|---|---|---|---|---|---|
| GAP-001 | Setup / scope | Dependency boundary for legacy/globalAPIs/db/db_functions.php needed user confirmation | legacy/CFS/api/conn.php:5-9; snapshot in project.md (2026-12-23) | Discovery limited to listed symbols | User confirmation | RESOLVED | User confirmed 2026-12-23 (project.md dependency table) |
| GAP-002 | Customer UI | Only the built SPA bundle (assets/index-*.js, *.css) is supplied; no frontend source | legacy/CFS/index.html, legacy/CFS/assets/ | UI design/flow must be reconstructed from the bundle and captures; slower and less exact | Frontend source repo or confirmation that none exists — user | OPEN | |
| GAP-003 | Integrations | Partner console ticket endpoint and access key come from config/DB; receiver contract unknown | legacy/CFS/api/commonFns.php `createPartnerConsoleTicket` (~l.322-360) | Ticket creation behavior cannot be fully specified | Partner API contract — user/ops | OPEN | |
| GAP-004 | Deployment / roles | No admin UI or scheduled jobs seen in legacy/CFS at setup depth; admin role hypothesis unconfirmed | Shallow listing of legacy/CFS (2026-12-23) | Admin/job scope unknown | User confirmation of roles and any crons | OPEN | |

Statuses: OPEN, BLOCKED_EXTERNAL, RESOLVED, EXCLUDED_WITH_APPROVAL. Preserve the resolution reason and evidence; do not silently delete rows. An unknown scheduler cadence or external caller remains a gap even if source tracing is complete.
