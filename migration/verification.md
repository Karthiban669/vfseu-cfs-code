# Verification evidence

Nothing has run. Plans are not results. Use approved local synthetic or staging/UAT environments; never production. No real PII or credentials in evidence, captures, logs, or fixtures.

## Planned scenarios

| Scenario ID | Feature/CHG IDs | Preconditions / role | Synthetic data | Actions | Expected UI/request/response/state | Side effects / provider controls | Cleanup | Authorization reference |
|---|---|---|---|---|---|---|---|---|

## Actual runs

| Run ID / date | Environment + source/target revisions | Scenario ID | Actions actually executed | Sanitized actual result | Outcome | Evidence location | Cleanup outcome | Untested scope / blockers |
|---|---|---|---|---|---|---|---|---|

Outcomes: PASSED, FAILED, BLOCKED. Missing coverage stays NOT_RUN in progress. For appearance, compare agreed baseline layout/assets/messages/states and representative viewport sizes. For behavior, include success, failures, permissions, state transitions, procedure effects, callbacks/jobs, and approved changes as relevant.

Privacy scenarios use distinctive synthetic values to check logs/errors/URLs/telemetry and unauthorized responses. Required personal fields in an authorized feature response are evaluated against its approved contract. Captures must use synthetic or already protected data before emission. An application test does not independently validate a database adapter's masking policy.
