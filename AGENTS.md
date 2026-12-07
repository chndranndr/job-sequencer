# Repository agent guide

بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
“Bismillaahirrahmaanirrahiim”
“Dengan menyebut nama Allah Yang Maha Pemurah lagi Maha Penyayang.“

وَلَا تَقۡفُ مَا لَـيۡسَ لَـكَ بِهٖ عِلۡمٌ​ ؕ اِنَّ السَّمۡعَ وَالۡبَصَرَ وَالۡفُؤَادَ كُلُّ اُولٰۤٮِٕكَ كَانَ عَنۡهُ مَسۡـُٔوۡلًا‏ ٣٦
Dan janganlah kamu mengikuti sesuatu yang tidak kamu ketahui. Karena pendengaran, penglihatan dan hati nurani, semua itu akan diminta pertanggungjawabannya.

Start from the [repository knowledge map](docs/index.md). Loopback-only serving, manual approval gates, import boundaries, and process-spawn limits are enforced by tests and `npm run check`; never weaken those checks to make a change pass.

## Commands

Before handing off changes, run `npm run check` and the smallest relevant test.

Do not run live provider or network checks unless the user explicitly requests them. Do not read `.env`, auth, credential, token, generated application, or personal runtime-data files (Claude Code blocks these in `.claude/settings.json`).

When starting both frontend and backend:

- If `HERDR_ENV=1` and `herdr --help` succeeds, inspect the current Herdr tab for two available shell panes and reuse only panes whose tab ID matches `$HERDR_TAB_ID` for `npm run dev` and `npm start`. Preserve the repository working directory and caller focus; use `herdr pane current --current`, `herdr pane list --workspace "$HERDR_WORKSPACE_ID"`, filter the JSON to the current tab, and `herdr pane run <pane-id> "..."`, with `--no-focus` when creating a background pane.
- If no suitable Herdr pane exists, or `HERDR_ENV` is not `1`, use the normal process runner. Do not stop or close panes that you did not create.

## Principles

### Challenge the premise

Do not blindly follow implementation instructions.

* Understand the actual problem and desired behavior first.
* Verify assumptions against the codebase and runtime.
* If the proposed solution looks wrong, overly complex, risky, or unnecessary, explain the concern and confirm the intended direction before proceeding.
* When changing the requested approach materially, get confirmation unless the correction is obvious, low-risk, and necessary.
* Prefer the simplest correct solution.

Solve the problem, not merely the prompt.

### TDD by default

For behavior changes, prefer:

1. Write or update a failing test.
2. Confirm it fails for the expected reason.
3. Implement the smallest fix.
4. Refactor while keeping tests green.

Bug fixes should normally start with a regression test.

### Test behavior, not implementation

Tests should protect observable contracts:

* inputs and outputs
* public APIs
* domain rules
* state transitions
* user-visible behavior
* side effects and integration boundaries

Avoid coupling tests to private methods, internal structure, incidental mocks, or call ordering.

A behavior-preserving refactor should rarely require test rewrites.

### Reuse before creating

Before adding code:

* Search for existing utilities, abstractions, types, patterns, and tests.
* Reuse or extend existing code when appropriate.
* Avoid parallel implementations and duplicate concepts.
* Do not introduce abstractions without a real reusable need.

### Keep changes surgical

Make the smallest coherent change that completely solves the problem.

Avoid unrelated refactors, renames, formatting churn, dependency changes, or speculative architecture.

Touch every layer genuinely required, but nothing unrelated.

### Clean code

Prefer code that is simple, explicit, cohesive, and consistent with the repository.

* Use clear names and focused units.
* Prefer straightforward control flow over cleverness.
* Comments explain why, not what.
* Leave no unnecessary duplication or unexplained TODOs.

### Persist until resolved

Do not stop at the first plausible fix.

Continue until:

* the root cause is understood,
* the behavior is correct,
* relevant tests prove it,
* validation passes,
* no obvious regression remains.

If an assumption is uncertain, verify it.
If an approach fails, revise the hypothesis and continue.

Never weaken tests or hide failures just to make the task pass.

## Verification

Do not claim something passed unless it was actually run successfully.

If full validation cannot be performed, state exactly what was and was not verified.

## graphify

- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty graphify-out/ files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` (Claude Code does this automatically at the end of each turn).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
