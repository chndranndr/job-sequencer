# Graph Report - greenfield  (2026-12-08)

## Corpus Check
- 294 files · ~777,517 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 14 file(s) not represented in the graph (top: .lock 7, .css 3, (none) 2)

## Summary
- 3726 nodes · 8804 edges · 183 communities (173 shown, 10 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 184 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `41ae5770`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- trajectory.ts
- ref_zod
- main.ts
- RunCoordinator
- app.ts
- source-plugins.ts
- runs.ts
- restart-dev-server.ts
- profile-import.ts
- disk.tsx
- agents-writer.test.ts
- ref_node_assert
- trace.tsx
- capabilities
- App.tsx
- profile-editor.tsx
- freehire-search/cli/src/helpers.ts
- config.ts
- interview.ts
- state.ts
- manual-job.ts
- pi.ts
- trajectory.eval.ts
- generation.ts
- japan-boards-search/cli/src/cli.ts
- agents/reviser.ts
- JobSource
- custom-source.ts
- jobnet-search/cli/src/commands/search.ts
- InterviewSessionPool
- tools.ts
- sample.tsx
- pattern.tsx
- browser-smoke-tracker.ts
- cli.test.ts
- features/README.md
- control-job-sequencer.ts
- shared.ts
- TapeDeck
- agents-factual-auditor.test.ts
- DeterministicFauxAgent
- jobbank-search/cli/package.json
- jobdanmark-search/cli/package.json
- jobindex-search/cli/package.json
- Examples
- cv.ts
- FakeSession
- source-plugins.test.ts
- .completeSearch
- App.tsx
- verifier.ts
- jobnet-search/cli/package.json
- Todo implementasi upgrade Pi
- package.json
- browser-discovery.ts
- phase2.test.ts
- ref_bunli_core
- scripts
- jobdanmark-cli
- jobnet-cli
- Upskill
- agent.tsx
- document-quality.test.ts
- normalizeUrl
- freehire-search/cli/package.json
- compilerOptions
- compilerOptions
- compilerOptions
- compilerOptions
- linkedin-search/cli/package.json
- coordinator.ts
- evidence.ts
- ManualJobRunManager
- Filter Reference Tables
- CustomJobSource
- compilerOptions
- japan-boards-search/cli/package.json
- source-query-prompt.test.ts
- harness.ts
- scrape.ts
- ref_path
- memory.ts
- agent-search.test.ts
- jobindex-search/cli/src/helpers.ts
- dependencies
- Galeri alur penggunaan
- workflow-cues.ts
- research.ts
- compilerOptions
- compilerOptions
- Reusable STAR Templates
- compilerOptions
- interview-sessions.ts
- types.ts
- jobindex-search/cli/src/commands/detail.ts
- devDependencies
- Writing Style Guide
- compilerOptions
- company-registry.test.ts
- detail
- jobindex-cli
- Job Sequencer — PRD v1.2
- Candidate Profile Template
- renderStructuredProfile
- estimateCvPages
- Jobnet-Search Skill
- strategist.eval.ts
- trajectory-evals.test.ts
- buildGenerationPrompt
- pi.test.ts
- freehire-search/cli/src/cli.ts
- Job Sequencer
- structured.ts
- Cover Letter Templates and Tailoring Guide
- doctor
- Scoring Dimensions
- Jobdanmark Search Skill
- freehire-search/cli/src/commands/search.ts
- freehire Search Skill
- CV Templates and Tailoring Guide
- Execution Steps
- 6. Page specifications
- Query Categories
- Jobindex URL Reference
- app.ts
- Job Sequencer — Visual Design Specification
- ref_bun_test
- freehire.dev API reference
- manual-job.test.ts
- Behavioral Profile Template
- LinkedIn Search Skill
- Repository agent guide
- PiSessionLike
- SourcePolicyLedger
- Workflow
- Usage examples
- 12. Generate CV and cover letter
- 5. Core components
- Usage examples
- Usage examples
- index.md
- 22. Roadmap
- Repository knowledge map
- linkedin-search/cli/tests/helpers.ts
- FakeSession
- FakeSession
- 12. Visual acceptance checklist
- 7. States
- commands.test.ts
- linkedin-search/cli/src/cli.ts
- freehire-cli
- Verify Job Sequencer
- jobindex-search/cli/tests/helpers.ts
- 9. Scrape Jobs
- Configure Pi authentication
- 3. Design tokens
- 5.1 Buttons
- `search` — Search job listings
- linkedin-cli
- 14. Interview practice
- 16. Pi SDK integration
- 27. Changelog
- TrajectoryFakeSession
- LinkedIn Jobs URL Reference
- 10. Jobs dashboard
- 21. Tests
- 10. Responsive acceptance
- 1. Design direction
- 2. Information architecture
- 4. Application shell
- 6.3 Applications
- DISK profile
- ORDER applications
- 13. Human approval and manual application
- PATTERN jobs
- Japan Boards Search
- Job Sequencer verification map
- TelemetryFixtureSession
- Tracker shell
- telemetry.ts
- Rencana migrasi backend agent ke Qoder
- FakeSession
- 8. Profile and criteria

## God Nodes (most connected - your core abstractions)
1. `buildServer()` - 82 edges
2. `AgentSearchState` - 68 edges
3. `runBoundedPi()` - 61 edges
4. `DiskView()` - 52 edges
5. `TrackerApp()` - 49 edges
6. `generateJob()` - 47 edges
7. `deriveRunTrajectoryObservability()` - 44 edges
8. `Settings` - 41 edges
9. `RunCoordinator` - 40 edges
10. `createEmptyProfile()` - 37 edges

## Surprising Connections (you probably didn't know these)
- `Driving it with control-job-sequencer` --references--> `doctor()`  [INFERRED]
  .cursor/skills/verify-job-sequencer/features/pattern-jobs.md → scripts/harness.ts
- `Baseline preconditions` --references--> `doctor()`  [INFERRED]
  .cursor/skills/verify-job-sequencer/features/README.md → scripts/harness.ts
- `Driving it with control-job-sequencer` --references--> `doctor()`  [INFERRED]
  .cursor/skills/verify-job-sequencer/features/tracker-shell.md → scripts/harness.ts
- `Launch` --references--> `buildServer()`  [INFERRED]
  .cursor/skills/verify-job-sequencer/SKILL.md → src/server/app.ts
- `1. Ganti runtime tanpa mengubah aturan produk` --references--> `AgentSearchState`  [INFERRED]
  qoder_migration_plan.md → src/server/search/state.ts

## Import Cycles
- None detected.

## Communities (183 total, 10 thin omitted)

### Community 0 - "trajectory.ts"
Cohesion: 0.06
Nodes (93): isJsonRecord(), RunTrajectoryAdaptation, RunTrajectoryAttempt, RunTrajectoryAttemptStatus, RunTrajectoryBudget, RunTrajectoryCounts, RunTrajectoryFunnel, RunTrajectoryNextSearch (+85 more)

### Community 1 - "ref_zod"
Cohesion: 0.11
Nodes (27): autocomplete, AutocompleteGroup, AutocompleteItem, outputPlain(), outputTable(), categories, Category, outputPlain() (+19 more)

### Community 2 - "main.ts"
Cohesion: 0.08
Nodes (83): apiErrorMessage(), CliError, CliErrorCode, CliJobRecord, CliRunRecord, DEFAULT_BASE_URL, JobRecordSchema, jobStageValues (+75 more)

### Community 3 - "RunCoordinator"
Cohesion: 0.09
Nodes (7): normalizedIdempotencyKey(), RunCoordinator, reconcileQueuedRuns(), TaskRunManager, ProfileImportRunManager, GenerationRunManager, RunWorkflow

### Community 4 - "app.ts"
Cohesion: 0.07
Nodes (51): db, row, buildServer(), notFound(), requestId(), requestIdempotencyKey(), appendRunTrajectoryEvent(), approveApplication() (+43 more)

### Community 5 - "source-plugins.ts"
Cohesion: 0.05
Nodes (62): attributeValue(), canonicalUrl(), cleanHtml(), CliPluginSpec, createCliPlugin(), decodeHtml(), defaultPolicy, detailSchema (+54 more)

### Community 6 - "runs.ts"
Cohesion: 0.07
Nodes (54): adaptiveStateCriteria(), AgentSearchToolsFactory, AllSourcesFailedError, appendSourceMessages(), assistantTextFromEvent(), browserDiscoveryExecutor, buildScrapeEvidence(), buildScrapeFunnel() (+46 more)

### Community 7 - "restart-dev-server.ts"
Cohesion: 0.11
Nodes (29): API_PORT, apiHealthy(), classifyPath(), clearState(), handleHook(), here, HookInput, killPort() (+21 more)

### Community 8 - "profile-import.ts"
Cohesion: 0.07
Nodes (57): main(), booleanValue(), completeMergedFromMapped(), descriptionLines(), descriptionText(), detectIdentityConflict(), emailsDisagree(), entries() (+49 more)

### Community 9 - "disk.tsx"
Cohesion: 0.06
Nodes (52): importProfile(), RepeatableSectionId, blankCustomParser(), blankCustomSource(), cloneSettings(), CustomSourceEditor(), enabledSources(), hasValidProviderModel() (+44 more)

### Community 10 - "agents-writer.test.ts"
Cohesion: 0.10
Nodes (38): buildAgentCandidateContext(), addDescriptionBullets(), buildEvidenceBank(), factualJoin(), ApplicationStrategy, Critique, EvidenceItem, evidenceRef (+30 more)

### Community 11 - "ref_node_assert"
Cohesion: 0.09
Nodes (21): defaultCriteria, defaultSettings, cleanupStaleRuns(), ensureColumn(), migrateRunsWorkflow(), openDatabase(), persistScrape(), ScrapeResult (+13 more)

### Community 12 - "trace.tsx"
Cohesion: 0.09
Nodes (51): getRuns(), deriveRunTaskRows(), fallbackTaskRows(), taskPayload(), TrajectoryEvent, aggregateEventUsage(), createRunSyncChannel(), dateTime() (+43 more)

### Community 13 - "capabilities"
Cohesion: 0.04
Nodes (47): artifacts, status, artifacts, status, capabilities, application_scaffold, architecture_rules, ci (+39 more)

### Community 14 - "App.tsx"
Cohesion: 0.06
Nodes (46): react, api(), ApiError, getActiveRun(), getApplications(), getAvailableModels(), getCriteria(), getJobs() (+38 more)

### Community 15 - "profile-editor.tsx"
Cohesion: 0.09
Nodes (41): clone(), CriteriaFields(), CriteriaListKey, EditorField(), emptyAward(), emptyCertification(), emptyEducation(), emptyExperience() (+33 more)

### Community 16 - "freehire-search/cli/src/helpers.ts"
Cohesion: 0.19
Nodes (15): DetailOpts, runDetail(), apiGet(), baseUrl(), cleanHtml(), decodeHtmlEntities(), DEFAULT_BASE_URL, Envelope (+7 more)

### Community 17 - "config.ts"
Cohesion: 0.06
Nodes (45): allowedTemplatePlaceholders(), BaseEntry, configPaths(), CustomParserSchema, CustomSourceSchema, ensureFile(), gpa, htmlAttribute (+37 more)

### Community 18 - "interview.ts"
Cohesion: 0.16
Nodes (33): evidenceRefCatalog(), buildAtsPrompt(), buildAuditorPrompt(), buildCriticPrompt(), buildReviserPrompt(), buildStrategistPrompt(), buildWriterPrompt(), CompanyResearch (+25 more)

### Community 19 - "state.ts"
Cohesion: 0.07
Nodes (38): CriteriaSchema, copyCriteria(), copyGoal(), copyTermination(), CoverageLevel, createAgentSearchState(), defaultSearchBudget, evidence() (+30 more)

### Community 20 - "manual-job.ts"
Cohesion: 0.08
Nodes (41): TaskReporter, decodeHtmlEntities(), extractStructuredJobPosting(), firstStructuredValue(), HTML_BLOCK_TAGS, HTML_ENTITIES, HTML_NON_CONTENT_TAGS, htmlAttribute() (+33 more)

### Community 21 - "pi.ts"
Cohesion: 0.14
Nodes (29): assistantKey(), contentParts(), createFauxRestrictedGenerationSession(), createLiveRestrictedScrapeSession(), createRestrictedScrapeSession(), defaultAgentSearchTools(), durationBetween(), finiteNumber() (+21 more)

### Community 22 - "trajectory.eval.ts"
Cohesion: 0.08
Nodes (30): insertSearchAttempt(), RunTrajectoryObservability, actionLabel(), actionLabels(), actionSignature(), AgentEvalAction, AgentEvalDetailFixture, AgentEvalInvariant (+22 more)

### Community 23 - "generation.ts"
Cohesion: 0.09
Nodes (43): failClosedOnCriticalFactualAudit(), revisionNeeded(), containedPath(), exportGeneratedPdfs(), asRank(), assertGrounded(), assertNoDocumentMarkers(), assignCvEdits() (+35 more)

### Community 24 - "japan-boards-search/cli/src/cli.ts"
Cohesion: 0.12
Nodes (33): cleanHtml(), decodeEntities(), extractNuxtData(), extractTags(), fetchText(), filterJobs(), Flags, hasAny() (+25 more)

### Community 25 - "agents/reviser.ts"
Cohesion: 0.11
Nodes (34): liveExecute(), runAtsReviewer(), RunAtsReviewerInput, validateAtsRefs(), liveExecute(), runCritic(), RunCriticInput, assertAuditRefsInBank() (+26 more)

### Community 26 - "JobSource"
Cohesion: 0.17
Nodes (6): inferReasonCategory(), normalized(), normalizedQuery(), queryAlternatives(), SearchCoverageError, JobSource

### Community 27 - "custom-source.ts"
Cohesion: 0.12
Nodes (29): createCustomSourceAdapter(), CUSTOM_SOURCE_MAX_RESPONSE_BYTES, CUSTOM_SOURCE_MAX_RESULTS, CUSTOM_SOURCE_TIMEOUT_MS, CustomSourceFetch, findNodes(), HtmlNode, htmlText() (+21 more)

### Community 28 - "jobnet-search/cli/src/commands/search.ts"
Cohesion: 0.14
Nodes (23): detail, DetailApiResponse, outputPlain(), outputTable(), Occupation, OccupationAlias, occupations, outputPlain() (+15 more)

### Community 29 - "InterviewSessionPool"
Cohesion: 0.18
Nodes (3): InterviewSessionPool, safeDispose(), PiRunCancelledError

### Community 30 - "tools.ts"
Cohesion: 0.08
Nodes (30): createSearchBudget(), DetailReservation, resolveSearchBudget(), SearchAttempt, AgentSearchSource, AgentSearchSourceTools, AgentSearchToolOptions, AgentSearchToolsOptions (+22 more)

### Community 31 - "sample.tsx"
Cohesion: 0.14
Nodes (26): scoreToNote(), ApplyDialog(), canApproveSampleDocuments(), canReviseSample(), canStartSampleRun(), clampInspectorWidth(), ConfirmDialog(), documentStatus() (+18 more)

### Community 32 - "pattern.tsx"
Cohesion: 0.06
Nodes (44): getJob(), FollowUpContext, jobSourceLabel(), emptyContext, followUpActionState, FollowUpView(), isFollowUpEligible(), savedDueDate() (+36 more)

### Community 33 - "browser-smoke-tracker.ts"
Cohesion: 0.08
Nodes (17): db, failedTraceFunnel, fixtures, lifecycleJob, manualImportFixture, modelCatalog, releaseHeldSettingsResponses, releaseModelCatalog (+9 more)

### Community 34 - "cli.test.ts"
Cohesion: 0.07
Nodes (19): CLI_SOURCE, CliResult, countResponse, filesResponse, Fixture, jobResponse, listen(), listResponse (+11 more)

### Community 35 - "features/README.md"
Cohesion: 0.33
Nodes (5): Driving it with control-job-sequencer, Gotchas, How to get to it (user POV), PHRASE interview, Sub-features

### Community 36 - "control-job-sequencer.ts"
Cohesion: 0.10
Nodes (27): argv, ARTIFACTS, assertIsolated(), containedArtifact(), fail(), flag(), freePort(), handleRpc() (+19 more)

### Community 37 - "shared.ts"
Cohesion: 0.07
Nodes (29): AtsIssue, AtsIssueKind, StrategyRequirement, ScrapeContext, ApplicationLane, applicationLanes, applicationStages, assertStageTransition() (+21 more)

### Community 38 - "TapeDeck"
Cohesion: 0.16
Nodes (25): drawSquareWave(), startTrackerTune(), stopTrackerTune(), TapeDeck(), armTrack(), cutTrack(), onFiles(), revokeUrl() (+17 more)

### Community 39 - "agents-factual-auditor.test.ts"
Cohesion: 0.16
Nodes (17): FactualAudit, FactualIssueKind, scopeInflationAudit(), auditorEvalCompany, AuditorEvalExpected, AuditorEvalFixture, auditorEvalProfile(), documentFor() (+9 more)

### Community 40 - "DeterministicFauxAgent"
Cohesion: 0.22
Nodes (8): AgentSearchSnapshot, candidateFits(), DeterministicFauxAgent, expandedQuery(), rankedIds(), recordFrom(), roleSeed(), toolJson()

### Community 41 - "jobbank-search/cli/package.json"
Cohesion: 0.08
Nodes (25): bin, jobbank, dependencies, @bunli/core, @bunli/utils, node-html-parser, zod, description (+17 more)

### Community 42 - "jobdanmark-search/cli/package.json"
Cohesion: 0.08
Nodes (25): bin, jobdanmark, dependencies, @bunli/core, @bunli/utils, node-html-parser, zod, description (+17 more)

### Community 43 - "jobindex-search/cli/package.json"
Cohesion: 0.08
Nodes (25): bin, jobindex, dependencies, @bunli/core, @bunli/utils, node-html-parser, zod, description (+17 more)

### Community 44 - "Examples"
Cohesion: 0.06
Nodes (30): Base URL, CSS Selectors, Data Analysis Jobs Posted in Last 7 Days, Education Area (udd), Examples, Filter Tables, Full-Time IT Jobs in Copenhagen, Full URL Pattern (+22 more)

### Community 45 - "cv.ts"
Cohesion: 0.20
Nodes (22): canonicalProfileValues(), certificationEntry(), cvBullets(), CVRenderOptions, cvSection(), dateRange(), educationEntry(), experienceEntry() (+14 more)

### Community 47 - "source-plugins.test.ts"
Cohesion: 0.14
Nodes (15): ScrapeTools, builtInSourcePlugins, createSourceRegistry(), JobSourcePlugin, SourceDetail, SourceManifest, SourcePluginContext, SourcePolicy (+7 more)

### Community 48 - ".completeSearch"
Cohesion: 0.15
Nodes (9): AgentSearchState, copyAttempt(), copyHit(), isoTime(), safeError(), telemetryPageInfo(), text(), SearchHit (+1 more)

### Community 49 - "App.tsx"
Cohesion: 0.14
Nodes (21): Job, JobStage, decodePart(), MixFocus, ORDER_FOCUSES, OrderFocus, parseTrackerHash(), resolveView() (+13 more)

### Community 50 - "verifier.ts"
Cohesion: 0.10
Nodes (25): Concern yang menentukan keputusan, GenerationOutput, computeRankDisagreements(), deterministicDocumentIssues(), documentVerifierEnv, DocumentVerifierOutput, DocumentVerifierOutputSchema, DocumentVerifierResult (+17 more)

### Community 51 - "jobnet-search/cli/package.json"
Cohesion: 0.08
Nodes (23): bin, jobnet, dependencies, @bunli/core, @bunli/utils, zod, description, devDependencies (+15 more)

### Community 52 - "Todo implementasi upgrade Pi"
Cohesion: 0.07
Nodes (28): Acceptance tahap A, Acceptance tahap C, Area migrasi, Auth dan model, Baseline yang sudah diverifikasi, Breaking changes yang harus diperiksa, Bukti runtime pada investigasi, Data dan retensi (+20 more)

### Community 53 - "package.json"
Cohesion: 0.06
Nodes (29): bin, jobseq, engines, node, typescript, zod, name, private (+21 more)

### Community 54 - "browser-discovery.ts"
Cohesion: 0.17
Nodes (21): BrowserCommand, BrowserDiscoveryError, CandidateIdentifiers, candidateIdentifiersFromProfile(), containsCandidateIdentifier(), createBrowserDiscoveryExecutor(), createBrowserDiscoveryTools(), readPage() (+13 more)

### Community 55 - "phase2.test.ts"
Cohesion: 0.07
Nodes (26): dir, checked(), CommandResult, compileAndVerify(), dateVariants(), deterministicAtsChecks(), DocumentVerification, filenameTokens() (+18 more)

### Community 56 - "ref_bunli_core"
Cohesion: 0.21
Nodes (17): detail, outputPlain(), outputPlain(), outputTable(), search, BASE_URL, extractCdata(), extractJobIdFromUrl() (+9 more)

### Community 57 - "scripts"
Cohesion: 0.10
Nodes (21): scripts, build, check, companies:import, debug:cv, dev, doctor, eval (+13 more)

### Community 58 - "jobdanmark-cli"
Cohesion: 0.07
Nodes (27): `autocomplete` — Suggest job titles and categories, Categories, `categories` — List categories with live job counts, Commands, `detail` — Full job posting detail, Error handling, Example, Example (+19 more)

### Community 59 - "jobnet-cli"
Cohesion: 0.08
Nodes (23): Commands, `detail` — Full job ad detail, Error handling, Example, Example, Example, Example, Flags (+15 more)

### Community 60 - "Upskill"
Cohesion: 0.08
Nodes (23): Aggregate mode, Aggregate mode, Compose the report, Confirm to user, Diff against profile, Diff section (aggregate mode only), For each gap:, Group by theme (+15 more)

### Community 61 - "agent.tsx"
Cohesion: 0.19
Nodes (16): RunTaskRow, DRIVE_DELAYS, SurferLoader(), ActiveRunStrip(), AgentPane(), resizeAgentWithKeyboard(), clampAgentWidth(), formatElapsed() (+8 more)

### Community 62 - "document-quality.test.ts"
Cohesion: 0.18
Nodes (14): comparisonTokens(), filterComplementaryBullets(), letterBullets(), substantiallyRepeats(), summaryEchoesIdentity(), withSummaryEchoFinding(), coverLetterClosing(), hasEquivalentClosing() (+6 more)

### Community 63 - "normalizeUrl"
Cohesion: 0.26
Nodes (15): normalizeUrl(), cleanInput(), explicitUrls(), fetchLinkedInJobDetail(), fetchPosting(), importManualJob(), isLinkedInHostname(), linkedInDetailText() (+7 more)

### Community 64 - "freehire-search/cli/package.json"
Cohesion: 0.11
Nodes (17): bin, freehire-search, dependencies, description, devDependencies, @types/bun, typescript, @types/bun (+9 more)

### Community 65 - "compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, lib, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitAny, noUnusedLocals, noUnusedParameters (+9 more)

### Community 66 - "compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, lib, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitAny, noUnusedLocals, noUnusedParameters (+9 more)

### Community 67 - "compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, lib, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitAny, noUnusedLocals, noUnusedParameters (+9 more)

### Community 68 - "compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, lib, module, moduleResolution, noFallthroughCasesInSwitch, noImplicitAny, noUnusedLocals, noUnusedParameters (+9 more)

### Community 69 - "linkedin-search/cli/package.json"
Cohesion: 0.11
Nodes (17): bin, linkedin-search, dependencies, description, devDependencies, @types/bun, typescript, @types/bun (+9 more)

### Community 70 - "coordinator.ts"
Cohesion: 0.13
Nodes (18): addUsage(), errorMessage(), inferredErrorCode(), inferredStatus(), QueueEntry, resourceIds(), RunCoordinatorCancelledError, RunCoordinatorOptions (+10 more)

### Community 71 - "evidence.ts"
Cohesion: 0.20
Nodes (13): assertNonEmptyClaimRefs(), assertRefsInBank(), canonicalSkillIds(), descriptionAbbreviations, idSet(), normalizedEvidenceLabel(), normalizeEvidenceRefs(), validateApplicationStrategy() (+5 more)

### Community 72 - "ManualJobRunManager"
Cohesion: 0.22
Nodes (8): cancelQueuedManualBatchItems(), createManualBatchState(), failQueuedManualBatchItems(), ManualBatchRunFailedError, manualError(), ManualJobRunManager, summarizeManualBatch(), updateManualBatchItem()

### Community 73 - "Filter Reference Tables"
Cohesion: 0.09
Nodes (21): Commands, `detail` — Full job detail, Education Field (`--education` / `udd`), Error handling, Example, Field details, Filter Reference Tables, Implementation notes (+13 more)

### Community 74 - "CustomJobSource"
Cohesion: 0.22
Nodes (8): defaultLinkedInDetail(), sourceQueryRule(), builtinSource(), runBunCli(), SourceRegistry, vendorCli(), vendorCliCwd(), CustomJobSource

### Community 75 - "compilerOptions"
Cohesion: 0.11
Nodes (17): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, isolatedModules, jsx, lib, module, moduleResolution (+9 more)

### Community 76 - "japan-boards-search/cli/package.json"
Cohesion: 0.12
Nodes (15): dependencies, description, devDependencies, @types/bun, typescript, @types/bun, typescript, main (+7 more)

### Community 77 - "source-query-prompt.test.ts"
Cohesion: 0.16
Nodes (6): CliRunner, FauxSourceSession, JapanBoardSource, japanJob, sourceContext(), testExecutor()

### Community 78 - "harness.ts"
Cohesion: 0.24
Nodes (15): checkHarness(), consoleAllowed, filesBelow(), findArchitectureViolations(), findBrokenMarkdownLinks(), findDebugArtifacts(), findProcessSpawnViolations(), ignoredDirectories (+7 more)

### Community 79 - "scrape.ts"
Cohesion: 0.10
Nodes (27): createScrapeTools(), context(), noteStaleResults(), recordSearchAttempt(), DetailArgs, detailUrlMatches(), normalizedPageInfo(), recordDetailDescription() (+19 more)

### Community 80 - "ref_path"
Cohesion: 0.12
Nodes (6): CLI_PATH, CLIResult, CLI_PATH, CLIResult, CLI_PATH, CLIResult

### Community 81 - "memory.ts"
Cohesion: 0.19
Nodes (14): listSearchAttempts(), aggregateSourcePerformance(), CompiledSearchMemory, compileSearchMemory(), CompileSearchMemoryOptions, deriveHistoricalSearchSignals(), derivePreferenceSignals(), HistoricalSearchSignal (+6 more)

### Community 82 - "agent-search.test.ts"
Cohesion: 0.14
Nodes (7): SearchBudgetExceededError, SearchNotFinishedError, telemetryPath(), telemetryQuery(), telemetryRecommendation(), telemetrySourceStats(), makeAgentTools()

### Community 83 - "jobindex-search/cli/src/helpers.ts"
Cohesion: 0.16
Nodes (15): outputPlain(), outputTable(), search, BASE_URL, decodeHtmlEntities(), extractStash(), findSearchResponse(), htmlFetch() (+7 more)

### Community 84 - "dependencies"
Cohesion: 0.17
Nodes (12): dependencies, @earendil-works/pi-ai, @earendil-works/pi-coding-agent, fastify, @fastify/multipart, mammoth, pdf-parse, react (+4 more)

### Community 85 - "Galeri alur penggunaan"
Cohesion: 0.10
Nodes (20): 1. DISK — Profil sebagai dasar personalisasi, 2. PATTERN — Peluang yang lebih mudah diprioritaskan, 3. SAMPLE — Memahami alasan kecocokan, 4. Live run — Progres agen terlihat, 5. Aktivitas agen — Proses di balik dokumen, 6. CV PDF — Hasil yang dapat ditinjau, 7. ORDER — Progres lamaran dalam satu tampilan, 8. PHRASE — Persiapan wawancara yang kontekstual (+12 more)

### Community 86 - "workflow-cues.ts"
Cohesion: 0.28
Nodes (7): cueForRunStatus(), useWorkflowCues(), play(), WORKFLOW_CUES, WorkflowCue, cueFiles, noLocalCueFiles

### Community 87 - "research.ts"
Cohesion: 0.29
Nodes (10): typebox, buildCompanyResearchPrompt(), CompanyResearchSchema, liveExecute(), runCompanyResearch(), RunCompanyResearchInput, createRestrictedResearchSession(), createResearchTool() (+2 more)

### Community 88 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, module, moduleResolution, noEmit, skipLibCheck, strict, target (+3 more)

### Community 89 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, allowImportingTsExtensions, module, moduleResolution, noEmit, skipLibCheck, strict, target (+3 more)

### Community 90 - "Reusable STAR Templates"
Cohesion: 0.10
Nodes (20): 1. API or query performance, 2. Service scalability, 3. Infrastructure reliability, 4. Product or platform delivery, 5. AI or data integration, 6. Collaboration or constrained optimization, About Architecture and Operations, About Team and Growth (+12 more)

### Community 91 - "compilerOptions"
Cohesion: 0.18
Nodes (10): ./tsconfig.json, compilerOptions, module, moduleResolution, noEmit, outDir, rootDir, types (+2 more)

### Community 92 - "interview-sessions.ts"
Cohesion: 0.12
Nodes (11): ActiveRun, InterviewSessionFactory, InterviewSessionPoolOptions, InterviewSessionRun, isRecord(), PooledSession, positiveInteger(), systemPromptHash() (+3 more)

### Community 93 - "types.ts"
Cohesion: 0.10
Nodes (30): assertExperienceLocality(), assertProjectLocality(), assertSupportedNumbers(), assertUnknownEntities(), citedItems(), claimFields(), extractNumericClaims(), itemsByRef() (+22 more)

### Community 94 - "jobindex-search/cli/src/commands/detail.ts"
Cohesion: 0.38
Nodes (9): buildUrl(), decodeHtmlEntities(), detail, DetailResult, extractIdFromUrl(), numericEntity(), outputPlain(), parseDetailPage() (+1 more)

### Community 95 - "devDependencies"
Cohesion: 0.22
Nodes (9): devDependencies, playwright, tsx, @types/node, @types/react, @types/react-dom, typescript, vite (+1 more)

### Community 96 - "Writing Style Guide"
Cohesion: 0.10
Nodes (19): Application Headline (Best Practice), Body Paragraphs - Task-Solving Focus, Bullet Point Style, Closing, Company-Specific Paragraph, Consulting/Advisory roles, Cover Letter Structure, Critical Rules (+11 more)

### Community 97 - "compilerOptions"
Cohesion: 0.25
Nodes (7): compilerOptions, module, moduleResolution, noEmit, strict, target, types

### Community 98 - "company-registry.test.ts"
Cohesion: 0.14
Nodes (23): CliOptions, main(), parseArgs(), CompanyRegistryInput, decodeCsvBytes(), findHeaderIndex(), isBlankRow(), JPX_MARKET_HEADERS (+15 more)

### Community 99 - "detail"
Cohesion: 0.13
Nodes (17): detail(), Commands, Full job detail, How to use effectively, Jobbank Search Skill, Notes, Output formats, Search jobs (+9 more)

### Community 100 - "jobindex-cli"
Cohesion: 0.11
Nodes (18): Commands, `detail` — Fetch full job listing detail, Error handling, Example, Example, Flags, Flags, Installation (+10 more)

### Community 101 - "Job Sequencer — PRD v1.2"
Cohesion: 0.09
Nodes (22): 11. Stages, 15. Follow-up, 17. Architecture, 18. Database, 19. API, 1. Summary, 20. Personal-use security, 23. Failure behavior (+14 more)

### Community 102 - "Candidate Profile Template"
Cohesion: 0.11
Nodes (17): Awards, Backend & Architecture, Candidate Profile Template, Certifications, Cloud, Infrastructure & DevOps, Data & Messaging, Education, Frontend & Other (+9 more)

### Community 103 - "renderStructuredProfile"
Cohesion: 0.29
Nodes (14): certificationEntry(), cvBullets(), cvSection(), dateRange(), educationEntry(), experienceEntry(), formatMonth(), headerCommands() (+6 more)

### Community 104 - "estimateCvPages"
Cohesion: 0.27
Nodes (12): isDescriptionAbbreviation(), splitDescriptionIntoBullets(), backendPlatformBoost(), estimateCvPages(), estimateEntryLines(), estimateTextLines(), nonEmptyEntries(), overlapScore() (+4 more)

### Community 105 - "Jobnet-Search Skill"
Cohesion: 0.11
Nodes (17): Commands, Discover occupation terms, Full details of a job ad, Full job ad detail, How to use effectively, IT jobs near Aarhus within 30km, Jobnet-Search Skill, Jobs in Copenhagen area (+9 more)

### Community 106 - "strategist.eval.ts"
Cohesion: 0.24
Nodes (11): Rank, fixturesDir, loadStrategistFixture(), loadStrategistFixtures(), matchesLabel(), normalize(), requirementFor(), scoreStrategist() (+3 more)

### Community 107 - "trajectory-evals.test.ts"
Cohesion: 0.18
Nodes (10): AgentEvalReport, AgentEvalRun, boundedScenarioReport(), checkInvariants(), runAgentEvalScenario(), scenarioNames(), trajectoryEvalScenarios, aggregateDetailFetchPrecision() (+2 more)

### Community 108 - "buildGenerationPrompt"
Cohesion: 0.24
Nodes (9): availableCvTemplateIds(), buildGenerationPrompt(), knownGenerationGaps(), liveGenerationExecutor(), userDirectionText(), guidanceFiles, GuidanceKey, loadGuidance() (+1 more)

### Community 109 - "pi.test.ts"
Cohesion: 0.27
Nodes (3): PiPromptOptions, PiRunTimeoutError, FakeSession

### Community 110 - "freehire-search/cli/src/cli.ts"
Cohesion: 0.29
Nodes (9): ALIAS, commaList(), Flags, FlagValue, main(), parseFlags(), parseIntFlag(), stringFlag() (+1 more)

### Community 111 - "Job Sequencer"
Cohesion: 0.11
Nodes (18): Architecture and trade-offs, Continuous integration, Engineering highlights, First-run checklist, Further documentation, Import company data, Japan visa employer category, Job Sequencer (+10 more)

### Community 112 - "structured.ts"
Cohesion: 0.18
Nodes (15): errorMessage(), parseJsonCandidate(), parseModelJson(), parseWithSchema(), record(), repairJsonStringLiterals(), repairMissingJsonCommas(), repairPrompt() (+7 more)

### Community 113 - "Cover Letter Templates and Tailoring Guide"
Cohesion: 0.13
Nodes (14): Bullet Lists, Checklist Before Finalizing, Compile-and-Inspect Loop, Compile command, Cover Letter Templates and Tailoring Guide, Document Structure, Key Commands, Known template pitfall: itemize inside \lettercontent{} (+6 more)

### Community 114 - "doctor"
Cohesion: 0.40
Nodes (5): Helpers, doctor(), garbageCollect(), main(), run()

### Community 115 - "Scoring Dimensions"
Cohesion: 0.15
Nodes (12): 1. Technical Skills Match (0-100), 2. Experience Match (0-100), 3. Behavioral/Culture Fit (0-100), 4. Location & Logistics, 5. Career Alignment & Motivation (0-100), 6. Salary Benchmark, Job Evaluation Framework, Output Format (+4 more)

### Community 116 - "Jobdanmark Search Skill"
Cohesion: 0.15
Nodes (12): Autocomplete job titles and categories, Categories, Commands, Full job detail, How to use effectively, Jobdanmark Search Skill, List categories with live counts, Notes (+4 more)

### Community 117 - "freehire-search/cli/src/commands/search.ts"
Cohesion: 0.36
Nodes (9): buildQuery(), Column, renderPlain(), renderTable(), runSearch(), shortDate(), JobDetailResult, JobResult (+1 more)

### Community 118 - "freehire Search Skill"
Cohesion: 0.17
Nodes (11): Commands, Fetch full job detail, freehire Search Skill, ℹ️ Hosted-service dependency (best-effort, no SLA), Notes, Output formats, Partial data, ⚠️ Scope: tech-focused (+3 more)

### Community 119 - "CV Templates and Tailoring Guide"
Cohesion: 0.17
Nodes (11): Canonical CV Variants, Cloud-Native Platform / Reliability, Compile Requirements, Core Competency Set, CV Templates and Tailoring Guide, Data / AI Platform Integration, Primary Positioning, Profile Statement Templates (+3 more)

### Community 120 - "Execution Steps"
Cohesion: 0.17
Nodes (11): Execution Steps, How It Works, Invocation, Job Scraper, Rules, Step 0: Load State, Step 1: Search, Step 2: Fetch & Parse (+3 more)

### Community 121 - "6. Page specifications"
Cohesion: 0.18
Nodes (11): 6.1 Jobs, 6.2 Scrape confirmation, 6.4 Mark as Applied, 6.5 Interview, 6.6 Profile & Criteria, 6.7 Settings, 6. Page specifications, Exact provider preview (+3 more)

### Community 122 - "Query Categories"
Cohesion: 0.18
Nodes (10): Adapting Queries, Date Filter, Location Filter, Priority 1: Senior Java Backend / Spring Boot, Priority 2: Cloud-Native Platform / Microservices, Priority 3: Fintech / High-Scale Transaction Systems, Priority 4: Data / AI Platform Integration, Priority 5: Adjacent Full Stack Roles (+2 more)

### Community 123 - "Jobindex URL Reference"
Cohesion: 0.18
Nodes (10): Areas (geography), Base URL, Categories, Examples, Filters Available via UI Only, Full URL Pattern, Job Card Extraction, Jobindex URL Reference (+2 more)

### Community 124 - "app.ts"
Cohesion: 0.11
Nodes (28): AtsReviewerFn, CriticFn, FactualAuditorFn, ResearcherFn, ReviserFn, StrategistFn, WriterFn, isoDate (+20 more)

### Community 125 - "Job Sequencer — Visual Design Specification"
Cohesion: 0.20
Nodes (10): 11. Implementation guidance, 13. Prototype-data notice, 14. Changelog, 1.0, 1.1, 8. Content rules, 9. Accessibility, Job Sequencer — Visual Design Specification (+2 more)

### Community 126 - "ref_bun_test"
Cohesion: 0.29
Nodes (3): CLI_PATH, CLIResult, runCLI()

### Community 127 - "freehire.dev API reference"
Cohesion: 0.20
Nodes (9): save(), Authentication, Envelope, freehire.dev API reference, `GET /api/v1/jobs/facets`, `GET /api/v1/jobs/search`, `GET /api/v1/jobs/{slug}`, Job object (the fields the skill reads) (+1 more)

### Community 128 - "manual-job.test.ts"
Cohesion: 0.20
Nodes (7): persistManualJob(), ManualJobImportResult, MAX_MANUAL_BATCH_SIZE, criteriaContext, fixtureImport, profileContext, settings

### Community 129 - "Behavioral Profile Template"
Cohesion: 0.20
Nodes (9): Behavioral Profile Template, Core Behavioral Drives, Growth Areas, How the Candidate May Work Best, Management Style Preferences, Mapping to Job Posting Language, Overview, Strongest Behaviors (+1 more)

### Community 130 - "LinkedIn Search Skill"
Cohesion: 0.20
Nodes (9): Commands, Fetch full job detail, LinkedIn Search Skill, Notes, Output formats, ⚠️ Personal use only, Search job listings, Usage examples (+1 more)

### Community 132 - "PiSessionLike"
Cohesion: 0.12
Nodes (4): PooledSessionAdapter, PiSessionLike, runNoToolExactSmoke(), EmptySession

### Community 133 - "SourcePolicyLedger"
Cohesion: 0.36
Nodes (3): abortReason(), SourcePolicyLedger, waitForDelay()

### Community 134 - "Workflow"
Cohesion: 0.22
Nodes (8): Job Application Assistant, Quick Commands, Reference Files, Step 1: Research & Evaluate Fit, Step 2: Select or Tailor CV, Step 3: Write Cover Letter, Step 4: Interview Preparation, Workflow

### Community 135 - "Usage examples"
Cohesion: 0.22
Nodes (9): Apprentice positions in all of Denmark, Find jobs in zip code 8000, Full details for a specific job posting, IT jobs in Copenhagen, Nursing jobs anywhere in Denmark, Student jobs in Aarhus, Usage examples, What electrician jobs are available? (+1 more)

### Community 136 - "12. Generate CV and cover letter"
Cohesion: 0.25
Nodes (8): 12. Generate CV and cover letter, Compilation and verification, Files, Generation flow, Optional public-web discovery, Templates, Truthfulness, User action

### Community 137 - "5. Core components"
Cohesion: 0.25
Nodes (8): 5.2 Inputs, 5.3 Status marks, 5.4 Summary counters, 5.5 Tables, 5.6 Filter bar, 5.7 Panels and sections, 5.8 Dialogs, 5. Core components

### Community 138 - "Usage examples"
Cohesion: 0.25
Nodes (8): Find data scientist jobs in Copenhagen, Full details for a specific job, Graduate trainee positions for new graduates, IT jobs in Aarhus or Copenhagen, Ph.d. and postdoc positions in research, Recent full-time jobs posted since March 1, Remote IT software jobs, Usage examples

### Community 139 - "Usage examples"
Cohesion: 0.25
Nodes (8): Data engineer jobs in Copenhagen, Find Python jobs posted in the last 7 days, Full-stack developer jobs, page 2, Get full details for a specific job, Graphic designer jobs — all time, by relevance, Jobs posted today across all sectors, Marketing jobs in Aarhus, Usage examples

### Community 140 - "index.md"
Cohesion: 0.23
Nodes (6): Changelog, Unreleased, Ide utama, Implementasi ringkas, Job Sequencer, Prinsip produk

### Community 141 - "22. Roadmap"
Cohesion: 0.29
Nodes (7): 22. Roadmap, Implementation status notation, Phase 0 — Prove Pi and one job source, Phase 1 — Profile, criteria, Scrape Jobs, and ranking, Phase 2 — Generate, approve, and record Applied, Phase 3 — Interview chat and follow-up, Total estimate

### Community 142 - "Repository knowledge map"
Cohesion: 0.29
Nodes (7): Architecture and decisions, Debt and deferred capabilities, Planning artifacts, Product and specifications, Quality, evaluation, and reliability, Repository knowledge map, Security

### Community 143 - "linkedin-search/cli/tests/helpers.ts"
Cohesion: 0.33
Nodes (3): CLI_PATH, CLIResult, runCLI()

### Community 146 - "12. Visual acceptance checklist"
Cohesion: 0.29
Nodes (7): 12. Visual acceptance checklist, Applications, Forms and settings, Interview, Jobs, Quality bar, Shell

### Community 147 - "7. States"
Cohesion: 0.29
Nodes (7): 7. States, Empty, Error, Loading, Success, Unsaved, Zero filtered results

### Community 149 - "linkedin-search/cli/src/cli.ts"
Cohesion: 0.14
Nodes (24): Flags, main(), parseFlags(), DetailOpts, normalizeId(), runDetail(), buildUrl(), renderTable() (+16 more)

### Community 150 - "freehire-cli"
Cohesion: 0.29
Nodes (6): Commands, freehire-cli, Installation, Quick examples, Search flags, Self-hosting / base URL

### Community 151 - "Verify Job Sequencer"
Cohesion: 0.29
Nodes (6): Cleanup, Doctor, Drive, Evidence, Launch, Verify Job Sequencer

### Community 153 - "9. Scrape Jobs"
Cohesion: 0.33
Nodes (6): 9. Scrape Jobs, Adaptive custom tools, Pi behavior, Structured result, User experience, Validation and persistence

### Community 154 - "Configure Pi authentication"
Cohesion: 0.50
Nodes (4): Check provider readiness, Configure Pi authentication, Option A — Pi login (recommended), Option B — environment variable

### Community 156 - "3. Design tokens"
Cohesion: 0.33
Nodes (6): 3.1 Color, 3.2 Typography, 3.3 Spacing, 3.4 Shape and depth, 3.5 Motion, 3. Design tokens

### Community 157 - "5.1 Buttons"
Cohesion: 0.33
Nodes (6): 5.1 Buttons, Danger, Ghost, Primary, Secondary, Signal

### Community 159 - "`search` — Search job listings"
Cohesion: 0.33
Nodes (6): Example, Field details, Flags, Response shape, RSS Parsing, `search` — Search job listings

### Community 160 - "linkedin-cli"
Cohesion: 0.33
Nodes (5): Commands, Installation, linkedin-cli, Quick examples, Search flags

### Community 161 - "14. Interview practice"
Cohesion: 0.40
Nodes (5): 14. Interview practice, Chat API shape, Chat behavior, Chat context, PHRASE

### Community 162 - "16. Pi SDK integration"
Cohesion: 0.40
Nodes (5): 16. Pi SDK integration, Concurrency, Provider switching, Resource policy, Session types

### Community 163 - "27. Changelog"
Cohesion: 0.33
Nodes (6): 27. Changelog, v1.0, v1.1, v1.2, v1.3, v1.4

### Community 165 - "LinkedIn Jobs URL Reference"
Cohesion: 0.40
Nodes (4): Detail, LinkedIn Jobs URL Reference, Notes, Search

### Community 166 - "10. Jobs dashboard"
Cohesion: 0.40
Nodes (5): 10. Jobs dashboard, All jobs table, Japan visa employer category, Job detail, Selection

### Community 167 - "21. Tests"
Cohesion: 0.50
Nodes (4): 21. Tests, Browser smoke, Live tests, Required tests

### Community 170 - "10. Responsive acceptance"
Cohesion: 0.50
Nodes (4): 10. Responsive acceptance, ≥ 1200px, 760–1199px, < 760px

### Community 171 - "1. Design direction"
Cohesion: 0.50
Nodes (4): 1. Design direction, Explicit anti-slop rules, Personality, Working title: Tracker

### Community 172 - "2. Information architecture"
Cohesion: 0.50
Nodes (4): 2. Information architecture, Canonical routes, Desktop shell, Mobile shell

### Community 173 - "4. Application shell"
Cohesion: 0.50
Nodes (4): 4.1 Product rail, 4.2 Utility header, 4.3 Global run strip, 4. Application shell

### Community 174 - "6.3 Applications"
Cohesion: 0.50
Nodes (4): 6.3 Applications, Application card anatomy, Document review, Kanban structure

### Community 176 - "DISK profile"
Cohesion: 0.25
Nodes (5): DISK profile, Driving it with control-job-sequencer, Gotchas, How to get to it (user POV), Sub-features

### Community 177 - "ORDER applications"
Cohesion: 0.33
Nodes (5): Driving it with control-job-sequencer, Gotchas, How to get to it (user POV), ORDER applications, Sub-features

### Community 178 - "13. Human approval and manual application"
Cohesion: 0.67
Nodes (3): 13. Human approval and manual application, Approval, Manual application

### Community 180 - "PATTERN jobs"
Cohesion: 0.33
Nodes (5): Driving it with control-job-sequencer, Gotchas, How to get to it (user POV), PATTERN jobs, Sub-features

### Community 182 - "Job Sequencer verification map"
Cohesion: 0.33
Nodes (6): Baseline preconditions, Driving conventions, Feature entry contract, Features, Job Sequencer verification map, Proof and skip reporting

### Community 184 - "Tracker shell"
Cohesion: 0.40
Nodes (5): Driving it with control-job-sequencer, Gotchas, How to get to it (user POV), Sub-features, Tracker shell

### Community 185 - "telemetry.ts"
Cohesion: 0.39
Nodes (11): getTelemetryMode(), isSensitiveField(), metadataValue(), redactedText(), redactValue(), sha256(), telemetryAssistantPayload(), TelemetryMode (+3 more)

### Community 186 - "Rencana migrasi backend agent ke Qoder"
Cohesion: 0.18
Nodes (10): 0. Tetapkan target dan buktikan kelayakan, 1. Ganti runtime tanpa mengubah aturan produk, 2. Selesaikan alur yang punya state panjang, 3. Pulihkan pembuktian deterministik, Keputusan yang direkomendasikan, Peluang optimasi setelah paritas terbukti, Peta implementasi saat ini, Rencana kerja di branch SDK (+2 more)

### Community 192 - "8. Profile and criteria"
Cohesion: 0.50
Nodes (4): 8. Profile and criteria, Profile, Runtime settings, Search preferences

## Knowledge Gaps
- **37 isolated node(s):** `word-extractor`, `zod`, `@types/node`, `@types/react`, `@types/react-dom` (+32 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1574 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **10 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `detail()` connect `detail` to `linkedin-cli`, `LinkedIn Search Skill`, `jobindex-cli`, `Filter Reference Tables`, `Jobnet-Search Skill`, `agent-search.test.ts`, `Jobdanmark Search Skill`, `freehire Search Skill`, `freehire-cli`, `jobdanmark-cli`, `jobnet-cli`, `freehire.dev API reference`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Are the 8 inferred relationships involving `buildServer()` (e.g. with `Launch` and `.cancel()`) actually correct?**
  _`buildServer()` has 8 INFERRED edges - model-reasoned connections that need verification._
- **What connects `word-extractor`, `zod`, `@types/node` to the rest of the system?**
  _37 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `trajectory.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05733482642777156 - nodes in this community are weakly interconnected._
- **Why does `Job Sequencer — PRD v1.4` connect `Job Sequencer — PRD v1.2` to `8. Profile and criteria`, `14. Interview practice`, `16. Pi SDK integration`, `27. Changelog`, `10. Jobs dashboard`, `21. Tests`, `12. Generate CV and cover letter`, `index.md`, `22. Roadmap`, `13. Human approval and manual application`, `9. Scrape Jobs`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `AgentSearchState` (e.g. with `Baseline yang sudah diverifikasi` and `1. Ganti runtime tanpa mengubah aturan produk`) actually correct?**
  _`AgentSearchState` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `ref_zod` be split into smaller, more focused modules?**
  _Cohesion score 0.1111111111111111 - nodes in this community are weakly interconnected._