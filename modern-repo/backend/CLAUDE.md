# Backend conventions

Framework, language, database, and auth choices live in `../../migration/project.md`. Root migration rules apply. Use `implement-batch`, `safe-db-query`, and `verify-batch` for their procedures.

- Map methods/URLs in `src/routes/`; shape requests/responses in `src/controllers/`; keep documented operations/procedure calls in `src/services/`.
- Put shared session/auth/error concerns in `src/middleware/`, secret-backed configuration in `src/config/`, and evidenced background work in `src/jobs/`.
- Enforce evidenced permissions on the server; preserve procedure contracts, validation, state transitions, and error semantics unless a CHG approves a deviation.
- Use parameterized operations and least-privilege credentials. Exploratory queries use the protected adapter only.
- Restrict personal fields in responses and protect logs, errors, URLs, and telemetry. Never fabricate provider success, business rules, or job schedules.
