# Migration operating rules

Read `migration/project.md` for confirmed scope, choices, and permissions. `sample-app` is unconfirmed starter metadata. Use the installed `php-modernize` skills for procedures; see `README.md` for their sequence.

- Confirm the main project before deep discovery. Legacy roots remain read-only: no edits, execution, moves, or deletion. Libraries stay within their confirmed boundaries.
- Preserve existing UI design, core logic, permissions, contracts, and stored-procedure behavior. Unknown rules stay blocked; a TODO does not authorize a guess.
- Deviations require explicit human approval in `migration/changes.md`, with legacy evidence, reason, and impact before implementation; link actual implementation and verification afterward.
- Preserve tables and existing columns. Necessary new columns need approval; applying DDL is separately authorized.
- Protect PII and secrets before any tool, log, capture, or documentation output. Fully redact credentials/passwords/OTPs/tokens/secrets; use synthetic examples. No raw-query or masking bypass.
- Database access is off until a specific request or active standing UAT metadata approval applies, through a validated protected adapter only. Setup never connects; credentials alone grant no access.
- Execute only authorized actions; code writing does not authorize installs, tests, DB/provider calls, DDL, or deployment. Reuse valid prior authorization. Runtime checks use approved local synthetic/UAT environments, never production.
- Keep source/decision evidence traceable. `migration/progress.md` owns implementation status; `migration/verification.md` owns actual results. Scaffolding, implementation, and verification are distinct.
- Follow applicable target conventions. Commit locally only when requested; push/merge/deployment require their own authorization. Preserve unrelated work and never bypass hooks.
