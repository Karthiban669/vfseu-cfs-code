# UAT handoff: vfseu-cfs (CFS contact form backend)

For the platform and operations team setting up the first UAT deployment. As of 2026-12-26, branch `uat`, commit 9ed99ed. This note lists names only; no secret values appear here or in the repository.

## What gets deployed

- **One container: the API only.** Node 22 + Express, built from `Containerfile` at the repo root. It listens on port **3114** and includes the NER model used for personal-data checks (downloaded and checksum-verified during the build).
- **No web pages yet.** The React screens don't exist (GAP-002), so UAT can test the API but not the form in a browser.
- **Base path:** the app lives under `/vfseu_mioot/eforms/cfs/`, with the API at `/vfseu_mioot/eforms/cfs/api/` (DEC-038).
- **Health check:** `GET /health` (no base path) returns `{"status":"ok","app":"<APP_NAME>","sha":"<APP_SHA>"}` with HTTP 200 and does not touch the database.
- **Resources:** about **2 GB memory** (1.8 GB measured with the model loaded). The model loads before the port opens, which took about 2 seconds on a developer machine; allow a longer start-up grace period on smaller CPUs.

## Must be done before the first deploy

| # | Action | Who | Why |
|---|---|---|---|
| 1 | Register `vfseu-cfs` in `cicd-templates` `stages/uat.yml`: port 3114, about 2 GB memory | Platform | The pipeline deploys only registered apps; the name must match `deploy/app.yml` |
| 2 | Create the Parameter Store entries under `/apps/vfseu-cfs/uat/` listed below | Platform / ops | The backend refuses to start if a required setting is missing |
| 3 | Set `TRUSTED_PROXIES` to the address(es) of the load balancer or proxy in front of the container | Platform | The per-client limits (CHG-035) count the client address. Without this, every user appears as the proxy and all users share one limit |
| 4 | Confirm the partner ticket API's certificate is publicly trusted | Ops, with the partner | The backend now verifies it (CHG-034). If it isn't trusted, partner tickets fail until it's fixed or `PARTNER_TLS_VERIFY=false` is set for UAT |
| 5 | Give the database user the grants below, and confirm `form_sessions.status` accepts the value 2 | DBA | Submissions mark a session as 2 while they run (CHG-013); if the column refuses it, every submission fails (GAP-005) |
| 6 | Add the UAT site host to the `allowed_networks` table and its origin to `ALLOWED_ORIGINS` | DBA / ops | Requests from other hosts get "Access denied." |
| 7 | Allow outbound HTTPS from the container to each partner `ticket_url` in `mission_country_map` | Network | The ticket call runs on every submission |
| 8 | Pin the reusable workflow in `.github/workflows/deploy.yml` and `rollback.yml` to a commit SHA instead of `@v1`, and check that the AWS OIDC trust policy accepts only protected branches or environments | Platform | Security scan finding VULN-05: pull requests from branches in this repository receive the secrets and an AWS token |
| 9 | Merge `uat` into `main`, then set `deploy_enabled: true` in `deploy/uat.yml` | Project owner | `deploy/uat.yml` is always read from `main` |

## Settings (Parameter Store `/apps/vfseu-cfs/uat/`)

| Name | Required | UAT value or source | Notes |
|---|---|---|---|
| `APP_ENV` | Yes | `uat` | |
| `PORT` | Yes | `3114` | Also set in the image |
| `API_BASE_PATH` | Yes | `/vfseu_mioot/eforms/cfs/api` | Must match the proxy route |
| `DB_HOST`, `DB_NAME`, `DB_USER` | Yes | UAT database | |
| `DB_PASSWORD` | Yes | Secret | |
| `DB_PORT` | No | Default 3306 | |
| `ALLOWED_ORIGINS` | Yes | The UAT site origin, comma-separated if several | The legacy UAT build called `https://uat.mioot.com`; confirm the real one |
| `TRUSTED_PROXIES` | Yes on UAT | Proxy or load balancer address(es), comma-separated | See action 3 |
| `SESSION_KEY_WRAP_SECRET` | Yes | Secret: 32 random bytes as 64 hex characters | Generate a new value for UAT; never reuse a local or production value |
| `PARTNER_TLS_VERIFY` | No | Empty (= verify) | `false` only if action 4 fails; any other value stops start-up |
| `PII_NER_MODEL`, `PII_NLP_MIN_SCORE`, `PII_NLP_TITLE_LOC_MIN_SCORE`, `PII_MODEL_DIR` | No | Leave empty | Empty uses the legacy defaults and the model inside the image |
| `APP_NAME`, `APP_SHA` | No | Set by the pipeline | Shown by `/health` |

The image takes two public build args from `deploy/uat.yml` (`VITE_BASE_PATH`, `VITE_API_BASE_URL`). They take effect only once the frontend is added to the image.

## Database access

The app uses only the existing tables and columns, with parameterised statements and no schema changes.

- **SELECT:** `allowed_networks`, `form_sessions`, `language_master`, `language_map`, `language_strings`, `pii_language_script`, `mission_country_map`, `country_list`, `city_map`, `city_list`, `mission_list`, `reason_list`, `reason_list_map`, `tracking_link_map`, `request_master`
- **INSERT:** `form_sessions`, `error_log`, `request_master`, `ticket_api_log`
- **UPDATE:** `form_sessions`, `request_master`
- **No DELETE, no DDL, no stored procedures.** Every connection runs `SET time_zone = '+00:00'`.

## Smoke checks after the first deploy

1. `GET /health` returns 200 with `status: ok`, the app name and the deployed SHA.
2. `GET /vfseu_mioot/eforms/cfs/api/nope/` returns 404 `{"status":0,"message":"Not found."}` with `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff`.
3. The container log shows `[cfs] pii: NER model loaded` before `cfs-backend listening (uat)`. If the model fails, the backend still starts but checks personal data with patterns only (DEC-031), so treat a missing "model loaded" line as a failed deploy.
4. With the UAT site origin, `POST .../api/getSession/` with an empty JSON body returns `{"status":0,"message":"Unable to start session."}`. This shows the host and origin checks and the DB connection work. It writes one `error_log` row and no session.
5. One full submission through the partner, once the frontend exists or with the project's test client, confirms the partner certificate and the `status = 2` check (actions 4 and 5).

## Open items that do not block the first deploy

- **CHG-033 Part C:** whether to HTML-encode the ticket subject depends on how the partner console displays it. Ask the partner.
- **Limits are per container.** With more than one replica, each counts separately: getSession 30, formSubmission 10 and PII checks 120 per minute per client address.
- **The frontend** needs the React source (GAP-002), then a web stage in the `Containerfile` and static serving or a proxy route.

Questions on the app: the project owner. Change history and evidence: `migration/changes.md`, `migration/decisions.md`, `migration/verification.md`.
