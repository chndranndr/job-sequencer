# Changelog

## Unreleased

- Made validated `data/profile.json` the canonical structured profile.
- Preserved `data/profile.md` unchanged as a legacy backup/import source; the dashboard never edits both profiles independently.
- Added allowlisted runtime reuse of the six mapped vendored Markdown guidance files.
- Added truthful structured document-tailoring fields and actual document/tool status reporting.
- Added a capability-driven job-source plugin registry with bounded manifests, request policy enforcement, and reusable contract coverage.
- Added bounded BrowserSkill web discovery and per-generation PDF exports for draft documents.
- Populated provider/model settings from Pi's authenticated model catalog.
- Added capacity-aware adaptive source floors, including per-source request quotas, yield-driven query planning, and raw-hit/deduplication/source-coverage funnels for all-source failures.
- Preserved Tracker preference edits when an earlier save response arrives late.
- Redacted provider keys, signed search links, and web-discovery profile prompts from TRACE.
- Added a Japan visa employer category: a local `company_registry`, `npm run companies:import` for JPX and user-confirmed CSVs, a sortable VISA column in PATTERN, and a `visaCategoryFilter` search preference.
- Added the `jobseq` CLI for shell-capable agents; it accepts only loopback backends and never submits, approves, selects, or generates.
- Made `npm run check` reject debug artifacts (`console.log`, `debugger`), process spawning outside vetted modules or through a shell, and unused locals and parameters.
- Added Claude Code project settings that deny reads of secret and personal-data files and refresh the knowledge graph at the end of each turn.
- Shrank `AGENTS.md` to the core rules after an instruction ablation found the longer guide did not improve agent results.
- Updated the PRD (v1.4) and visual design spec to the Tracker tabs, PATTERN columns, visa registry, CLI, and current API; removed the outdated UI/UX specification.
