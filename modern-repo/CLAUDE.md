# Modern target workspace

Read the root `CLAUDE.md`, `../migration/project.md`, and the applicable nested instructions. Stack (DEC-001, DEC-016, DEC-017): npm workspaces `frontend` (React + Vite, TypeScript, react-router, axios, react-select, legacy CSS) and `backend` (Node + Express, TypeScript, mysql2, PII detection merged in per DEC-002). Use `/php-modernize:scaffold-modern` to extend the skeleton.

- Implement documented usable flows across frontend and backend, including route/navigation wiring and shared contracts.
- Merge with existing target code; never silently overwrite local work or inherit another project's stack.
- Keep environment examples value-free and real credentials ignored.
- Track work in `../migration/progress.md`; do not create competing implementation logs. Root approval, privacy, and execution rules apply throughout.
