import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { setImmediate as immediate } from "node:timers/promises";
import type { AddressInfo } from "node:net";
import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { buildServer } from "../src/server/app.js";
import { openDatabase } from "../src/server/db.js";
import type { ScrapeExecutor } from "../src/server/runs.js";
import type { JobStage } from "../src/shared.js";

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CLI_SOURCE = join(REPO_ROOT, "src", "cli", "main.ts");
const TSX_LOADER = pathToFileURL(join(REPO_ROOT, "node_modules", "tsx", "dist", "loader.mjs")).href;
const APPROVED_AT = "2026-01-05T00:00:00.000Z";
const CHECKED_AT = "2026-01-04T00:00:00.000Z";
const PDF_CV = Buffer.from("%PDF-1.4\nfixture cv CV-RAW-MARKER\n%%EOF\n");
const PDF_LETTER = Buffer.from("%PDF-1.4\nfixture letter LETTER-RAW-MARKER\n%%EOF\n");

type CliResult = { code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string };

function runCli(args: string[], options: { cwd?: string; timeoutMs?: number } = {}): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--import", TSX_LOADER, CLI_SOURCE, ...args], { cwd: options.cwd ?? REPO_ROOT, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    // Deadline guard only: it kills a hung child, it never paces the assertions.
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`CLI did not exit within ${options.timeoutMs ?? 60_000}ms: jobseq ${args.join(" ")}`));
    }, options.timeoutMs ?? 60_000);
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stdout, stderr });
    });
  });
}

function successJson(result: CliResult): unknown {
  assert.equal(result.code, 0, `expected exit 0, got ${result.code}; stderr: ${result.stderr}`);
  assert.equal(result.stderr, "");
  assert.ok(result.stdout.endsWith("\n"), `stdout must end with a newline: ${JSON.stringify(result.stdout)}`);
  assert.equal(result.stdout.trimEnd().split("\n").length, 1, `expected exactly one JSON line: ${JSON.stringify(result.stdout)}`);
  return JSON.parse(result.stdout);
}

function errorPayload(result: CliResult, exitCode: number): { code: string; message: string; status?: number } {
  assert.equal(result.code, exitCode, `expected exit ${exitCode}, got ${result.code}; stdout: ${result.stdout}; stderr: ${result.stderr}`);
  assert.equal(result.stdout, "", "error output must not touch stdout");
  const parsed: unknown = JSON.parse(result.stderr);
  assert.ok(parsed && typeof parsed === "object", "stderr must hold a JSON object");
  assert.ok("error" in parsed && parsed.error && typeof parsed.error === "object", "stderr must hold an error object");
  const { error } = parsed;
  assert.ok("code" in error && typeof error.code === "string", "error.code must be a string");
  assert.ok("message" in error && typeof error.message === "string", "error.message must be a string");
  const status = "status" in error && typeof error.status === "number" ? error.status : undefined;
  return { code: error.code, message: error.message, status };
}

function terminalRun(result: CliResult, exitCode: number) {
  assert.equal(result.code, exitCode, `expected exit ${exitCode}, got ${result.code}; stderr: ${result.stderr}`);
  assert.equal(result.stderr, "");
  const parsed: unknown = JSON.parse(result.stdout);
  assert.ok(parsed && typeof parsed === "object" && "run" in parsed, "terminal output must be {run}");
  return runBody.parse(parsed.run);
}

function parseWith<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  assert.ok(parsed.success, `unexpected payload shape: ${parsed.success ? "" : parsed.error.message}`);
  return parsed.data;
}

const projectedJob = z.looseObject({
  id: z.string(),
  url: z.string(),
  stage: z.string(),
  documents: z.string(),
  readyToApply: z.boolean(),
  approvedAt: z.string().nullable(),
  submittedAt: z.string().nullable(),
});
const jobResponse = z.object({ job: projectedJob });
const countResponse = z.object({ count: z.number() });
const listResponse = z.object({ total: z.number(), jobs: z.array(projectedJob) });
const searchCounts = z
  .object({
    jobsFound: z.number(),
    recommended: z.number(),
    discarded: z.number(),
    duplicatesSkipped: z.number(),
    errorCount: z.number(),
    warningCount: z.number(),
  })
  .nullable();
const runBody = z.looseObject({ id: z.string(), workflow: z.string(), status: z.string(), search: searchCounts.optional() });
const runResponse = z.object({ run: runBody });
const startedResponse = z.object({ runId: z.string() });
const filesResponse = z.object({
  job: projectedJob,
  files: z.object({ cv: z.string(), coverLetter: z.string() }),
  requiresSubmissionConfirmation: z.boolean(),
});

