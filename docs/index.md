# Repository knowledge map

This index points to maintained evidence. Code and executable configuration describe current behavior; plans and specifications describe intended behavior.

## Product and specifications

- [Product intent](../IDEA.md): local-first, single-user workflow and explicit human gates.
- [Product requirements](GREENFIELD_TYPESCRIPT_PI_JOB_SEARCH_PRD.md): detailed backend, UI, persistence, and security requirements.
- [Current UI contract](UI_UX_SPEC.md) and [visual design contract](VISUAL_DESIGN_SPEC.md).

## Architecture and decisions

- [README](../README.md): runtime topology, commands, authentication boundary, and operational safety.
- The browser uses `src/tracker` plus `src/api.ts`; the API uses `src/server` plus `src/shared.ts`.
- Runtime state and generated personal artifacts stay in ignored local directories.
- `npm run harness:check` enforces the import boundary, debug-artifact, process-spawn, and documentation-link rules.
- Job-source adapters, manifests, policy ledgers, and declarative custom-source resolution live in `src/server/source-plugins.ts`; built-in CLI and bounded public HTML adapters share the registry contract.

## Planning artifacts

Working plans and execution records are usually local-only and untracked. The published Qoder migration plan is an exception shared by its four implementation issues:

- [Rencana migrasi backend agent ke Qoder](../qoder_migration_plan.md).

## Quality, evaluation, and reliability

- Commands are listed in [README verification commands](../README.md#verification-commands); CI runs `check`, `test`, and `eval` (`.github/workflows/ci.yml`).
- `GET /health`: machine-readable startup signal.

## Security

- [README workflow and safety boundaries](../README.md#workflow-and-safety-boundaries) are authoritative.
- Provider credentials remain in Pi authentication storage or environment variables and must not enter this repository.
- Live scrape and live AI evaluation are explicit, never default verification steps.
- Security and prompt-boundary regressions are covered by `tests/injection.test.ts`, `tests/pi-tools.test.ts`, and related workflow tests.

## Debt and deferred capabilities

- Observability is partial: workflow telemetry and JSON health are structured, while general request, error, and lifecycle logging is not complete.
- Live-provider evaluation remains opt-in; deterministic fixtures are the default acceptance evidence.

See [.harness/manifest.json](../.harness/manifest.json) for the machine-readable capability receipt.
