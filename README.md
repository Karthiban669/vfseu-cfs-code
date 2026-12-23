# sample-app migration starter

Copy this folder into a new project, then run `/php-modernize:setup` with the main PHP project name and path. `sample-app` is generic starter metadata; setup records the real app ID in `migration/project.md`. Nothing has been discovered, implemented, connected, or tested.

Toolkit maintainers edit the canonical `plugins/php-modernize/templates/starter/` and generate the top-level delivery with `scripts/generate-starter.ps1`; do not edit the delivery directly. After copying this starter into your own separate project, maintain that project's instructions and decisions normally. Keep `CLAUDE.md` focused on standing rules; skill bodies own workflow procedures.

## Layout

- `legacy/`: place the main PHP application and any supplied libraries here. Existing external source folders can be referenced instead; the plugin never relocates them.
- `migration/`: project scope, inventory, flow evidence, gaps, approved changes, progress, and verification.
- `modern-repo/frontend/`: framework-neutral frontend folder skeleton and conventions.
- `modern-repo/backend/`: framework-neutral backend folder skeleton and conventions.

The skeleton has no installed stack or runnable application. Choose the target frameworks once during setup/scaffolding, then `/php-modernize:scaffold-modern` generates the selected infrastructure. Existing design and business behavior remain the baseline.

## First session

Open a terminal in this copied project's root. Load the plugin from wherever the toolkit is stored:

```powershell
claude --plugin-dir "E:\neesoft\migration-toolkit\plugins\php-modernize"
```

If already installed, start `claude` normally. The commands below go inside the Claude Code conversation, not PowerShell. Place your PHP source in `legacy/<main-project>/` yourself or supply an existing external path, then confirm its name and dependencies:

```text
/php-modernize:setup sample-app legacy/sample-app
```

Replace the example name/path with your actual main project, or omit arguments to answer setup's questions. Setup records scope in `migration/project.md`; it does not connect to a DB or automatically begin deep tracing.

## Configure UAT inspection once

The starter suggests **UAT**, with access **off** and no credentials or adapter bundled. In the copied project's `migration/project.md`, complete the UAT worksheet with non-secret connection/secret references, the confirmed destination alias, and the existing protected adapter's version, enforcement, and synthetic validation evidence. Keep actual credentials in your local secret mechanism; do not paste them into Claude or tracking documents.

Ask setup to record a scoped standing approval: permit table/column/index and procedure-definition/parameter inspection for objects needed during requested discovery, through that validated adapter. Specify the project, UAT destination, adapter/policy version, object scope, and expiry (or explicitly until revoked). This is one approval per configured scope, not a prompt for every object. Configuration alone is not approval, and setup does not connect.

After approval is ACTIVE and the adapter is ready, `/php-modernize:discover-legacy <flow>` can use `/php-modernize:safe-db-query` through the main conversation to retrieve relevant metadata automatically within that approval. Sanitized findings, timestamps, and definition versions/hashes go into the flow evidence. Fresh evidence is reused. The discovery worker never connects directly.

Row data, arbitrary SQL, and standalone connectivity checks are excluded and need separate specific requests. Procedure execution, writes, DDL, and runtime tests are outside inspection permission. Changed connection/adapter scope, revoked approval, or failures stop inspection and create a gap. Reading definitions does not verify runtime behavior.

This release implements configuration and workflow instructions, **not a DB adapter**. Without a configured validated adapter, inspection remains blocked. No database connection is made by installing the plugin or copying the starter.

## Work one flow at a time

```text
/php-modernize:discover-legacy customer-auth
/php-modernize:scaffold-modern
/php-modernize:implement-batch customer-auth
```

The flow name is an example, not an assertion that this application has OTP authentication. Use the discovered flow names. Review evidence/gaps after discovery; select the target stack once at scaffolding. Implementation first plans ready features, then connects their UI and backend. Repeat discovery and implementation for subsequent flows; do not repeat setup/scaffolding unless needed.

Core-logic/UI/schema deviations need specific approval in `migration/changes.md` before implementation. Each proposal records the legacy behavior/evidence, exact change, reason, and impact; approved work later links implementation and verification. A TODO or general request to implement is not approval to guess a business rule. Necessary new columns require approval; applying DDL is separately requested.

Verify only when requested with `/php-modernize:verify-batch <flow> <environment>`. Establish local synthetic/UAT scope, allowed execution/side effects, and cleanup first. Code writing does not automatically authorize dependency installs, builds, tests, DB access, provider calls, or deployment. No production checks.

Supporting commands: `code-quality` for static review, `branch` for local branching, `commit` for a requested local commit, and `safe-db-query` for specifically requested inspection through the configured protected adapter.

## Resume later

Reopen this project's root with the plugin loaded. Ask Claude to read `migration/project.md`, `migration/progress.md`, `migration/gaps.md`, `migration/changes.md`, and the relevant flow notes, then summarize next ready work and blockers without running code or connecting to the database. Invoke the appropriate skill with the existing flow ID. Prior scope/decisions are reused; changed evidence needs focused revalidation.

## Read progress and evidence

- `migration/inventory.md`: pages/endpoints/callbacks/jobs and flow links.
- `migration/flows/`: legacy behavior/evidence, contracts, acceptance scenarios, and implementation plans.
- `migration/decisions.md`, `gaps.md`, `changes.md`: choices, unresolved evidence, approved deviations and reasons.
- `migration/progress.md`: the authoritative implementation tracker and next action.
- `migration/verification.md`: actual sanitized check results, separate from implementation status.
- `modern-repo/frontend/` and `backend/`: target code after scaffolding/implementation.

Database access is unconfigured and off. Do not add credentials to these documents. Configure the existing protected adapter by path/capability record; record standing UAT metadata approval or specifically request an inspection before connecting. See the UAT section above.

See `CLAUDE.md` for standing rules and `migration/project.md` for the project's decisions. There is one authoritative implementation tracker, `migration/progress.md`; do not create competing status logs.

Automatic UI asset discovery/copying and complexity-based model routing are not included yet. Agents inherit the session model. A missing DB adapter or procedure contract stays a recorded gap; never work around it with unprotected access or guessed business rules.
