import { spawn, type ChildProcess } from "node:child_process";
import { createServer as createNetServer } from "node:net";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";
import type { Page } from "playwright";
import { expect } from "playwright/test";
import { buildServer } from "../src/server/app.js";
import { writeSettings, writeStructuredProfile } from "../src/server/config.js";
import { appendRunTrajectoryEvent, finishRun, insertRun, listJobs, openDatabase, persistScrape, setJobStage } from "../src/server/db.js";
import { createEmptyProfile } from "../src/shared.js";
import type { ApplicationStrategy, CVDocument } from "../src/server/agents/types.js";
import type { RunStrategistInput } from "../src/server/agents/strategist.js";
import type { RunWriterInput } from "../src/server/agents/writer.js";
import type { ManualJobImportResult } from "../src/server/manual-job.js";
import type { CommandRunner } from "../src/server/documents.js";

const fixtures = [
  {
    sourceId: "tracker-browser-job",
    source: "freehire",
    url: "https://example.test/tracker-browser-job",
    company: "Tracker Example",
    role: "Platform Engineer",
    location: "Remote",
    posting: "Operate the platform.\n\nImprove reliability.",
    score: 88,
    reason: "Platform reliability matches the reviewed profile.",
    strengths: ["Reliability"],
    gaps: ["Cloud scope is not stated."],
  },
  {
    sourceId: "tracker-browser-job-two",
    source: "freehire",
    url: "https://example.test/tracker-browser-job-two",
    company: "Tracker Backend",
    role: "Backend Engineer",
    location: "Remote",
    posting: "Build reliable services.",
    score: 72,
    reason: "Backend experience matches the reviewed profile.",
    strengths: ["Backend"],
    gaps: ["Scale is not stated."],
  },
  {
    sourceId: "tracker-browser-lifecycle",
    source: "freehire",
    url: "https://example.test/tracker-browser-lifecycle",
    company: "Tracker Lifecycle",
    role: "Senior Backend Engineer",
    location: "Remote",
    posting: "Build and operate reliable backend services.",
    score: 85,
    reason: "Backend reliability experience is a strong fit.",
    strengths: ["Backend", "Reliability"],
    gaps: [],
  },
];

const manualPostingFixture = "Tracker Manual\nSite Reliability Engineer\nRemote\n\nOwn resilient systems and improve service reliability.";
const manualImportFixture: ManualJobImportResult = {
  inputType: "text",
  url: "manual://tracker-browser-manual",
  job: {
    company: "Tracker Manual",
    role: "Site Reliability Engineer",
    location: "Remote",
    posting: "Own resilient systems and improve service reliability.",
    sourceUrl: "",
    score: 91,
    reason: "Reliability work matches the smoke profile.",
    strengths: ["Reliability"],
    gaps: ["Cloud scope is not stated."],
  },
};

const smokeSettings = {
  provider: "job-sequencer-faux",
  model: "fixture",
  source: "freehire" as const,
  enabledSources: ["freehire"],
  customSources: [],
  sourceMaxAgeDays: { freehire: 9999, linkedin: 9999, tokyodev: 45, "japan-dev": 45 },
  scoreThreshold: 60,
  maxResults: 50,
  cvPages: 2,
  coverLetterPages: 1,
};

