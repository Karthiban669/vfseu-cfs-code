# Frontend conventions

Framework, language, routing, and styling choices live in `../../migration/project.md`. Root migration rules apply. Use `scaffold-modern`, `implement-batch`, and `verify-batch` for their procedures.

- Put screens in `src/pages/`, reusable pieces in `src/components/`, and evidenced shared layouts in `src/layouts/`.
- Centralize requests in `src/api/`; keep reviewed reusable styles/images/fonts in `src/assets/`.
- Preserve legacy layout, class names, messages, validation feedback, navigation, and interaction states. UI visibility never replaces backend authorization.
- Render only required authorized personal fields. Keep secrets/tokens out of URLs, logs, telemetry, and unnecessary persistence; use synthetic fixtures.
- Avoid hardcoded deployment addresses. Link feature/CHG/GAP records where useful rather than copying flow documentation into comments.