type Fixture = {
  dir: string;
  db: DatabaseSync;
  app: FastifyInstance;
  baseUrl: string;
  close: () => Promise<void>;
};

async function startFixture(setup: {
  scrapeExecutor?: ScrapeExecutor;
  seed?: (db: DatabaseSync, dir: string) => Promise<void> | void;
  configure?: (app: FastifyInstance) => void;
} = {}): Promise<Fixture> {
  const dir = await mkdtemp(join(tmpdir(), "pjs-cli-"));
  const db = openDatabase(":memory:");
  const app = await buildServer({
    dataDir: dir,
    db,
    scrapeExecutor: setup.scrapeExecutor ?? (async () => {
      throw new Error("no scrape was expected in this fixture");
    }),
  });
  if (setup.seed) await setup.seed(db, dir);
  if (setup.configure) setup.configure(app);
  await app.listen({ host: "127.0.0.1", port: 0 });
  const address = app.server.address();
  if (!address || typeof address === "string") throw new Error("fixture server has no TCP address");
  return {
    dir,
    db,
    app,
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: async () => {
      await app.close();
      db.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

function insertJob(db: DatabaseSync, options: { stage: JobStage; suffix: string; score?: number; url?: string; updatedAt?: string }): string {
  const id = randomUUID();
  db.prepare("INSERT INTO jobs(id,source_id,source,url,company,role,location,posting,score,rank_json,stage,first_seen_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(
    id,
    `fixture-${options.suffix}`,
    "freehire",
    options.url ?? `https://example.test/${options.suffix}`,
    "Example Co",
    "Backend Engineer",
    "Remote",
    "posting body text",
    options.score ?? 80,
    JSON.stringify({ reason: "fit", strengths: [], gaps: [] }),
    options.stage,
    "2026-01-01T00:00:00.000Z",
    options.updatedAt ?? "2026-01-01T00:00:00.000Z",
  );
  return id;
}

function insertApplication(db: DatabaseSync, jobId: string, value: { documents: "none" | "partial" | "verified"; approved?: boolean; submittedAt?: string; channel?: string; notes?: string }): void {
  const verification = value.documents === "verified" ? JSON.stringify({ success: true, cvPages: 1, coverLetterPages: 1, checkedAt: CHECKED_AT, namePresent: true, emailPresent: true, phonePresent: false }) : null;
  db.prepare("INSERT INTO applications(job_id,cv_source,cv_pdf,cover_letter_source,cover_letter_pdf,verification_json,approved_at,submitted_at,submission_channel,notes,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(
    jobId,
    value.documents === "none" ? null : "raw-cv-ref-marker",
    value.documents === "partial" ? "cv.pdf" : value.documents === "verified" ? "cv.pdf" : null,
    value.documents === "verified" ? "raw-letter-ref-marker" : null,
    value.documents === "verified" ? "cover-letter.pdf" : null,
    verification,
    value.approved ? APPROVED_AT : null,
    value.submittedAt ?? null,
    value.channel ?? null,
    value.notes ?? "",
    "2026-01-01T00:00:00.000Z",
  );
}

async function writeDocuments(dir: string, jobId: string, files: { cv: boolean; coverLetter: boolean }): Promise<void> {
  const current = join(dir, "applications", jobId, "current");
  await mkdir(current, { recursive: true });
  if (files.cv) await writeFile(join(current, "cv.pdf"), PDF_CV);
  if (files.coverLetter) await writeFile(join(current, "cover-letter.pdf"), PDF_LETTER);
}

function scrapeJob(sourceId: string, score: number) {
  return { sourceId, source: "freehire", url: `https://example.test/${sourceId}`, company: `Company ${sourceId}`, role: "Backend Engineer", location: "Remote", posting: "posting", score, reason: "fit", strengths: [], gaps: [] };
}

function listen(server: Server): Promise<void> {
  return new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
}

function portOf(server: Server): number {
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("test server has no TCP address");
  return (address as AddressInfo).port;
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
}

async function pollRunStatus(app: FastifyInstance, runId: string, expected: string): Promise<void> {
  // The run terminalizes through the real coordinator after our abort propagates; yield to
  // I/O instead of sleeping so the loop is bounded by events, not wall-clock guesses.
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const body = parseWith(runBody, (await app.inject({ url: `/api/runs/${runId}` })).json());
    if (body.status === expected) return;
    await immediate();
  }
  throw new Error(`run ${runId} never reached ${expected}`);
}

test("jobs list/count/show filter by stage, documents, and readiness", async () => {
  const fixture = await startFixture({
    seed: (db) => {
      const free1 = insertJob(db, { stage: "Recommended", suffix: "free-1", score: 91 });
      insertApplication(db, free1, { documents: "none" });
      const free2 = insertJob(db, { stage: "Recommended", suffix: "free-2", score: 87 });
      insertApplication(db, free2, { documents: "none" });
      const partial = insertJob(db, { stage: "Recommended", suffix: "partial", score: 84 });
      insertApplication(db, partial, { documents: "partial" });
      const drafting = insertJob(db, { stage: "Drafting", suffix: "drafting", score: 82 });
      insertApplication(db, drafting, { documents: "verified" });
      const ready = insertJob(db, { stage: "Ready", suffix: "ready", score: 81 });
      insertApplication(db, ready, { documents: "verified", approved: true });
      const applied = insertJob(db, { stage: "Applied", suffix: "applied", score: 79 });
      insertApplication(db, applied, { documents: "verified", approved: true, submittedAt: "2026-02-01" });
      insertJob(db, { stage: "Discarded", suffix: "discarded", score: 40 });
    },
  });
  try {
    const countNone = parseWith(countResponse, successJson(await runCli(["jobs", "count", "--stage", "Recommended", "--documents", "none", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(countNone.count, 2);
    const countRecommended = parseWith(countResponse, successJson(await runCli(["jobs", "count", "--stage", "Recommended", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(countRecommended.count, 3);
    const countIncomplete = parseWith(countResponse, successJson(await runCli(["jobs", "count", "--stage", "Recommended", "--documents", "incomplete", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(countIncomplete.count, 1);
    const countReady = parseWith(countResponse, successJson(await runCli(["jobs", "count", "--stage", "Ready", "--ready-to-apply", "--unapplied", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(countReady.count, 1);
    const empty = parseWith(countResponse, successJson(await runCli(["jobs", "count", "--stage", "Discarded", "--documents", "verified", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(empty.count, 0);
    const allStages = parseWith(countResponse, successJson(await runCli(["jobs", "count", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(allStages.count, 7);

    const limited = parseWith(listResponse, successJson(await runCli(["jobs", "list", "--stage", "Recommended", "--documents", "none", "--limit", "1", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(limited.total, 2);
    assert.equal(limited.jobs.length, 1);
    assert.deepEqual(Object.keys(limited.jobs[0]).sort(), ["approvedAt", "company", "documents", "firstSeenAt", "id", "location", "readyToApply", "role", "score", "source", "stage", "submittedAt", "updatedAt", "url"]);
    assert.equal(limited.jobs[0].documents, "none");

    const badStage = errorPayload(await runCli(["jobs", "count", "--stage", "Wrong", "--json", "--base-url", fixture.baseUrl]), 2);
    assert.equal(badStage.code, "USAGE");
    assert.match(badStage.message, /Wrong/);

    const shown = parseWith(jobResponse, successJson(await runCli(["jobs", "show", limited.jobs[0].id, "--json", "--base-url", fixture.baseUrl])));
    assert.equal(shown.job.id, limited.jobs[0].id);
    assert.equal(shown.job.stage, "Recommended");
    assert.equal(shown.job.readyToApply, false);

    const health = parseWith(z.object({ ok: z.literal(true), service: z.literal("job-sequencer") }), successJson(await runCli(["health", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(health.service, "job-sequencer");
  } finally {
    await fixture.close();
  }
});

test("search start and runs wait report a successful scrape with safe counts", async () => {
  const executor: ScrapeExecutor = async () => ({
    result: { jobs: [scrapeJob("hit-1", 81), scrapeJob("hit-2", 60)] },
    provenance: new Map([
      ["hit-1", "https://example.test/hit-1"],
      ["hit-2", "https://example.test/hit-2"],
    ]),
  });
  const fixture = await startFixture({ scrapeExecutor: executor });
  try {
    await fixture.app.inject({ method: "PUT", url: "/api/profile", payload: { profile: "# Fixture profile" } });
    const started = parseWith(startedResponse, successJson(await runCli(["search", "start", "--json", "--base-url", fixture.baseUrl])));
    assert.ok(started.runId);
    const waited = parseWith(runResponse, successJson(await runCli(["runs", "wait", started.runId, "--timeout", "30", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(waited.run.status, "succeeded");
    assert.equal(waited.run.workflow, "scrape");
    assert.deepEqual(waited.run.search, { jobsFound: 2, recommended: 1, discarded: 1, duplicatesSkipped: 0, errorCount: 0, warningCount: 0 });
    assert.deepEqual(Object.keys(waited.run).sort(), ["attempt_count", "error_code", "estimated_cost", "finished_at", "id", "input_tokens", "job_id", "model", "output_tokens", "provider", "search", "started_at", "status", "total_tokens", "workflow"]);
    const shown = parseWith(runResponse, successJson(await runCli(["runs", "show", started.runId, "--json", "--base-url", fixture.baseUrl])));
    assert.deepEqual(shown.run, waited.run);
    const listed = parseWith(z.object({ runs: z.array(runBody) }), successJson(await runCli(["runs", "list", "--limit", "5", "--json", "--base-url", fixture.baseUrl])));
    assert.ok(listed.runs.some((run) => run.id === started.runId));
    const freshCount = parseWith(countResponse, successJson(await runCli(["jobs", "count", "--stage", "Recommended", "--documents", "none", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(freshCount.count, 1);
  } finally {
    await fixture.close();
  }
});

test("a failing scrape exits 4 and starts nothing else", async () => {
  const fixture = await startFixture({
    scrapeExecutor: async () => {
      throw new Error("fixture source exploded");
    },
  });
  try {
    await fixture.app.inject({ method: "PUT", url: "/api/profile", payload: { profile: "# Fixture profile" } });
    const started = parseWith(startedResponse, successJson(await runCli(["search", "start", "--json", "--base-url", fixture.baseUrl])));
    const failed = terminalRun(await runCli(["runs", "wait", started.runId, "--timeout", "30", "--json", "--base-url", fixture.baseUrl]), 4);
    assert.equal(failed.status, "failed");
    assert.equal(failed.search, null);
    const listed = parseWith(z.object({ runs: z.array(runBody) }), successJson(await runCli(["runs", "list", "--json", "--base-url", fixture.baseUrl])));
    assert.deepEqual(listed.runs.map((run) => run.workflow), ["scrape"]);
    const count = parseWith(countResponse, successJson(await runCli(["jobs", "count", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(count.count, 0);
  } finally {
    await fixture.close();
  }
});

test("a succeeded scrape with source errors reports counts, not raw text", async () => {
  const executor: ScrapeExecutor = async () => ({
    result: { jobs: [scrapeJob("solo-1", 90)] },
    provenance: new Map([["solo-1", "https://example.test/solo-1"]]),
    errors: ["linkedin: upstream returned 503 for secret query"],
    warnings: ["1 job(s) removed by hard search preferences."],
  });
  const fixture = await startFixture({ scrapeExecutor: executor });
  try {
    await fixture.app.inject({ method: "PUT", url: "/api/profile", payload: { profile: "# Fixture profile" } });
    const started = parseWith(startedResponse, successJson(await runCli(["search", "start", "--json", "--base-url", fixture.baseUrl])));
    const human = await runCli(["runs", "wait", started.runId, "--timeout", "30", "--base-url", fixture.baseUrl]);
    assert.equal(human.code, 0, human.stderr);
    assert.match(human.stdout, /partial source issues: 1 error\(s\), 1 warning\(s\)/);
    assert.doesNotMatch(human.stdout, /linkedin/);
    const waited = parseWith(runResponse, successJson(await runCli(["runs", "wait", started.runId, "--timeout", "30", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(waited.run.status, "succeeded");
    assert.equal(waited.run.search?.errorCount, 1);
    assert.equal(waited.run.search?.warningCount, 1);
    assert.doesNotMatch(JSON.stringify(waited.run), /linkedin|503/);
  } finally {
    await fixture.close();
  }
});

test("runs wait deadline exits 3 and runs cancel needs --confirm", async () => {
  const gated: ScrapeExecutor = (context) => {
    return new Promise((_resolve, reject) => {
      if (context.signal.aborted) reject(new Error("fixture gate aborted"));
      else context.signal.addEventListener("abort", () => reject(new Error("fixture gate aborted")), { once: true });
    });
  };
  const fixture = await startFixture({ scrapeExecutor: gated });
  try {
    await fixture.app.inject({ method: "PUT", url: "/api/profile", payload: { profile: "# Fixture profile" } });
    const started = parseWith(startedResponse, successJson(await runCli(["search", "start", "--json", "--base-url", fixture.baseUrl])));
    const deadline = errorPayload(await runCli(["runs", "wait", started.runId, "--timeout", "2", "--json", "--base-url", fixture.baseUrl]), 3);
    assert.equal(deadline.code, "WAIT_TIMEOUT");
    assert.match(deadline.message, new RegExp(started.runId));
    assert.match(deadline.message, /runs show/);
    const stillRunning = parseWith(runBody, (await fixture.app.inject({ url: `/api/runs/${started.runId}` })).json());
    assert.equal(stillRunning.status, "running");
    const unconfirmed = errorPayload(await runCli(["runs", "cancel", started.runId, "--json", "--base-url", fixture.baseUrl]), 2);
    assert.equal(unconfirmed.code, "USAGE");
    assert.match(unconfirmed.message, /--confirm/);
    assert.equal(parseWith(runBody, (await fixture.app.inject({ url: `/api/runs/${started.runId}` })).json()).status, "running");
    const cancelled = parseWith(z.object({ ok: z.literal(true) }), successJson(await runCli(["runs", "cancel", started.runId, "--confirm", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(cancelled.ok, true);
    await pollRunStatus(fixture.app, started.runId, "cancelled");
  } finally {
    await fixture.close();
  }
});

test("search start never retries an ambiguous transport failure", async () => {
  const posts: number[] = [];
  const server = createServer((req, res) => {
    if (req.method === "POST" && req.url === "/api/scrape") {
      posts.push(Date.now());
      req.socket.destroy();
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "Not found." }));
  });
  await listen(server);
  try {
    const baseUrl = `http://127.0.0.1:${portOf(server)}`;
    const keyless = errorPayload(await runCli(["search", "start", "--json", "--base-url", baseUrl]), 1);
    assert.equal(keyless.code, "CONNECTION");
    assert.match(keyless.message, /runs list/);
    assert.doesNotMatch(keyless.message, /idempotency/i);
    assert.equal(posts.length, 1);
    const keyed = errorPayload(await runCli(["search", "start", "--idempotency-key", "reconcile-123", "--json", "--base-url", baseUrl]), 1);
    assert.equal(keyed.code, "CONNECTION");
    assert.match(keyed.message, /idempotency-key reconcile-123/);
    assert.match(keyed.message, /runs list/);
    assert.equal(posts.length, 2);
  } finally {
    await closeServer(server);
  }
});

test("jobs prepare-apply copies approved documents without touching job state", async () => {
  let readyId = "";
  const fixture = await startFixture({
    seed: async (db, dir) => {
      readyId = insertJob(db, { stage: "Ready", suffix: "ready-good", score: 88, url: "https://example.test/ready-good" });
      insertApplication(db, readyId, { documents: "verified", approved: true, notes: "Fixture note text." });
      await writeDocuments(dir, readyId, { cv: true, coverLetter: true });
    },
  });
  try {
    const workspace = join(fixture.dir, "output dir with spaces");
    await mkdir(workspace);
    const human = await runCli(["jobs", "prepare-apply", readyId, "--output-dir", join(workspace, "handoff-a"), "--base-url", fixture.baseUrl]);
    assert.equal(human.code, 0, human.stderr);
    assert.equal(human.stderr, "");
    assert.match(human.stdout, /https:\/\/example\.test\/ready-good/);
    assert.match(human.stdout, new RegExp(readyId));
    assert.match(human.stdout, /handoff-a/);
    assert.match(human.stdout, /did not open the posting/);
    assert.ok(Buffer.compare(await readFile(join(workspace, "handoff-a", "cv.pdf")), PDF_CV) === 0);

    const json = parseWith(filesResponse, successJson(await runCli(["jobs", "prepare-apply", readyId, "--output-dir", join(workspace, "handoff-b"), "--json", "--base-url", fixture.baseUrl])));
    assert.equal(json.job.id, readyId);
    assert.equal(json.job.documents, "verified");
    assert.equal(json.job.readyToApply, true);
    assert.equal(json.requiresSubmissionConfirmation, true);
    assert.ok(isAbsolute(json.files.cv));
    assert.ok(isAbsolute(json.files.coverLetter));
    assert.ok(Buffer.compare(await readFile(json.files.cv), PDF_CV) === 0);
    assert.ok(Buffer.compare(await readFile(json.files.coverLetter), PDF_LETTER) === 0);
    const serialized = JSON.stringify(json);
    assert.doesNotMatch(serialized, /Fixture note text/);
    assert.doesNotMatch(serialized, /CV-RAW-MARKER|LETTER-RAW-MARKER/);
    assert.doesNotMatch(serialized, /raw-cv-ref-marker|raw-letter-ref-marker/);

    const detail = parseWith(
      z.looseObject({ stage: z.string(), submitted_at: z.string().nullable() }),
      (await fixture.app.inject({ url: `/api/jobs/${readyId}` })).json(),
    );
    assert.equal(detail.stage, "Ready");
    assert.equal(detail.submitted_at, null);
  } finally {
    await fixture.close();
  }
});

test("jobs prepare-apply refuses unready, missing, and occupied destinations", async () => {
  let readyId = "";
  let missingId = "";
  let draftingId = "";
  let unapprovedId = "";
  const fixture = await startFixture({
    seed: async (db, dir) => {
      readyId = insertJob(db, { stage: "Ready", suffix: "ready-ok", score: 88 });
      insertApplication(db, readyId, { documents: "verified", approved: true });
      await writeDocuments(dir, readyId, { cv: true, coverLetter: true });
      missingId = insertJob(db, { stage: "Ready", suffix: "ready-missing", score: 87 });
      insertApplication(db, missingId, { documents: "verified", approved: true });
      await writeDocuments(dir, missingId, { cv: true, coverLetter: false });
      draftingId = insertJob(db, { stage: "Drafting", suffix: "drafting", score: 86 });
      insertApplication(db, draftingId, { documents: "verified" });
      unapprovedId = insertJob(db, { stage: "Ready", suffix: "unapproved", score: 85 });
      insertApplication(db, unapprovedId, { documents: "verified" });
      await writeDocuments(dir, unapprovedId, { cv: true, coverLetter: true });
    },
  });
  try {
    const workspace = join(fixture.dir, "refusals");
    await mkdir(workspace);

    const drafting = errorPayload(await runCli(["jobs", "prepare-apply", draftingId, "--output-dir", join(workspace, "drafting"), "--json", "--base-url", fixture.baseUrl]), 1);
    assert.equal(drafting.code, "NOT_READY");
    assert.equal(existsSync(join(workspace, "drafting")), false);
    const unapproved = errorPayload(await runCli(["jobs", "prepare-apply", unapprovedId, "--output-dir", join(workspace, "unapproved"), "--json", "--base-url", fixture.baseUrl]), 1);
    assert.equal(unapproved.code, "NOT_READY");
    assert.match(unapproved.message, /approved/);
    assert.equal(existsSync(join(workspace, "unapproved")), false);

    const missing = errorPayload(await runCli(["jobs", "prepare-apply", missingId, "--output-dir", join(workspace, "missing"), "--json", "--base-url", fixture.baseUrl]), 1);
    assert.equal(missing.code, "HTTP");
    assert.equal(missing.status, 404);
    assert.equal(existsSync(join(workspace, "missing")), false);

    const occupied = join(workspace, "occupied");
    await mkdir(occupied);
    await writeFile(join(occupied, "keep.txt"), "keep");
    const conflict = errorPayload(await runCli(["jobs", "prepare-apply", readyId, "--output-dir", occupied, "--json", "--base-url", fixture.baseUrl]), 1);
    assert.equal(conflict.code, "OUTPUT_CONFLICT");
    assert.equal(await readFile(join(occupied, "keep.txt"), "utf8"), "keep");
    assert.deepEqual(await readdir(occupied), ["keep.txt"]);

    const linkTarget = join(workspace, "link-target");
    await mkdir(linkTarget);
    const linkPath = join(workspace, "link-destination");
    try {
      await symlink(linkTarget, linkPath, process.platform === "win32" ? "junction" : "dir");
    } catch {
      return; // Symlink creation is not always permitted; the occupied-directory case above still covers non-overwrite.
    }
    const viaLink = errorPayload(await runCli(["jobs", "prepare-apply", readyId, "--output-dir", linkPath, "--json", "--base-url", fixture.baseUrl]), 1);
    assert.equal(viaLink.code, "OUTPUT_CONFLICT");
    assert.deepEqual(await readdir(linkTarget), []);
  } finally {
    await fixture.close();
  }
});

test("jobs prepare-apply aborts when the job changes concurrently", async () => {
  let targetId = "";
  let fixtureDb: DatabaseSync | null = null;
  let jobGets = 0;
  const fixture = await startFixture({
    seed: async (db, dir) => {
      fixtureDb = db;
      targetId = insertJob(db, { stage: "Ready", suffix: "race", score: 84 });
      insertApplication(db, targetId, { documents: "verified", approved: true });
      await writeDocuments(dir, targetId, { cv: true, coverLetter: true });
    },
    configure: (app) => {
      app.addHook("preHandler", async (request) => {
        if (request.method !== "GET" || request.url !== `/api/jobs/${targetId}`) return;
        jobGets += 1;
        if (jobGets === 2) fixtureDb?.prepare("UPDATE jobs SET updated_at=? WHERE id=?").run("2026-06-01T00:00:00.000Z", targetId);
      });
    },
  });
  try {
    const destination = join(fixture.dir, "race-destination");
    const refused = errorPayload(await runCli(["jobs", "prepare-apply", targetId, "--output-dir", destination, "--json", "--base-url", fixture.baseUrl]), 1);
    assert.equal(jobGets, 2);
    assert.equal(refused.code, "NOT_READY");
    assert.match(refused.message, /changed/);
    assert.equal(existsSync(destination), false);
  } finally {
    await fixture.close();
  }
});

test("jobs record-applied validates, preserves stored values, and records once", async () => {
  let keepId = "";
  let replaceId = "";
  let clearId = "";
  let legacyId = "";
  const fixture = await startFixture({
    seed: (db) => {
      keepId = insertJob(db, { stage: "Ready", suffix: "keep", score: 90 });
      insertApplication(db, keepId, { documents: "verified", approved: true, notes: "Keep me", channel: "Keep channel" });
      replaceId = insertJob(db, { stage: "Ready", suffix: "replace", score: 89 });
      insertApplication(db, replaceId, { documents: "verified", approved: true, notes: "Old note", channel: "Old channel" });
      clearId = insertJob(db, { stage: "Ready", suffix: "clear", score: 88 });
      insertApplication(db, clearId, { documents: "verified", approved: true, notes: "Remove me", channel: "Remove channel" });
      legacyId = insertJob(db, { stage: "Ready", suffix: "legacy", score: 87 });
      insertApplication(db, legacyId, { documents: "verified", approved: true, notes: "x".repeat(20_001) });
    },
  });
  const stored = async (id: string) => parseWith(
    z.looseObject({ stage: z.string(), submitted_at: z.string().nullable(), submission_channel: z.string().nullable(), application_notes: z.string().nullable() }),
    (await fixture.app.inject({ url: `/api/jobs/${id}` })).json(),
  );
  try {
    const unconfirmed = errorPayload(await runCli(["jobs", "record-applied", keepId, "--submitted-at", "2026-08-12", "--json", "--base-url", fixture.baseUrl]), 2);
    assert.equal(unconfirmed.code, "USAGE");
    assert.match(unconfirmed.message, /--confirm-submitted/);
    const badDate = errorPayload(await runCli(["jobs", "record-applied", keepId, "--submitted-at", "2026-02-30", "--confirm-submitted", "--json", "--base-url", fixture.baseUrl]), 2);
    assert.equal(badDate.code, "USAGE");
    const longChannel = errorPayload(await runCli(["jobs", "record-applied", keepId, "--submitted-at", "2026-08-12", "--channel", "x".repeat(121), "--confirm-submitted", "--json", "--base-url", fixture.baseUrl]), 2);
    assert.equal(longChannel.code, "USAGE");
    const untouched = await stored(keepId);
    assert.equal(untouched.stage, "Ready");
    assert.equal(untouched.submitted_at, null);

    const legacy = errorPayload(await runCli(["jobs", "record-applied", legacyId, "--submitted-at", "2026-08-12", "--confirm-submitted", "--json", "--base-url", fixture.baseUrl]), 1);
    assert.equal(legacy.code, "PROTOCOL");
    assert.match(legacy.message, /20,000/);
    assert.equal((await stored(legacyId)).stage, "Ready");

    const kept = parseWith(jobResponse, successJson(await runCli(["jobs", "record-applied", keepId, "--submitted-at", "2026-08-12", "--confirm-submitted", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(kept.job.stage, "Applied");
    assert.equal(kept.job.submittedAt, "2026-08-12");
    assert.doesNotMatch(JSON.stringify(kept), /Keep me/);
    const keptRow = await stored(keepId);
    assert.equal(keptRow.application_notes, "Keep me");
    assert.equal(keptRow.submission_channel, "Keep channel");

    const replaced = parseWith(jobResponse, successJson(await runCli(["jobs", "record-applied", replaceId, "--submitted-at", "2026-08-12T10:20:30Z", "--channel", "New portal", "--notes", "New note", "--confirm-submitted", "--json", "--base-url", fixture.baseUrl])));
    assert.equal(replaced.job.submittedAt, "2026-08-12T10:20:30Z");
    const replacedRow = await stored(replaceId);
    assert.equal(replacedRow.application_notes, "New note");
    assert.equal(replacedRow.submission_channel, "New portal");

    parseWith(jobResponse, successJson(await runCli(["jobs", "record-applied", clearId, "--submitted-at", "2026-08-12", "--channel", "", "--notes", "", "--confirm-submitted", "--json", "--base-url", fixture.baseUrl])));
    const clearedRow = await stored(clearId);
    assert.equal(clearedRow.application_notes, "");
    assert.equal(clearedRow.submission_channel, "");

    const repeat = errorPayload(await runCli(["jobs", "record-applied", keepId, "--submitted-at", "2026-08-13", "--confirm-submitted", "--json", "--base-url", fixture.baseUrl]), 1);
    assert.equal(repeat.code, "NOT_READY");
    const finalRow = await stored(keepId);
    assert.equal(finalRow.stage, "Applied");
    assert.equal(finalRow.submitted_at, "2026-08-12");
  } finally {
    await fixture.close();
  }
});

test("jobs record-applied reports ambiguity without retrying", async () => {
  const jobId = randomUUID();
  const posts: number[] = [];
  const server = createServer((req, res) => {
    if (req.method === "GET" && req.url === `/api/jobs/${jobId}`) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({
        id: jobId,
        source: "freehire",
        url: "https://example.test/ready",
        company: "Example Co",
        role: "Backend Engineer",
        location: "Remote",
        posting: "posting",
        score: 80,
        stage: "Ready",
        first_seen_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
        cv_source: "cv.tex",
        cv_pdf: "cv.pdf",
        cover_letter_source: "cover-letter.tex",
        cover_letter_pdf: "cover-letter.pdf",
        verification: { success: true, checkedAt: CHECKED_AT },
        approved_at: APPROVED_AT,
        submitted_at: null,
        submission_channel: null,
        application_notes: "note",
      }));
      return;
    }
    if (req.method === "POST" && req.url === `/api/jobs/${jobId}/applied`) {
      posts.push(Date.now());
      req.socket.destroy();
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "Not found." }));
  });
  await listen(server);
  try {
    const baseUrl = `http://127.0.0.1:${portOf(server)}`;
    const ambiguous = errorPayload(await runCli(["jobs", "record-applied", jobId, "--submitted-at", "2026-08-12", "--confirm-submitted", "--json", "--base-url", baseUrl]), 1);
    assert.equal(ambiguous.code, "CONNECTION");
    assert.match(ambiguous.message, new RegExp(`jobs show ${jobId}`));
    assert.equal(posts.length, 1);
  } finally {
    await closeServer(server);
  }
});

test("CLI rejects bad origins, unknown flags, and unreachable backends", async () => {
  const fixture = await startFixture({});
  const deadBaseUrl = fixture.baseUrl;
  await fixture.close();
  const workDir = await mkdtemp(join(tmpdir(), "pjs-cli-cwd-"));
  try {
    const unreachable = errorPayload(await runCli(["jobs", "count", "--json", "--base-url", deadBaseUrl], { cwd: workDir }), 1);
    assert.equal(unreachable.code, "CONNECTION");
    assert.match(unreachable.message, /Cannot reach/);
    assert.deepEqual(await readdir(workDir), []);

    for (const origin of ["https://127.0.0.1:3000", "http://example.com", "http://localhost.evil.test", "http://127.0.0.1:3000/api"]) {
      const rejected = errorPayload(await runCli(["jobs", "count", "--json", "--base-url", origin], { cwd: workDir }), 2);
      assert.equal(rejected.code, "USAGE");
    }

    const unknownFlag = errorPayload(await runCli(["jobs", "list", "--nope", "--json", "--base-url", deadBaseUrl], { cwd: workDir }), 2);
    assert.equal(unknownFlag.code, "USAGE");
    const unknownCommand = errorPayload(await runCli(["frobnicate", "--json"], { cwd: workDir }), 2);
    assert.equal(unknownCommand.code, "USAGE");

    const help = await runCli(["jobs", "list", "--help", "--base-url", deadBaseUrl], { cwd: workDir });
    assert.equal(help.code, 0);
    assert.equal(help.stderr, "");
    assert.match(help.stdout, /jobs list/);
    assert.match(help.stdout, /--documents/);
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
});

test("CLI treats malformed and redirected responses as protocol errors", async () => {
  const malformed = createServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ jobs: { nope: true } }));
  });
  const redirecting = createServer((_req, res) => {
    res.writeHead(302, { location: "/elsewhere" });
    res.end();
  });
  await listen(malformed);
  await listen(redirecting);
  try {
    const badShape = errorPayload(await runCli(["jobs", "count", "--json", "--base-url", `http://127.0.0.1:${portOf(malformed)}`]), 1);
    assert.equal(badShape.code, "PROTOCOL");
    const redirect = errorPayload(await runCli(["jobs", "count", "--json", "--base-url", `http://127.0.0.1:${portOf(redirecting)}`]), 1);
    assert.equal(redirect.code, "PROTOCOL");
  } finally {
    await closeServer(malformed);
    await closeServer(redirecting);
  }
});
