# Repository agent guide

بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
“Bismillaahirrahmaanirrahiim”
“Dengan menyebut nama Allah Yang Maha Pemurah lagi Maha Penyayang.“

وَلَا تَقۡفُ مَا لَـيۡسَ لَـكَ بِهٖ عِلۡمٌ​ ؕ اِنَّ السَّمۡعَ وَالۡبَصَرَ وَالۡفُؤَادَ كُلُّ اُولٰۤٮِٕكَ كَانَ عَنۡهُ مَسۡـُٔوۡلًا‏ ٣٦
Dan janganlah kamu mengikuti sesuatu yang tidak kamu ketahui. Karena pendengaran, penglihatan dan hati nurani, semua itu akan diminta pertanggungjawabannya.

Job Sequencer is a local-first, single-user job-search dashboard. Loopback-only serving, manual approval gates, import boundaries, and process-spawn limits are enforced by tests and `npm run check`; never weaken those checks to make a change pass.

Before handing off changes, run `npm run check` and the smallest relevant test. Do not run live provider or network checks unless the user explicitly asks. Do not read `.env`, auth, credential, token, generated application, or personal runtime-data files.

For bug fixes, start with a failing regression test. Keep changes scoped to the task. Do not claim something passed unless you ran it; say what was not verified.

## Starting the app

When starting both frontend and backend:

- If `HERDR_ENV=1` and `herdr --help` succeeds, inspect the current Herdr tab for two available shell panes and reuse only panes whose tab ID matches `$HERDR_TAB_ID` for `npm run dev` and `npm start`. Preserve the repository working directory and caller focus; use `herdr pane current --current`, `herdr pane list --workspace "$HERDR_WORKSPACE_ID"`, filter the JSON to the current tab, and `herdr pane run <pane-id> "..."`, with `--no-focus` when creating a background pane.
- If no suitable Herdr pane exists, or `HERDR_ENV` is not `1`, use the normal process runner. Do not stop or close panes that you did not create.