async function freePort() {
  const probe = createNetServer();
  await new Promise<void>((resolve, reject) => { probe.once("error", reject); probe.listen(0, "127.0.0.1", () => resolve()); });
  const address = probe.address();
  if (!address || typeof address === "string") throw new Error("Could not reserve Tracker browser smoke port");
  const port = address.port;
  await new Promise<void>((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function waitForFrontend(port: number) {
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/`)).ok) return; } catch { /* Vite is still starting. */ }
    await delay(50);
  }
  throw new Error("Tracker smoke frontend did not start.");
}

async function openTracker(page: Page, base: string, hash = "") {
  await page.goto(`${base}/${hash}`);
  await page.locator(".studio").waitFor();
}

async function assertNoOverflow(page: Page, label: string) {
  const geometry = await page.evaluate(() => ({
    documentWidth: document.documentElement.clientWidth,
    pageWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
  }));
  if (geometry.pageWidth > geometry.documentWidth + 1 || geometry.bodyWidth > geometry.documentWidth + 1) {
    throw new Error(`Tracker horizontal overflow at ${label}: ${JSON.stringify(geometry)}`);
  }
}
async function assertFailedAdaptiveFunnel(page: Page) {
  const funnel = page.locator('[aria-label="Discovery funnel"]');
  await expect(funnel.locator(".trace-meta-item").filter({ hasText: /^Duplicates removed/ }).locator("strong")).toHaveText("3");
  for (const [label, sources] of [
    ["Required sources", "freehire, linkedin, tokyodev"],
    ["Searched sources", "freehire, linkedin"],
    ["Unavailable sources", "freehire"],
    ["Unsearched sources", "tokyodev"],
  ]) {
    const valuePattern = new RegExp(`^${label}`);
    await expect(funnel.locator(".trace-meta-item").filter({ hasText: valuePattern }).locator("strong")).toHaveText(sources);
  }
}

const fakeRunner: CommandRunner = async () => ({ code: 0, stdout: "", stderr: "" });
const generationRunner: CommandRunner = async (executable, _args, _timeout, cwd) => {
  if (executable === "lualatex") await writeFile(join(cwd!, "cv.pdf"), "pdf");
  if (executable === "xelatex") await writeFile(join(cwd!, "cover-letter.pdf"), "pdf");
  if (executable === "pdfinfo") return { code: 0, stdout: "Pages: 1\n", stderr: "" };
  if (executable === "pdftotext") return { code: 0, stdout: "generated document person@example.test +62 812 3456 7890", stderr: "" };
  return { code: 0, stdout: "", stderr: "" };
};
const dataDir = await mkdtemp(join(tmpdir(), "pjs-tracker-browser-"));
await writeSettings(dataDir, smokeSettings);
const smokeProfile = createEmptyProfile();
smokeProfile.identity.headline = "Backend Engineer";
smokeProfile.identity.email = "person@example.test";
smokeProfile.identity.phone = "+62 812 3456 7890";
smokeProfile.identity.summary = "TypeScript backend engineer focused on reliable services. ".repeat(250);
await writeStructuredProfile(dataDir, smokeProfile);
const db = openDatabase(":memory:");
persistScrape(db, { jobs: fixtures });
const seededJob = listJobs(db).find((job) => job.source_id === fixtures[0].sourceId);
if (!seededJob) throw new Error("Tracker smoke fixture job was not persisted");
for (const stage of ["Selected", "Drafting", "Ready", "Applied"] as const) setJobStage(db, seededJob.id, stage);
const selectedJob = listJobs(db).find((job) => job.source_id === fixtures[1].sourceId);
if (!selectedJob) throw new Error("Tracker smoke second fixture job was not persisted");
setJobStage(db, selectedJob.id, "Selected");
const traceRunId = "tracker-browser-adaptive";
insertRun(db, { id: traceRunId, workflow: "scrape", status: "running", provider: "fixture", model: "adaptive", startedAt: "2026-08-20T00:00:00.000Z" });
appendRunTrajectoryEvent(db, traceRunId, { kind: "lifecycle", type: "run_started", timestamp: "2026-08-20T00:00:00.000Z", payload: { workflow: "scrape" } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "lifecycle", type: "search_started", timestamp: "2026-08-20T00:00:01.000Z", payload: { attemptId: "search-1", operation: "search", status: "started", source: "freehire", query: "backend broad", location: "Remote", intent: "discover", repeatCount: 0, requestedLimit: 2, remaining: { maxSearchCalls: 3, maxDetailCalls: 3, maxTotalResults: 5, maxRunDurationMs: 11000 } } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "lifecycle", type: "search_completed", timestamp: "2026-08-20T00:00:02.000Z", durationMs: 1000, payload: { attemptId: "search-1", operation: "search", status: "completed", source: "freehire", query: "backend broad", location: "Remote", resultCount: 2, uniqueResultCount: 1, duplicateCount: 1, promisingResultCount: 0, counts: { discovered: 2, unique: 1 }, remaining: { maxSearchCalls: 3, maxDetailCalls: 3, maxTotalResults: 3, maxRunDurationMs: 10000 } } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "lifecycle", type: "search_started", timestamp: "2026-08-20T00:00:03.000Z", payload: { attemptId: "search-2", operation: "search", status: "started", source: "freehire", query: "platform engineer", location: "Remote", intent: "adapt", repeatCount: 0, requestedLimit: 2, remaining: { maxSearchCalls: 2, maxDetailCalls: 3, maxTotalResults: 3, maxRunDurationMs: 9000 } } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "lifecycle", type: "search_completed", timestamp: "2026-08-20T00:00:04.000Z", durationMs: 1000, payload: { attemptId: "search-2", operation: "search", status: "completed", source: "freehire", query: "platform engineer", location: "Remote", resultCount: 2, uniqueResultCount: 2, duplicateCount: 0, promisingResultCount: 2, counts: { discovered: 4, unique: 3 }, remaining: { maxSearchCalls: 2, maxDetailCalls: 3, maxTotalResults: 1, maxRunDurationMs: 8000 } } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "lifecycle", type: "search_state_inspected", timestamp: "2026-08-20T00:00:05.000Z", payload: { counts: { discovered: 4, unique: 3, enriched: 0 }, coverage: { "role:platform engineer": "good", "location:remote": "medium" }, coverageSufficient: false, marginalUtility: { score: 1, recentSearches: 2, recentUniqueJobs: 3, recentPromisingJobs: 2, repeatedZeroYieldSearches: 0, status: "medium", recommendation: "Enrich promising candidates." }, remaining: { maxSearchCalls: 2, maxDetailCalls: 3, maxTotalResults: 1, maxRunDurationMs: 7000 }, termination: null } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "lifecycle", type: "detail_started", timestamp: "2026-08-20T00:00:06.000Z", payload: { attemptId: "detail-3", operation: "detail", status: "started", source: "freehire", sourceId: "tracker-browser-job", resultId: "tracker-browser-job", remaining: { maxSearchCalls: 2, maxDetailCalls: 2, maxTotalResults: 1, maxRunDurationMs: 6000 } } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "lifecycle", type: "detail_completed", timestamp: "2026-08-20T00:00:08.000Z", durationMs: 2000, payload: { attemptId: "detail-3", operation: "detail", status: "completed", source: "freehire", sourceId: "tracker-browser-job", resultId: "tracker-browser-job", postingLength: 86, enrichedCount: 1, promising: true, counts: { discovered: 4, unique: 3, enriched: 1 }, remaining: { maxSearchCalls: 2, maxDetailCalls: 2, maxTotalResults: 1, maxRunDurationMs: 4000 } } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "error", type: "search_budget_rejected", timestamp: "2026-08-20T00:00:08.500Z", payload: { attemptId: null, operation: "search", status: "rejected", source: "freehire", query: "platform engineer", location: "Remote", reason: "maxSearchCalls", errorCategory: "budget", remaining: { maxSearchCalls: 0, maxDetailCalls: 2, maxTotalResults: 1, maxRunDurationMs: 3500 } } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "error", type: "detail_provenance_rejected", timestamp: "2026-08-20T00:00:09.000Z", payload: { operation: "detail", source: "freehire", resultIdLength: 120, reason: "not_returned", error: "authorization: Bearer smoke-secret-value" } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "lifecycle", type: "search_funnel", timestamp: "2026-08-20T00:00:09.500Z", payload: { enabledSources: ["freehire"], sourceAttempts: { freehire: 2 }, queriesBySource: { freehire: ["backend broad", "platform engineer"] }, pagesBySource: { freehire: [1] }, rawHits: 4, uniqueHits: 3, promisingHits: 2, duplicatesRemoved: 1, candidatesAfterCheapFiltering: 3, detailFetches: 1, selectedJobs: 2, stopReason: "budget_exhausted", sources: { freehire: { searches: 2, queries: ["backend broad", "platform engineer"], pages: [1], rawHits: 4, uniqueHits: 3, promisingHits: 2, duplicatesRemoved: 1, duplicateRate: 0.25, averageYield: 1.5, lastYield: 2, queryHistory: [] } } } });
appendRunTrajectoryEvent(db, traceRunId, { kind: "lifecycle", type: "search_finished", timestamp: "2026-08-20T00:00:10.000Z", payload: { reason: "Coverage sufficient after adaptive query.", reasonCategory: "coverage_sufficient", unresolvedGoals: [], counts: { discovered: 4, unique: 3, enriched: 1 }, remaining: { maxSearchCalls: 2, maxDetailCalls: 2, maxTotalResults: 1, maxRunDurationMs: 2000 } } });
finishRun(db, traceRunId, "succeeded", null, null, null, "2026-08-20T00:00:12.000Z");
const failedTraceRunId = "tracker-browser-adaptive-failed";
const failedTraceFunnel = {
  enabledSources: ["freehire", "linkedin", "tokyodev"],
  sourceAttempts: { freehire: 1, linkedin: 1, tokyodev: 0 },
  queriesBySource: { freehire: ["backend"], linkedin: ["platform engineer"], tokyodev: [] },
  pagesBySource: { freehire: [1], linkedin: [1], tokyodev: [] },
  rawHits: 5,
  uniqueHits: 2,
  promisingHits: 1,
  duplicatesRemoved: 3,
  candidatesAfterCheapFiltering: 2,
  detailFetches: 0,
  selectedJobs: 0,
  stopReason: "all_sources_failed",
  sourceCoverage: {
    required: ["freehire", "linkedin", "tokyodev"],
    searched: ["freehire", "linkedin"],
    unavailable: ["freehire"],
    unsearched: ["tokyodev"],
  },
  sources: {},
};
insertRun(db, { id: failedTraceRunId, workflow: "scrape", status: "running", provider: "fixture", model: "adaptive", startedAt: "2026-08-20T00:01:00.000Z" });
appendRunTrajectoryEvent(db, failedTraceRunId, { kind: "lifecycle", type: "run_started", timestamp: "2026-08-20T00:01:00.000Z", payload: { workflow: "scrape" } });
appendRunTrajectoryEvent(db, failedTraceRunId, { kind: "lifecycle", type: "search_funnel", timestamp: "2026-08-20T00:01:05.000Z", payload: failedTraceFunnel });
finishRun(db, failedTraceRunId, "failed", { jobsFound: 0, recommended: 0, discarded: 0, duplicatesSkipped: 3, errors: ["Adaptive source search failed."], warnings: [], funnel: failedTraceFunnel }, "Adaptive source search failed.", "all_sources_failed", "2026-08-20T00:01:06.000Z");
const lifecycleJob = listJobs(db).find((job) => job.source_id === fixtures[2].sourceId);
if (!lifecycleJob) throw new Error("Tracker smoke lifecycle fixture job was not persisted");
let modelCatalog = [
  { provider: smokeSettings.provider, id: "fixture", name: "Fixture" },
  { provider: "smoke-arbitrary-provider", id: "fixture", name: "Fixture from another provider" },
  { provider: "smoke-arbitrary-provider", id: "other", name: "Other fixture" },
];
let holdModelCatalog = false;
let modelCatalogFails = false;
let releaseModelCatalog: (() => void)[] = [];

const app = await buildServer({
  dataDir,
  db,
  documentStatusRunner: fakeRunner,
  commandRunner: generationRunner,
  strategist: async (input: RunStrategistInput): Promise<ApplicationStrategy> => {
    const ref = input.context.evidenceBank.items[0]!.ref;
    return { positioning: "Backend engineer.", targetRole: "Engineer", primarySellingPoints: [{ angle: "Reliable services", evidenceRefs: [ref] }], requirements: [{ requirement: "Backend", importance: "critical", candidateFit: "strong", evidenceRefs: [ref] }], narrativeGuidance: ["Lead with reliable services."], deEmphasize: [], genuineGaps: [], rankDisagreements: [] };
  },
  writer: async (input: RunWriterInput): Promise<CVDocument> => {
    const ref = input.context.evidenceBank.items[0]!.ref;
    return { summary: { text: "Backend engineer.", evidenceRefs: [ref] }, experiences: [], skillIds: [], projects: [], coverLetter: { subject: "Engineer", paragraphs: [{ text: "I build reliable services.", evidenceRefs: [ref] }] } };
  },
  auditor: async () => ({ issues: [] }),
  critic: async () => ({ score: 8, issues: [], summary: "Ready." }),
  interviewExecutor: async ({ onDelta }) => {
    const response = "Tell me about a reliability improvement you shipped.";
    onDelta?.(response);
    return response;
  },
  followUpExecutor: async () => "Thanks for the interview. I appreciated the discussion about reliability and backend systems.",
  availableModels: async () => {
    if (holdModelCatalog) await new Promise<void>((resolve) => { releaseModelCatalog.push(resolve); });
    if (modelCatalogFails) throw new Error("fixture catalog failure");
    return modelCatalog;
  },
  manualImporter: async (input) => {
    const url = input.trim();
    if (!/^https?:\/\/\S+$/i.test(url)) return manualImportFixture;
    const suffix = url.endsWith("/one") ? "One" : "Two";
    return {
      ...manualImportFixture,
      inputType: "url",
      url,
      job: { ...manualImportFixture.job, company: `Tracker Batch ${suffix}`, sourceUrl: url },
    };
  },
  projectRoot: process.cwd(),
});
let frontend: ChildProcess | undefined;
const releaseHeldSettingsResponses: (() => void)[] = [];
const browser = await chromium.launch({ headless: true });
try {
  await app.listen({ host: "127.0.0.1", port: 0 });
  const address = app.server.address();
  if (!address || typeof address === "string") throw new Error("Could not determine Tracker smoke API port");
  const frontendPort = await freePort();
  frontend = spawn(process.execPath, [join(process.cwd(), "node_modules", "vite", "bin", "vite.js"), "--host", "127.0.0.1", "--port", String(frontendPort)], { cwd: process.cwd(), env: { ...process.env, API_PORT: String(address.port) }, stdio: "ignore", windowsHide: true });
  await waitForFrontend(frontendPort);

  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const requestFailures: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    // The preference-load gate and the model-catalog error fixture deliberately serve 500s.
    if (message.location()?.url?.includes("/api/criteria") || (modelCatalogFails && message.location()?.url?.includes("/api/ai/models"))) return;
    consoleErrors.push(`${message.text()} (${message.location()?.url ?? "unknown URL"})`);
  });
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText;
    if (request.url().endsWith("/audio/workflow-run.mp3") && failure === "net::ERR_ABORTED") return;
    requestFailures.push(`${request.url()} — ${failure ?? "unknown"}`);
  });
  const base = `http://127.0.0.1:${frontendPort}`;

  await openTracker(page, base);
  await expect(page).toHaveTitle("TRACKER - Job Sequencer");
  await page.locator(".panel-h").filter({ hasText: "PATTERN 00" }).waitFor();
  await expect(page.locator(".pat-chain")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Arm", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Stop", exact: true })).toHaveCount(0);
  await expect(page.locator(".transport-meta")).toContainText("Ctrl+K");
  await expect(page.locator(".modes a", { hasText: "SAMPLE" })).toHaveCount(0);
  await expect(page.locator(".workflow-rack")).toBeVisible();
  await page.getByRole("button", { name: "Play scrape" }).click();
  await expect(page.locator(".ask").getByRole("heading", { name: "Start scrape?" })).toBeVisible();
  await page.locator(".ask").getByRole("button", { name: "No" }).click();
  await expect(page.locator(".ask")).toHaveCount(0);
  await page.request.put(`${base}/api/profile`, { data: { profile: createEmptyProfile() } });
  await page.goto(`${base}/#/disk`);
  await page.locator(".disk-main").waitFor();
  const providerSelect = page.getByRole("combobox", { name: "Provider", exact: true });
  const modelSelect = page.getByLabel("Model");
  await expect(providerSelect.locator("option")).toHaveCount(2);
  await expect(providerSelect).toHaveValue(smokeSettings.provider);
  await expect(providerSelect.locator('option[value="smoke-arbitrary-provider"]')).toHaveCount(1);
  await expect(modelSelect.locator("option")).toHaveCount(2);
  await expect(modelSelect.locator("option").nth(1)).toHaveText("Fixture · fixture");
  await providerSelect.selectOption("smoke-arbitrary-provider");
  await expect(providerSelect).toHaveValue("smoke-arbitrary-provider");
  await expect(modelSelect.locator("option")).toHaveCount(3);
  await expect(modelSelect.locator("option").nth(1)).toHaveText("Fixture from another provider · fixture");
  await expect(modelSelect.locator("option").nth(2)).toHaveText("Other fixture · other");
  await providerSelect.selectOption(smokeSettings.provider);
  await expect(modelSelect.locator("option")).toHaveCount(2);
  await modelSelect.selectOption(smokeSettings.model);
  await expect(modelSelect).toHaveValue(smokeSettings.model);

  holdModelCatalog = true;
  await page.reload();
  await expect.poll(() => releaseModelCatalog.length).toBeGreaterThan(0);
  await expect(providerSelect.locator("option")).toHaveCount(1);
  await expect(providerSelect).toBeDisabled();
  await expect(providerSelect.locator("option").first()).toContainText("checking availability");
  await expect(modelSelect).toBeDisabled();
  await expect(modelSelect.locator("option").nth(1)).toContainText("checking availability");
  const releases = releaseModelCatalog;
  releaseModelCatalog = [];
  holdModelCatalog = false;
  for (const release of releases) release();
  await expect(providerSelect.locator("option")).toHaveCount(2);
  modelCatalog = [];
  await page.reload();
  await expect(providerSelect.locator("option")).toHaveCount(1);
  await expect(providerSelect).toBeDisabled();
  await expect(providerSelect).toHaveValue(smokeSettings.provider);
  await expect(providerSelect.locator("option").first()).toContainText("not authenticated");
  await expect(modelSelect).toBeDisabled();
  await expect(modelSelect).toHaveValue(smokeSettings.model);
  await expect(modelSelect.locator("option").nth(1)).toContainText("unavailable");
  await expect(page.getByRole("button", { name: "Test link" })).toBeDisabled();
  await page.getByLabel("Scrape mode").selectOption("web-discovery");
  await expect(page.getByRole("button", { name: "Write settings" })).toBeDisabled();

  modelCatalogFails = true;
  await page.reload();
  await expect(providerSelect.locator("option")).toHaveCount(1);
  await expect(providerSelect).toBeDisabled();
  await expect(providerSelect.locator("option").first()).toContainText("availability unknown");
  await expect(modelSelect).toBeDisabled();
  await expect(modelSelect).toHaveValue(smokeSettings.model);
  await expect(modelSelect.locator("option").nth(1)).toContainText("availability unknown");

  modelCatalogFails = false;
  modelCatalog = [
    { provider: smokeSettings.provider, id: "fixture", name: "Fixture" },
    { provider: "smoke-arbitrary-provider", id: "fixture", name: "Fixture from another provider" },
    { provider: "smoke-arbitrary-provider", id: "other", name: "Other fixture" },
  ];
  await page.reload();
  await expect(providerSelect.locator("option")).toHaveCount(2);
  await expect(modelSelect.locator("option")).toHaveCount(2);

  await page.getByLabel("Remote-work preference").fill("Remote preferred");
  await page.getByRole("button", { name: "Write to disk", exact: true }).click();
  await expect(page.getByText("Profile written to disk.", { exact: true })).toBeVisible();
  await page.evaluate(() => { window.location.hash = "/pattern"; });
  await page.locator(".panel-h").filter({ hasText: "PATTERN 00" }).waitFor();
  await page.getByRole("button", { name: "Play scrape" }).click();
  await expect(page.locator(".ask").getByRole("button", { name: "Yes · scrape" })).toBeVisible();
  await page.locator(".ask").getByRole("button", { name: "No" }).click();
  await page.request.put(`${base}/api/profile`, { data: { profile: smokeProfile } });

  const routes = [
    { hash: "#/pattern", marker: ".panel-h", text: "PATTERN 00" },
    { hash: "#/order", marker: ".order-panel", text: "ORDER LIST" },
    { hash: `#/phrase/${seededJob.id}`, marker: ".phrase-panel", text: "PHRASE" },
    { hash: `#/sample/${seededJob.id}`, marker: ".sample-panel", text: "SAMPLE" },
    { hash: "#/disk", marker: ".disk-main", text: "DISK" },
    { hash: "#/trace", marker: ".trace-panel", text: "TRACE" },
  ];

  for (const route of routes) {
    await openTracker(page, base, route.hash);
    await page.locator(route.marker).filter({ hasText: route.text }).waitFor({ state: "visible", timeout: 30_000 });
    await assertNoOverflow(page, `desktop ${route.hash}`);
  }
  await openTracker(page, base, `#/trace/${traceRunId}`);
  await expect(page.locator(".trace-observability")).toBeVisible();
  await expect(page.locator(".trace-observability")).toContainText("Unique jobs");
  await expect(page.locator(".trace-observability")).toContainText("Search calls");
  for (const label of ["Discovery funnel", "Enabled sources", "Source attempts", "Queries used", "Pages visited", "Raw hits", "Unique hits", "Promising hits", "Duplicates removed", "Cheap candidates", "Detail fetches", "Selected jobs", "Stop reason"]) await expect(page.locator(".trace-observability")).toContainText(label);
  await expect(page.locator(".trace-observability")).toContainText("platform engineer");
  await expect(page.locator(".trace-observability")).toContainText("Coverage sufficient");
  await expect(page.locator(".trace-observability")).toContainText("budget");
  await expect(page.locator(".trace-observability")).not.toContainText("smoke-secret-value");
  await assertNoOverflow(page, "desktop #/trace/adaptive");
  await openTracker(page, base, `#/trace/${failedTraceRunId}`);
  await expect(page.locator(".trace-observability")).toBeVisible();
  await assertFailedAdaptiveFunnel(page);
  await assertNoOverflow(page, "desktop #/trace/adaptive-failed");

  await openTracker(page, base, "#/pattern");
  await page.getByRole("button", { name: "Collapse workflow rack" }).click();
  await expect(page.getByRole("button", { name: "Open workflow rack" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#workflow-rack")).toBeHidden();
  await page.getByRole("button", { name: "Open workflow rack" }).click();
  await expect(page.locator("#workflow-rack")).toBeVisible();
  const patternTable = page.getByRole("table", { name: /Job pattern/ });
  const fitHeader = patternTable.locator("th", { hasText: "FIT" });
  await expect(fitHeader).toHaveAttribute("aria-sort", "none");
  await expect(fitHeader.getByRole("button", { name: "FIT" })).toBeVisible();
  await expect(patternTable.locator("th", { hasText: "ROW" }).getByRole("button")).toHaveCount(0);
  await patternTable.getByRole("button", { name: "FIT" }).click();
  await expect(fitHeader).toHaveAttribute("aria-sort", "ascending");
  await expect(fitHeader.getByRole("button")).toContainText("↑");
  await expect(patternTable.locator("tbody tr").first().locator("td.fit")).toContainText("72");
  await patternTable.getByRole("button", { name: "FIT" }).click();
  await expect(fitHeader).toHaveAttribute("aria-sort", "descending");
  await expect(fitHeader.getByRole("button")).toContainText("↓");
  await expect(patternTable.locator("tbody tr").first().locator("td.fit")).toContainText("88");
  await page.locator(".agent").waitFor();
  const agentSeparator = page.getByRole("separator", { name: "Resize agent panel" });
  await agentSeparator.focus();
  await agentSeparator.press("ArrowLeft");
  await expect(agentSeparator).toHaveAttribute("aria-valuenow", "296");
  await agentSeparator.press("Home");
  await expect(agentSeparator).toHaveAttribute("aria-valuenow", "260");
  await agentSeparator.press("End");
  await expect(agentSeparator).toHaveAttribute("aria-valuenow", "420");
  await page.getByRole("button", { name: "Collapse agent panel" }).click();
  await expect(page.getByRole("button", { name: "Open agent panel" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#agent-panel")).toBeHidden();
  await agentSeparator.focus();
  await agentSeparator.press("ArrowRight");
  await expect(page.locator("#agent-panel")).toBeVisible();
  const agentBeforeDrag = Number(await agentSeparator.getAttribute("aria-valuenow"));
  const agentSeparatorBox = await agentSeparator.boundingBox();
  if (!agentSeparatorBox) throw new Error("Tracker AGENT resize affordance has no box");
  await page.mouse.move(agentSeparatorBox.x + agentSeparatorBox.width / 2, agentSeparatorBox.y + 12);
  await page.mouse.down();
  await page.mouse.move(agentSeparatorBox.x - 32, agentSeparatorBox.y + 12);
  await page.mouse.up();
  await expect.poll(async () => Number(await agentSeparator.getAttribute("aria-valuenow"))).toBeGreaterThan(agentBeforeDrag);

  const addJob = page.getByRole("button", { name: "ADD JOB" });
  await expect(addJob).toBeVisible();
  await addJob.click();
  const manualDialog = page.getByRole("dialog", { name: "Add job manually" });
  await expect(manualDialog).toBeVisible();
  const manualInput = page.getByLabel("Job URL or pasted posting");
  await expect(manualInput).toBeVisible();
  await manualDialog.getByRole("button", { name: "Add job", exact: true }).click();
  await expect(manualDialog.getByRole("alert")).toContainText("Enter a posting URL or paste job text.");
  await page.keyboard.press("Escape");
  await expect(manualDialog).toBeHidden();
  await addJob.click();
  await manualInput.fill(manualPostingFixture);
  await manualDialog.getByRole("button", { name: "Add job", exact: true }).click();
  await expect(manualDialog).toBeHidden();
  await expect(patternTable.locator("tbody tr").filter({ hasText: "Tracker Manual" })).toBeVisible({ timeout: 30_000 });
  await addJob.click();
  const batchInput = page.getByLabel("Job links");
  await batchInput.fill("https://example.test/tracker-browser-batch/one\nhttps://example.test/tracker-browser-batch/two");
  await manualDialog.getByRole("button", { name: "Import links", exact: true }).click();
  await expect(manualDialog).toBeHidden();
  await expect(patternTable.locator("tbody tr").filter({ hasText: "Tracker Batch One" })).toBeVisible({ timeout: 30_000 });
  await expect(patternTable.locator("tbody tr").filter({ hasText: "Tracker Batch Two" })).toBeVisible({ timeout: 30_000 });
  await addJob.click();
  const rejectedBatch = "https://example.test/tracker-browser-batch/one\nftp://example.test/tracker-browser-batch/invalid";
  await batchInput.fill(rejectedBatch);
  await manualDialog.getByRole("button", { name: "Import links", exact: true }).click();
  await expect(manualDialog).toBeVisible();
  await expect(manualDialog.getByRole("alert")).toContainText("Link 1: A job with this URL already exists.");
  await expect(batchInput).toHaveValue(rejectedBatch);
  await expect(manualInput).toHaveAttribute("aria-invalid", "false");
  await expect(batchInput).toHaveAttribute("aria-invalid", "true");
  await manualDialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(manualDialog).toBeHidden();

  await openTracker(page, base, `#/sample/${seededJob.id}`);
  await expect(page.locator(".modes a", { hasText: "SAMPLE" })).toBeVisible();
  await page.locator(".sample-aside").waitFor();
  await expect(page.locator(".sample-panel .sample-verification")).toHaveCount(1);
  await expect(page.locator(".sample-panel .sample-document-summary")).toHaveCount(0);
  await expect(page.locator(".sample-aside .sample-document-summary")).toHaveCount(1);
  const separator = page.getByRole("separator", { name: "Resize inspector" });
  await separator.focus();
  await separator.press("ArrowLeft");
  await expect(separator).toHaveAttribute("aria-valuenow", "296");
  await page.getByRole("button", { name: "Collapse inspector" }).click();
  await expect(page.getByRole("button", { name: "Open inspector" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#sample-inspector")).toBeHidden();
  await separator.focus();
  await separator.press("ArrowLeft");
  await expect(page.locator("#sample-inspector")).toBeVisible();
  const beforeDrag = Number(await separator.getAttribute("aria-valuenow"));
  const separatorBox = await separator.boundingBox();
  if (!separatorBox) throw new Error("Tracker inspector resize affordance has no box");
  await page.mouse.move(separatorBox.x + separatorBox.width / 2, separatorBox.y + 12);
  await page.mouse.down();
  await page.mouse.move(separatorBox.x - 32, separatorBox.y + 12);
  await page.mouse.up();
  await expect.poll(async () => Number(await separator.getAttribute("aria-valuenow"))).toBeGreaterThan(beforeDrag);

  await openTracker(page, base, "#/disk");
  await page.locator(".disk-tune-panel").waitFor();
  const diskSeparator = page.getByRole("separator", { name: "Resize fine-tune sidebar" });
  await diskSeparator.focus();
  await diskSeparator.press("ArrowLeft");
  await expect(diskSeparator).toHaveAttribute("aria-valuenow", "296");
  await page.getByRole("button", { name: "Collapse fine-tune sidebar" }).click();
  await expect(page.getByRole("button", { name: "Open fine-tune sidebar" })).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator("#disk-tune")).toBeHidden();
  await diskSeparator.focus();
  await diskSeparator.press("ArrowRight");
  await expect(page.locator("#disk-tune")).toBeVisible();
  const diskBeforeDrag = Number(await diskSeparator.getAttribute("aria-valuenow"));
  const diskSeparatorBox = await diskSeparator.boundingBox();
  if (!diskSeparatorBox) throw new Error("Tracker DISK resize affordance has no box");
  await page.mouse.move(diskSeparatorBox.x + diskSeparatorBox.width / 2, diskSeparatorBox.y + 12);
  await page.mouse.down();
  await page.mouse.move(diskSeparatorBox.x - 32, diskSeparatorBox.y + 12);
  await page.mouse.up();
  await expect.poll(async () => Number(await diskSeparator.getAttribute("aria-valuenow"))).toBeGreaterThan(diskBeforeDrag);
  await page.getByRole("button", { name: "D·PREF", exact: true }).click();
  await expect(page.getByRole("heading", { name: "BANK D · SEARCH PREFS" })).toBeVisible();
  for (const label of ["Preferred roles (optional)", "Preferred locations (optional)", "Preferred keywords (optional)", "Preferred employment types (optional)", "Remote-only hard constraint"]) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }

  await openTracker(page, base, "#/order/follow");
  await page.locator(".order-board").waitFor();
  await expect(page.locator(".reco")).toContainText("Generate");
  await expect(page.locator(".reco button", { hasText: "Accept · generate" })).toBeVisible();
  await expect(page.locator(".reco .conf")).toHaveCount(0);
  const desktopBoard = await page.locator(".order-list").evaluate((element) => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth }));
  if (desktopBoard.scrollWidth <= desktopBoard.clientWidth) throw new Error(`ORDER board is not horizontally scrollable: ${JSON.stringify(desktopBoard)}`);

  // ORDER: RECO/CUT columns, then the row popup replaces navigation to SAMPLE.
  // RECO holds 4 rows here: the lifecycle fixture (85) plus the three 91-score manual
  // imports from above. fixtures[0] walked to Applied and fixtures[1] sits in Selected.
  await openTracker(page, base, "#/order");
  await page.locator(".order-board").waitFor();
  await expect(page.locator(".order-slot__title h2", { hasText: "RECO" })).toBeVisible();
  await expect(page.locator(".order-slot__title h2", { hasText: "CUT" })).toBeVisible();
  await expect(page.locator(".order-pos", { hasText: "B00" })).toHaveCount(1);
  await expect(page.locator(".order-pos", { hasText: "B07" })).toHaveCount(1);
  await expect(page.locator(".order-slot")).toHaveCount(8);

  // Every fixture scores above the 60 threshold, so CUT (last slot, B07) is empty by construction.
  const cutSlot = page.locator(".order-slot", { has: page.locator(".order-pos", { hasText: "B07" }) });
  await expect(cutSlot.locator(".order-empty")).toContainText("No discarded rows");

  await page.locator(".order-controls").getByLabel("STAGE").selectOption("Discarded");
  await expect(page.locator(".order-slot", { has: page.locator(".order-pos", { hasText: "B00" }) }).locator(".order-empty")).toContainText("No recommended rows");
  await page.locator(".order-controls").getByRole("button", { name: "Clear" }).click();

  const recoSlot = page.locator(".order-slot", { has: page.locator(".order-pos", { hasText: "B00" }) });
  await expect(recoSlot.locator(".order-table tbody tr")).toHaveCount(4);
  const recoRow = recoSlot.locator(".order-table tbody tr").filter({ hasText: "Tracker Lifecycle" });
  await expect(recoRow).toHaveCount(1);
  await recoRow.click();
  const popup = page.getByRole("dialog", { name: "SAMPLE job detail" });
  await expect(popup).toBeVisible();
  // Same content contract the page-level SAMPLE check uses above.
  await expect(popup.locator(".sample-panel .sample-verification")).toHaveCount(1);
  await expect(popup.locator(".sample-panel .sample-document-summary")).toHaveCount(0);
  await expect(popup.locator(".sample-aside .sample-document-summary")).toHaveCount(1);
  await expect(popup.getByRole("button", { name: "Select", exact: true })).toBeVisible();
  // The board is still underneath: opening a job no longer costs a page navigation.
  await expect(page).toHaveURL(/#\/order$/);
  await expect(page.locator(".order-board")).toBeVisible();
  await popup.getByRole("button", { name: "Close job popup" }).click();
  await expect(popup).toHaveCount(0);
  await expect(page.locator(".order-board")).toBeVisible();

  // One Escape closes only the nested dialog; the popup survives it.
  await recoRow.click();
  await popup.getByRole("button", { name: "Archive" }).click();
  const archiveDialog = page.getByRole("dialog", { name: "Archive this job?" });
  await expect(archiveDialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(archiveDialog).toHaveCount(0);
  await expect(popup).toBeVisible();
  // Escape with no nested dialog open closes the popup itself.
  await page.keyboard.press("Escape");
  await expect(popup).toHaveCount(0);
  // lifecycleJob was never archived: the dialog was dismissed, not confirmed.
  await expect.poll(async () => (await (await page.request.get(`${base}/api/jobs/${lifecycleJob.id}`)).json()).stage).toBe("Recommended");

  // Sort control: picking a key resets direction (asc, fit keeps desc), like PatternView.
  // Name asc/desc reorders RECO deterministically; fit has 91-score ties so it is not used here.
  await page.locator(".order-controls").getByRole("combobox", { name: "SORT" }).selectOption("name");
  await expect(recoSlot.locator(".order-table tbody tr").first()).toContainText("Tracker Batch One");
  await page.locator(".order-controls").getByRole("button", { name: "Sort ascending", exact: true }).click();
  await expect(recoSlot.locator(".order-table tbody tr").first()).toContainText("Tracker Manual");
  // Clear resets search, stage, and sort back to the FIT · DESC default.
  const clearSort = page.locator(".order-controls").getByRole("button", { name: "Clear" });
  await expect(clearSort).toBeVisible();
  await clearSort.click();
  await expect(clearSort).toHaveCount(0);
  // FIT · DESC again: the three 91-score rows tie, and the stable sort keeps the API's
  // input order (listJobs: ORDER BY score DESC, first_seen_at DESC), so Batch Two — the
  // last import — leads.
  await expect(recoSlot.locator(".order-table tbody tr").first()).toContainText("Tracker Batch Two");

  // Master mute is persisted, so it survives a reload.
  // exact: true is required: Playwright name matching is substring + case-insensitive,
  // so "Mute audio" would also match "Unmute audio" and every assertion below would pass vacuously.
  const mute = page.getByRole("button", { name: "Mute audio", exact: true });
  const unmute = page.getByRole("button", { name: "Unmute audio", exact: true });
  await expect(unmute).toHaveCount(0);
  await mute.click();
  await expect(unmute).toHaveAttribute("aria-pressed", "true");
  // writeMuted runs in a React effect after commit, so poll instead of reading once.
  await expect.poll(async () => page.evaluate(() => window.localStorage.getItem("tracker.muted"))).toBe("1");
  await openTracker(page, base, "#/order");
  await expect(unmute).toHaveAttribute("aria-pressed", "true");
  await unmute.click();
  await expect(mute).toHaveAttribute("aria-pressed", "false");
  await expect.poll(async () => page.evaluate(() => window.localStorage.getItem("tracker.muted"))).toBe("0");

  // Play scrape exposes the search-preference editor and writes it to disk.
  await openTracker(page, base, "#/pattern");
  const sidebarMode = page.getByRole("complementary", { name: "Agent panel" }).getByLabel("Scrape mode");
  await expect(sidebarMode).toBeEnabled();
  await sidebarMode.selectOption("web-discovery");
  await page.getByRole("button", { name: "Play scrape" }).click();
  await expect(page.locator(".ask").getByRole("heading", { name: "Start scrape?" })).toBeVisible();
  const prefs = page.locator(".agent-prefs");
  await expect(prefs).toBeVisible();
  await expect(prefs.getByLabel("Scrape mode")).toBeEnabled();
  await expect(prefs.getByLabel("Scrape mode")).toHaveValue("web-discovery");
  const mode = prefs.getByLabel("Scrape mode");
  const linkedinSource = prefs.locator(".disk-source", { hasText: "LinkedIn" }).locator("input");
  await expect(linkedinSource).toBeDisabled();
  let resolveFirstSettingsWrite!: () => void;
  const firstSettingsWrite = new Promise<void>((resolve) => { resolveFirstSettingsWrite = resolve; });
  let holdFirstSettingsResponse = true;
  await page.route("**/api/settings", async (route) => {
    if (route.request().method() !== "PUT" || !holdFirstSettingsResponse) {
      await route.continue();
      return;
    }
    holdFirstSettingsResponse = false;
    const response = await route.fetch();
    resolveFirstSettingsWrite();
    await new Promise<void>((resolve) => { releaseHeldSettingsResponses.push(resolve); });
    await route.fulfill({ response });
  });
  await prefs.getByRole("button", { name: "Write to disk", exact: true }).click();
  await expect.poll(async () => (await (await page.request.get(`${base}/api/settings`)).json()).scrapeMode).toBe("web-discovery");
  await firstSettingsWrite;
  await mode.selectOption("job-boards");
  await expect(mode).toHaveValue("job-boards");
  await expect(linkedinSource).toBeEnabled();
  const releaseSettingsResponse = releaseHeldSettingsResponses.pop();
  if (!releaseSettingsResponse) throw new Error("The first search-preference save response was not held");
  releaseSettingsResponse();
  await expect(page.getByRole("status")).toHaveText("Search preferences written to disk.");
  await page.unroute("**/api/settings");
  await expect(mode).toHaveValue("job-boards");
  await expect(linkedinSource).toBeEnabled();
  await expect(prefs.getByRole("button", { name: "Write to disk", exact: true })).toBeEnabled();
  for (const label of ["Preferred roles (optional)", "Preferred locations (optional)", "Excluded keywords (hard stop)", "Maximum jobs per scrape", "Remote-only hard constraint"]) {
    await expect(prefs.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(prefs.getByRole("slider", { name: "Fit score threshold" })).toBeVisible();
  await expect(prefs.locator(".disk-source", { hasText: "FreeHire" })).toHaveClass(/armed/);
  const rolesInput = prefs.getByLabel("Preferred roles (optional)");
  await rolesInput.fill("Platform Engineer, SRE");
  // CriteriaFields splits comma lists on blur only; without this the PUT could send the raw string.
  await rolesInput.blur();
  const settingsPut = page.waitForRequest((request) => request.url().endsWith("/api/settings") && request.method() === "PUT", { timeout: 5_000 });
  await prefs.getByRole("button", { name: "Write to disk", exact: true }).click();
  const settingsRequest = await settingsPut;
  if (!settingsRequest.postData()?.includes('"scrapeMode":"job-boards"')) throw new Error("Search preferences did not submit job-boards mode.");
  await expect.poll(async () => (await (await page.request.get(`${base}/api/settings`)).json()).scrapeMode).toBe("job-boards");
  await expect.poll(async () => (await (await page.request.get(`${base}/api/criteria`)).json()).roles, { timeout: 30_000 })
    .toEqual(["Platform Engineer", "SRE"]);
  await prefs.locator(".disk-source", { hasText: "LinkedIn" }).click();
  await prefs.getByRole("button", { name: "Write to disk", exact: true }).click();
  await expect.poll(async () => (await (await page.request.get(`${base}/api/settings`)).json()).enabledSources, { timeout: 30_000 })
    .toEqual(["freehire", "linkedin"]);
  await page.locator(".ask").getByRole("button", { name: "No" }).click();
  await expect(page.locator(".ask")).toHaveCount(0);
  // DISK reads the same persisted files, so the inline editor is not a second store.
  await openTracker(page, base, "#/disk");
  await page.getByRole("button", { name: "D·PREF", exact: true }).click();
  await expect(page.getByLabel("Preferred roles (optional)")).toHaveValue("Platform Engineer, SRE");

  // A failed preference load must gate the scrape: Yes stays disabled, no POST is possible.
  // The route is installed before the navigation, and the reload is load-bearing: the goto
  // from #/disk differs only in the hash, so without it there is no remount and the
  // criteria loaded earlier (before interception) would keep prefsReady true.
  await page.route("**/api/criteria", (route) => void route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "smoke criteria outage" }) }));
  await page.goto(`${base}/#/pattern`);
  await page.reload();
  await page.locator(".studio").waitFor();
  await page.getByRole("button", { name: "Play scrape" }).click();
  await expect(page.locator(".ask").getByRole("heading", { name: "Start scrape?" })).toBeVisible();
  await expect(page.locator(".ask")).toContainText("Loading search preferences");
  // The failure reason must be visible in the loading branch, not an endless spinner.
  await expect(page.locator(".ask").getByRole("alert")).toContainText("smoke criteria outage");
  await expect(page.locator(".ask").getByRole("button", { name: "Yes · scrape" })).toBeDisabled();
  await page.locator(".ask").getByRole("button", { name: "No" }).click();
  await expect(page.locator(".ask")).toHaveCount(0);
  await page.unroute("**/api/criteria");

  // The harder gate: preferences already loaded, then the pending-scrape refresh fails.
  // Snapshots stay non-null, so only the load-lifecycle state can keep Yes disabled.
  // A full document load (goto + reload) is required: the page is already on #/pattern, so a
  // bare openTracker would be hash-only, leaving criteria null from the previous outage and
  // testing the wrong path. This remount must happen while the route is NOT intercepted.
  await page.goto(`${base}/#/pattern`);
  await page.reload();
  await page.locator(".studio").waitFor();
  await page.getByRole("button", { name: "Play scrape" }).click();
  await expect(page.locator(".ask").getByRole("heading", { name: "Start scrape?" })).toBeVisible();
  await expect(page.locator(".ask").getByRole("button", { name: "Yes · scrape" })).toBeEnabled();
  await page.locator(".ask").getByRole("button", { name: "No" }).click();
  await expect(page.locator(".ask")).toHaveCount(0);
  await page.route("**/api/criteria", (route) => void route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "smoke criteria outage" }) }));
  await page.getByRole("button", { name: "Play scrape" }).click();
  await expect(page.locator(".ask").getByRole("heading", { name: "Start scrape?" })).toBeVisible();
  await expect(page.locator(".ask").getByRole("alert")).toContainText("smoke criteria outage");
  await expect(page.locator(".ask").getByRole("button", { name: "Yes · scrape" })).toBeDisabled();
  await page.locator(".ask").getByRole("button", { name: "No" }).click();
  await expect(page.locator(".ask")).toHaveCount(0);
  await page.unroute("**/api/criteria");

  await openTracker(page, base, `#/sample/${selectedJob.id}`);
  await page.locator(".sample-aside").waitFor();
  const pageOverride = page.getByLabel("Maximum CV pages");
  await expect(pageOverride).toHaveValue("");
  await expect(page.locator(".sample-page-meta")).toContainText("Inherited from DISK");
  await pageOverride.fill("1");
  await pageOverride.blur();
  await expect(page.locator(".sample-page-meta")).toContainText("Override: 1");
  await expect(page.locator(".sample-page-warning")).toContainText("Complete profile is estimated");
  await page.getByLabel("CV length").selectOption("short");
  await expect(page.locator(".sample-page-warning")).toHaveCount(0);
  await page.getByLabel("CV length").selectOption("complete");
  await expect(page.locator(".sample-page-warning")).toContainText("may shorten the CV to fit");
  const generateDocuments = page.getByRole("button", { name: "Generate documents", exact: true });
  await expect(generateDocuments).toBeEnabled();
  await generateDocuments.click();
  await expect(page.getByRole("button", { name: "Revise", exact: true })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Revise", exact: true }).click();
  await expect.poll(async () => {
    const response = await page.request.get(`${base}/api/jobs/${selectedJob.id}`);
    return (await response.json()).generation_direction.revisionCount;
  }, { timeout: 30_000 }).toBe(1);
  await expect(page.getByRole("button", { name: "Revise", exact: true })).toBeEnabled({ timeout: 30_000 });

  await openTracker(page, base, `#/sample/${lifecycleJob.id}`);
  await expect(page.getByRole("button", { name: "Select", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Select", exact: true }).click();
  await expect.poll(async () => (await (await page.request.get(`${base}/api/jobs/${lifecycleJob.id}`)).json()).stage).toBe("Selected");

  await page.getByRole("button", { name: "Generate documents", exact: true }).click();
  await expect(page.getByRole("button", { name: "Approve documents", exact: true })).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await (await page.request.get(`${base}/api/jobs/${lifecycleJob.id}`)).json()).stage).toBe("Drafting");

  await page.getByRole("button", { name: "Approve documents", exact: true }).click();
  const approvalDialog = page.getByRole("dialog", { name: "Approve documents?" });
  await approvalDialog.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(page.getByRole("button", { name: "Mark Applied", exact: true })).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`${base}/api/jobs/${lifecycleJob.id}`)).json()).stage).toBe("Ready");

  await page.getByRole("button", { name: "Mark Applied", exact: true }).click();
  const appliedDialog = page.getByRole("dialog", { name: "Mark as Applied" });
  await appliedDialog.getByLabel("Channel or portal").fill("Company careers portal");
  await appliedDialog.getByRole("button", { name: "Confirm Applied", exact: true }).click();
  await expect(page.getByRole("button", { name: "Change outcome", exact: true })).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`${base}/api/jobs/${lifecycleJob.id}`)).json()).stage).toBe("Applied");

  await page.getByRole("button", { name: "Change outcome", exact: true }).click();
  const outcomeDialog = page.getByRole("dialog", { name: "Change outcome" });
  await outcomeDialog.getByRole("button", { name: "Save outcome", exact: true }).click();
  await expect.poll(async () => (await (await page.request.get(`${base}/api/jobs/${lifecycleJob.id}`)).json()).stage).toBe("Interview");

  await page.getByRole("button", { name: "Open PHRASE", exact: true }).click();
  await expect(page.locator(".phrase-panel")).toBeVisible();
  await page.getByRole("button", { name: "Start practice", exact: true }).click();
  await expect(page.locator(".msg").filter({ hasText: "Tell me about a reliability improvement you shipped." })).toBeVisible({ timeout: 30_000 });

  // #/order/follow, not #/order: FollowUpView only renders at that focus, and this section
  // must not depend on orderFocus state leaked from an earlier visit in the same session.
  await openTracker(page, base, "#/order/follow");
  const followUpEditor = page.getByRole("region", { name: "Follow-up editor" });
  await followUpEditor.getByLabel("Follow-up job").selectOption(lifecycleJob.id);
  await followUpEditor.getByRole("button", { name: "Draft follow-up", exact: true }).click();
  const followUpDraft = followUpEditor.locator(".follow-up__draft textarea");
  await expect(followUpDraft).toHaveValue(/Thanks for the interview/, { timeout: 30_000 });
  await expect.poll(async () => {
    const job = await (await page.request.get(`${base}/api/jobs/${lifecycleJob.id}`)).json();
    return { stage: job.stage, interviewMessages: job.interview_messages?.length ?? 0, followUpDraft: job.follow_up_draft };
  }, { timeout: 30_000 }).toEqual({
    stage: "Interview",
    interviewMessages: 2,
    followUpDraft: "Thanks for the interview. I appreciated the discussion about reliability and backend systems.",
  });

  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of routes) {
    await openTracker(page, base, route.hash);
    await page.locator(route.marker).filter({ hasText: route.text }).waitFor({ state: "visible", timeout: 30_000 });
    await assertNoOverflow(page, `mobile ${route.hash}`);
  }
  await openTracker(page, base, `#/trace/${traceRunId}`);
  await expect(page.locator(".trace-observability")).toBeVisible();
  await assertNoOverflow(page, "mobile #/trace/adaptive");
  await openTracker(page, base, `#/trace/${failedTraceRunId}`);
  await expect(page.locator(".trace-observability")).toBeVisible();
  await assertFailedAdaptiveFunnel(page);
  await assertNoOverflow(page, "mobile #/trace/adaptive-failed");
  await openTracker(page, base, "#/order");
  await page.locator(".order-board").waitFor();
  const mobileBoard = await page.locator(".order-list").evaluate((element) => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth }));
  if (mobileBoard.scrollWidth <= mobileBoard.clientWidth) throw new Error(`Mobile ORDER board is not horizontally scrollable: ${JSON.stringify(mobileBoard)}`);
  await assertNoOverflow(page, "mobile order board");
  await openTracker(page, base, "#/disk");
  const mobileDiskMainLocator = page.locator(".disk-main");
  const mobileDiskTuneLocator = page.locator(".disk-tune-panel");
  await Promise.all([
    mobileDiskMainLocator.waitFor({ state: "visible", timeout: 30_000 }),
    mobileDiskTuneLocator.waitFor({ state: "visible", timeout: 30_000 }),
  ]);
  const mobileDiskMain = await mobileDiskMainLocator.boundingBox();
  const mobileDiskTune = await mobileDiskTuneLocator.boundingBox();
  if (!mobileDiskMain || !mobileDiskTune || mobileDiskTune.y < mobileDiskMain.y + mobileDiskMain.height - 1) throw new Error("DISK sidebar did not stack below the editor on mobile");
  if (mobileDiskTune.width > 390) throw new Error(`DISK sidebar exceeds mobile viewport: ${JSON.stringify(mobileDiskTune)}`);
  await assertNoOverflow(page, "mobile disk sidebar");

  if (consoleErrors.length || pageErrors.length || requestFailures.length) {
    throw new Error(JSON.stringify({ consoleErrors, pageErrors, requestFailures }));
  }
  console.log(JSON.stringify({ ok: true, root: "/", routes: routes.map((route) => route.hash), consoleErrors: 0, pageErrors: 0, requestFailures: 0, responsive: { desktop: "checked", mobile: "checked" } }));
} finally {
  releaseHeldSettingsResponses.pop()?.();
  await browser.close();
  if (frontend) { frontend.kill(); await delay(50); }
  await app.close();
  db.close();
  await rm(dataDir, { recursive: true, force: true });
}
