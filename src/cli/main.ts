#!/usr/bin/env node
import { lstat, mkdir, open, rmdir, stat, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { z } from "zod";
import { jobStages, type JobStage } from "../shared.js";
import {
  CliError,
  DEFAULT_BASE_URL,
  JobRecordSchema,
  RunRecordSchema,
  parseBaseUrl,
  projectRun,
  requestJson,
  requestPdf,
  type CliJobRecord,
  type CliRunRecord,
  type ProjectedRun,
} from "./client.js";
import { documentState, isNotApplied, isReadyToApply, projectJob, type DocumentState, type ProjectedJob } from "./jobs.js";

type OptionValues = Record<string, string | boolean | undefined>;
type OptionDefinitions = Record<string, { type: "string" | "boolean" }>;

/** Options whose next token is a value, used to find the command path before strict parsing. */
const VALUE_OPTIONS: Record<string, true> = {
  "base-url": true,
  stage: true,
  documents: true,
  limit: true,
  timeout: true,
  "idempotency-key": true,
  "output-dir": true,
  "submitted-at": true,
  channel: true,
  notes: true,
};

/** Smallest remaining wait window worth one more poll; below this the deadline is reported. */
const MIN_POLL_WINDOW_MS = 250;
const POLL_INTERVAL_MS = 1_000;
const REQUEST_CAP_MS = 10_000;

const uuidSchema = z.string().uuid();
const runIdResponseSchema = z.object({ runId: uuidSchema });
const runsResponseSchema = z.object({ runs: z.array(RunRecordSchema) });
const cancelResponseSchema = z.object({ ok: z.literal(true) });

function usage(message: string): CliError {
  return new CliError("USAGE", message);
}

function writeJson(value: unknown): void {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}

function writeHuman(lines: string[]): void {
  process.stdout.write(`${lines.join("\n")}\n`);
}

function scanArgs(argv: string[]): { positionals: string[]; help: boolean } {
  const positionals: string[] = [];
  let help = false;
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--help") {
      help = true;
      continue;
    }
    if (token.startsWith("--")) {
      const name = token.slice(2).split("=", 2)[0] ?? "";
      if (!token.includes("=") && Object.hasOwn(VALUE_OPTIONS, name)) index += 1;
      continue;
    }
    positionals.push(token);
  }
  return { positionals, help };
}

function parseCommand(argv: string[], options: OptionDefinitions): { values: OptionValues; positionals: string[] } {
  try {
    const parsed = parseArgs({ args: argv, options, allowPositionals: true, strict: true });
    return { values: parsed.values, positionals: parsed.positionals };
  } catch (error) {
    throw usage(error instanceof Error ? error.message : "Invalid arguments.");
  }
}

function commonOptions(): OptionDefinitions {
  return { json: { type: "boolean" }, "base-url": { type: "string" } };
}

function expectPositionals(positionals: string[], count: number, usageLine: string): void {
  if (positionals.length !== count) throw usage(`Unexpected arguments. Usage: ${usageLine}`);
}

function resolveBaseUrl(values: OptionValues): URL {
  const raw = values["base-url"];
  return parseBaseUrl(typeof raw === "string" ? raw : DEFAULT_BASE_URL);
}

function requireUuid(value: string, label: string): string {
  if (!uuidSchema.safeParse(value).success) throw usage(`${label} must be a UUID, received "${value}".`);
  return value;
}

function parseIntegerOption(raw: unknown, flag: string, min: number, max: number, fallback: number): number {
  if (raw === undefined) return fallback;
  if (typeof raw !== "string" || !/^-?\d+$/.test(raw)) throw usage(`${flag} must be an integer.`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) throw usage(`${flag} must be between ${min} and ${max}.`);
  return value;
}

function jobLines(job: ProjectedJob): string[] {
  return [
    `job:          ${job.id}`,
    `stage:        ${job.stage}`,
    `company:      ${job.company}`,
    `role:         ${job.role}`,
    `location:     ${job.location || "-"}`,
    `score:        ${job.score}`,
    `source:       ${job.source}`,
    `url:          ${job.url}`,
    `documents:    ${job.documents}`,
    `readyToApply: ${job.readyToApply ? "yes" : "no"}`,
    `firstSeenAt:  ${job.firstSeenAt}`,
    `updatedAt:    ${job.updatedAt}`,
    `approvedAt:   ${job.approvedAt ?? "-"}`,
    `submittedAt:  ${job.submittedAt ?? "-"}`,
  ];
}

function runLines(run: ProjectedRun): string[] {
  const lines = [
    `run:           ${run.id}`,
    `workflow:      ${run.workflow}`,
    `status:        ${run.status}`,
    `jobId:         ${run.job_id ?? "-"}`,
    `provider:      ${run.provider || "-"}`,
    `model:         ${run.model || "-"}`,
    `errorCode:     ${run.error_code ?? "-"}`,
    `attempts:      ${run.attempt_count ?? "-"}`,
    `tokens:        ${run.total_tokens ?? `${run.input_tokens ?? "-"}/${run.output_tokens ?? "-"}`}`,
    `estimatedCost: ${run.estimated_cost ?? "-"}`,
    `startedAt:     ${run.started_at}`,
    `finishedAt:    ${run.finished_at ?? "-"}`,
  ];
  if (run.search) {
    lines.push(`search:        jobsFound=${run.search.jobsFound} recommended=${run.search.recommended} discarded=${run.search.discarded} duplicatesSkipped=${run.search.duplicatesSkipped}`);
    if (run.search.errorCount > 0) lines.push(`partial source issues: ${run.search.errorCount} error(s), ${run.search.warningCount} warning(s)`);
    else if (run.search.warningCount > 0) lines.push(`warnings: ${run.search.warningCount}`);
  }
  return lines;
}

function reportError(error: unknown, json: boolean): number {
  const cli = error instanceof CliError ? error : new CliError("PROTOCOL", error instanceof Error && error.message ? error.message : "Unexpected failure.");
  if (json) {
    const payload = { error: { code: cli.code, message: cli.message, ...(cli.status === undefined ? {} : { status: cli.status }) } };
    process.stderr.write(`${JSON.stringify(payload)}\n`);
  } else {
    process.stderr.write(`jobseq: ${cli.message}\n`);
  }
  if (cli.code === "USAGE") return 2;
  if (cli.code === "WAIT_TIMEOUT") return 3;
  return 1;
}

async function fetchJob(baseUrl: URL, id: string): Promise<CliJobRecord> {
  return requestJson(baseUrl, `/api/jobs/${encodeURIComponent(id)}`, JobRecordSchema);
}

async function fetchRun(baseUrl: URL, id: string, timeoutMs: number): Promise<CliRunRecord> {
  return requestJson(baseUrl, `/api/runs/${encodeURIComponent(id)}`, RunRecordSchema, undefined, timeoutMs);
}

async function healthCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, commonOptions());
  expectPositionals(positionals, 1, "jobseq health [--json] [--base-url <origin>]");
  const baseUrl = resolveBaseUrl(values);
  const body = await requestJson(baseUrl, "/health", z.object({ ok: z.literal(true), service: z.literal("job-sequencer") }));
  if (values.json) writeJson(body);
  else writeHuman(["job-sequencer: ok"]);
  return 0;
}

/** An ambiguous failure may have already started a run; never retry implicitly. */
function withAmbiguousSearchGuidance(error: unknown, key: string | undefined): unknown {
  if (!(error instanceof CliError)) return error;
  const ambiguous = error.code === "CONNECTION" || (error.code === "HTTP" && (error.status ?? 0) >= 500);
  if (!ambiguous) return error;
  const guidance = key
    ? `The request may have reached the backend. Retry with the same --idempotency-key ${key} to reconcile, or inspect recent runs with: jobseq runs list`
    : "The request may have reached the backend. Check whether a run started with: jobseq runs list";
  return new CliError(error.code, `${error.message} ${guidance}`, error.status);
}

async function searchStartCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, { ...commonOptions(), "idempotency-key": { type: "string" } });
  expectPositionals(positionals, 2, "jobseq search start [--idempotency-key <key>] [--json] [--base-url <origin>]");
  const baseUrl = resolveBaseUrl(values);
  const rawKey = values["idempotency-key"];
  let key: string | undefined;
  if (typeof rawKey === "string") {
    key = rawKey.trim();
    if (!key || key.length > 200) throw usage("--idempotency-key must be 1 to 200 characters after trimming.");
  }
  let started: { runId: string };
  try {
    started = await requestJson(baseUrl, "/api/scrape", runIdResponseSchema, { method: "POST", ...(key ? { headers: { "idempotency-key": key } } : {}) });
  } catch (error) {
    throw withAmbiguousSearchGuidance(error, key);
  }
  if (values.json) writeJson({ runId: started.runId });
  else writeHuman([`search run started: ${started.runId}`, `wait for it: jobseq runs wait ${started.runId} --timeout 600`]);
  return 0;
}

async function runsListCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, { ...commonOptions(), limit: { type: "string" } });
  expectPositionals(positionals, 2, "jobseq runs list [--limit <1-100>] [--json] [--base-url <origin>]");
  const limit = parseIntegerOption(values.limit, "--limit", 1, 100, 20);
  const baseUrl = resolveBaseUrl(values);
  const body = await requestJson(baseUrl, `/api/runs?limit=${limit}`, runsResponseSchema);
  const runs = body.runs.map(projectRun);
  if (values.json) writeJson({ runs });
  else writeHuman(runs.flatMap((run, index) => (index === 0 ? runLines(run) : ["", ...runLines(run)])));
  return 0;
}

async function runsShowCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, commonOptions());
  expectPositionals(positionals, 3, "jobseq runs show <run-id> [--json] [--base-url <origin>]");
  const id = requireUuid(positionals[2], "run-id");
  const baseUrl = resolveBaseUrl(values);
  const run = projectRun(await fetchRun(baseUrl, id, REQUEST_CAP_MS));
  if (values.json) writeJson({ run });
  else writeHuman(runLines(run));
  return 0;
}

async function runsWaitCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, { ...commonOptions(), timeout: { type: "string" } });
  expectPositionals(positionals, 3, "jobseq runs wait <run-id> [--timeout <seconds>] [--json] [--base-url <origin>]");
  const id = requireUuid(positionals[2], "run-id");
  const timeoutSeconds = parseIntegerOption(values.timeout, "--timeout", 1, Number.MAX_SAFE_INTEGER, 120);
  const baseUrl = resolveBaseUrl(values);
  const deadline = Date.now() + timeoutSeconds * 1000;
  while (true) {
    const remaining = deadline - Date.now();
    if (remaining < MIN_POLL_WINDOW_MS) {
      throw new CliError("WAIT_TIMEOUT", `Waiting for run ${id} timed out after ${timeoutSeconds}s. The run continues on the backend; inspect it with: jobseq runs show ${id}`);
    }
    const run = projectRun(await fetchRun(baseUrl, id, Math.min(REQUEST_CAP_MS, remaining)));
    if (run.status !== "queued" && run.status !== "running") {
      if (values.json) writeJson({ run });
      else writeHuman(runLines(run));
      return run.status === "succeeded" ? 0 : 4;
    }
    await delay(Math.min(POLL_INTERVAL_MS, Math.max(deadline - Date.now(), 0)));
  }
}

async function runsCancelCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, { ...commonOptions(), confirm: { type: "boolean" } });
  expectPositionals(positionals, 3, "jobseq runs cancel <run-id> --confirm [--json] [--base-url <origin>]");
  const id = requireUuid(positionals[2], "run-id");
  if (values.confirm !== true) throw usage("Refusing to cancel without --confirm: jobseq runs cancel <run-id> --confirm");
  const baseUrl = resolveBaseUrl(values);
  const body = await requestJson(baseUrl, `/api/runs/${encodeURIComponent(id)}/cancel`, cancelResponseSchema, { method: "POST" });
  if (values.json) writeJson(body);
  else writeHuman([`cancel requested for run: ${id}`]);
  return 0;
}

type JobFilters = { stages: JobStage[]; documents: "any" | DocumentState; unapplied: boolean; ready: boolean };

function parseStages(raw: unknown): JobStage[] {
  if (raw === undefined) return [...jobStages];
  if (typeof raw !== "string") throw usage("--stage must be a comma-separated list of stages.");
  const stages: JobStage[] = [];
  for (const part of raw.split(",")) {
    const stage = jobStages.find((value) => value === part);
    if (!stage) throw usage(`Invalid stage "${part}". Valid stages: ${jobStages.join(", ")}.`);
    if (!stages.includes(stage)) stages.push(stage);
  }
  return stages;
}

function parseDocuments(raw: unknown): "any" | DocumentState {
  if (raw === undefined) return "any";
  if (typeof raw === "string" && (raw === "any" || raw === "none" || raw === "incomplete" || raw === "verified")) return raw;
  throw usage('--documents must be one of: any, none, incomplete, verified.');
}

function parseJobFilters(values: OptionValues): JobFilters {
  return {
    stages: parseStages(values.stage),
    documents: parseDocuments(values.documents),
    unapplied: values.unapplied === true,
    ready: values["ready-to-apply"] === true,
  };
}

async function filteredJobs(baseUrl: URL, filters: JobFilters): Promise<CliJobRecord[]> {
  const query = encodeURIComponent(filters.stages.join(","));
  const body = await requestJson(baseUrl, `/api/jobs?stage=${query}`, z.object({ jobs: z.array(JobRecordSchema) }));
  return body.jobs.filter((job) => {
    if (filters.documents !== "any" && documentState(job) !== filters.documents) return false;
    if (filters.unapplied && !isNotApplied(job)) return false;
    if (filters.ready && !isReadyToApply(job)) return false;
    return true;
  });
}

async function jobsListCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, {
    ...commonOptions(),
    stage: { type: "string" },
    documents: { type: "string" },
    unapplied: { type: "boolean" },
    "ready-to-apply": { type: "boolean" },
    limit: { type: "string" },
  });
  expectPositionals(positionals, 2, "jobseq jobs list [--stage <stages>] [--documents any|none|incomplete|verified] [--unapplied] [--ready-to-apply] [--limit <1-1000>] [--json] [--base-url <origin>]");
  const limit = parseIntegerOption(values.limit, "--limit", 1, 1000, 20);
  const baseUrl = resolveBaseUrl(values);
  const jobs = (await filteredJobs(baseUrl, parseJobFilters(values))).map(projectJob);
  if (values.json) writeJson({ total: jobs.length, jobs: jobs.slice(0, limit) });
  else writeHuman([`total: ${jobs.length}`, ...jobs.slice(0, limit).flatMap((job) => ["", ...jobLines(job).map((line) => `  ${line}`)])]);
  return 0;
}

async function jobsCountCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, {
    ...commonOptions(),
    stage: { type: "string" },
    documents: { type: "string" },
    unapplied: { type: "boolean" },
    "ready-to-apply": { type: "boolean" },
  });
  expectPositionals(positionals, 2, "jobseq jobs count [--stage <stages>] [--documents any|none|incomplete|verified] [--unapplied] [--ready-to-apply] [--json] [--base-url <origin>]");
  const baseUrl = resolveBaseUrl(values);
  const count = (await filteredJobs(baseUrl, parseJobFilters(values))).length;
  if (values.json) writeJson({ count });
  else writeHuman([`count: ${count}`]);
  return 0;
}

async function jobsShowCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, commonOptions());
  expectPositionals(positionals, 3, "jobseq jobs show <job-id> [--json] [--base-url <origin>]");
  const id = requireUuid(positionals[2], "job-id");
  const baseUrl = resolveBaseUrl(values);
  const job = projectJob(await fetchJob(baseUrl, id));
  if (values.json) writeJson({ job });
  else writeHuman(jobLines(job));
  return 0;
}

function notReadyReason(job: CliJobRecord): string {
  if (job.stage !== "Ready") return `stage is ${job.stage}, not Ready`;
  if (job.submitted_at) return "a submission is already recorded";
  if (!job.approved_at) return "documents are not approved yet";
  if (documentState(job) !== "verified") return "documents are not verified (both PDFs must exist and verification must have succeeded)";
  return "job is not ready to apply";
}

function assertReadyToApply(job: CliJobRecord): void {
  if (isReadyToApply(job)) return;
  throw new CliError("NOT_READY", `Job ${job.id} is not ready to apply: ${notReadyReason(job)}. jobseq changed nothing; finish this in the dashboard (approve verified documents) first.`);
}

function assertPostingUrl(job: CliJobRecord): void {
  let url: URL;
  try {
    url = new URL(job.url);
  } catch {
    throw new CliError("NOT_READY", `Job ${job.id} has no usable posting URL, so computer-use application cannot proceed.`);
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) {
    throw new CliError("NOT_READY", `Job ${job.id} posting URL must be http(s) without embedded credentials.`);
  }
}

function readinessSnapshot(job: CliJobRecord) {
  return {
    updatedAt: job.updated_at,
    approvedAt: job.approved_at ?? null,
    checkedAt: job.verification?.checkedAt ?? null,
    cvPdf: job.cv_pdf ?? null,
    coverLetterPdf: job.cover_letter_pdf ?? null,
  };
}

function assertUnchanged(initial: CliJobRecord, current: CliJobRecord): void {
  const before = readinessSnapshot(initial);
  const after = readinessSnapshot(current);
  const changed = Object.keys(before).some((key) => before[key as keyof typeof before] !== after[key as keyof typeof after]);
  if (!changed && isReadyToApply(current)) return;
  throw new CliError("NOT_READY", `Job ${current.id} changed while documents were being prepared (concurrent update detected). Nothing was written; re-run once the job is stable.`);
}

async function ensureParentDirectory(parent: string): Promise<void> {
  let info;
  try {
    info = await stat(parent);
  } catch {
    throw new CliError("OUTPUT_IO", `The parent directory does not exist: ${parent}. Create it first; jobseq only creates the final directory.`);
  }
  if (!info.isDirectory()) throw new CliError("OUTPUT_IO", `The parent path is not a directory: ${parent}`);
}

async function ensureDestinationFree(destination: string): Promise<void> {
  try {
    await lstat(destination);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw new CliError("OUTPUT_IO", `Could not inspect ${destination}.`);
  }
  throw new CliError("OUTPUT_CONFLICT", `Destination already exists: ${destination}. jobseq never overwrites an existing path, including symlinks.`);
}

/**
 * Ownership handoff: the file counts as owned the moment the exclusive open succeeds,
 * so a mid-write failure still leaves a file this command may remove, while an EEXIST
 * open leaves another writer's file untouched.
 */
async function writeOwnedFile(path: string, data: Uint8Array, owned: string[]): Promise<void> {
  const handle = await open(path, "wx");
  owned.push(path);
  try {
    await handle.writeFile(data);
  } finally {
    await handle.close();
  }
}

async function removeOwnedOutput(paths: string[], directory: string | undefined): Promise<void> {
  for (const path of paths) {
    try {
      await unlink(path);
    } catch {
      // Best effort: only files this command created are unlinked.
    }
  }
  if (!directory) return;
  try {
    await rmdir(directory);
  } catch {
    // Best effort and never recursive: a non-empty directory stays for inspection.
  }
}

async function jobsPrepareApplyCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, { ...commonOptions(), "output-dir": { type: "string" } });
  expectPositionals(positionals, 3, "jobseq jobs prepare-apply <job-id> --output-dir <path> [--json] [--base-url <origin>]");
  const id = requireUuid(positionals[2], "job-id");
  const rawOutputDir = values["output-dir"];
  if (typeof rawOutputDir !== "string" || !rawOutputDir.trim()) throw usage("--output-dir is required: pass a new directory for the copied documents.");
  const baseUrl = resolveBaseUrl(values);
  const destination = resolve(process.cwd(), rawOutputDir);
  await ensureParentDirectory(dirname(destination));
  await ensureDestinationFree(destination);

  const initial = await fetchJob(baseUrl, id);
  assertReadyToApply(initial);
  assertPostingUrl(initial);

  const cv = await requestPdf(baseUrl, `/api/files/${encodeURIComponent(id)}/cv.pdf`);
  const coverLetter = await requestPdf(baseUrl, `/api/files/${encodeURIComponent(id)}/cover-letter.pdf`);

  const current = await fetchJob(baseUrl, id);
  assertUnchanged(initial, current);

  const cvPath = join(destination, "cv.pdf");
  const coverLetterPath = join(destination, "cover-letter.pdf");
  const created: string[] = [];
  try {
    await mkdir(destination);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new CliError("OUTPUT_CONFLICT", `Destination already exists: ${destination}. jobseq never overwrites an existing path.`);
    throw new CliError("OUTPUT_IO", `Could not create ${destination}.`);
  }
  try {
    await writeOwnedFile(cvPath, cv, created);
    await writeOwnedFile(coverLetterPath, coverLetter, created);
  } catch (error) {
    await removeOwnedOutput(created, destination);
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new CliError("OUTPUT_CONFLICT", `A file already exists inside ${destination}; it was left untouched.`);
    throw new CliError("OUTPUT_IO", `Could not write the documents to ${destination}.`);
  }

  const job = projectJob(current);
  if (values.json) {
    writeJson({ job, files: { cv: cvPath, coverLetter: coverLetterPath }, requiresSubmissionConfirmation: true });
  } else {
    writeHuman([
      ...jobLines(job),
      `cv file:      ${cvPath}`,
      `coverLetter:  ${coverLetterPath}`,
      "",
      "prepare-apply only copied the approved PDFs; it did not open the posting or submit anything.",
      `after you actually submit, record it: jobseq jobs record-applied ${job.id} --submitted-at <YYYY-MM-DD> --confirm-submitted`,
    ]);
  }
  return 0;
}

const isoCalendarDate = /^\d{4}-\d{2}-\d{2}$/;
const isoUtcTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;

/** Mirrors the API's submittedAt contract in src/server/app.ts (isoDate). */
function isValidSubmittedAt(value: string): boolean {
  if (isoCalendarDate.test(value)) {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
  }
  return isoUtcTimestamp.test(value) && !Number.isNaN(new Date(value).valueOf());
}

/** A recorded-application POST may have succeeded; never retry, reconcile by reading the job. */
function withAmbiguousRecordGuidance(error: unknown, id: string): unknown {
  if (!(error instanceof CliError)) return error;
  const ambiguous = error.code === "CONNECTION" || (error.code === "HTTP" && (error.status ?? 0) >= 500);
  if (!ambiguous) return error;
  return new CliError(error.code, `${error.message} The application may already be recorded; jobseq never retries automatically. Check the job with: jobseq jobs show ${id}`, error.status);
}

async function jobsRecordAppliedCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseCommand(argv, {
    ...commonOptions(),
    "submitted-at": { type: "string" },
    channel: { type: "string" },
    notes: { type: "string" },
    "confirm-submitted": { type: "boolean" },
  });
  expectPositionals(positionals, 3, "jobseq jobs record-applied <job-id> --submitted-at <date> [--channel <text>] [--notes <text>] --confirm-submitted [--json] [--base-url <origin>]");
  const id = requireUuid(positionals[2], "job-id");
  if (values["confirm-submitted"] !== true) throw usage("--confirm-submitted is required: it asserts that you already submitted this application yourself. jobseq never submits applications.");
  const submittedAt = values["submitted-at"];
  if (typeof submittedAt !== "string" || !isValidSubmittedAt(submittedAt)) throw usage("--submitted-at must be YYYY-MM-DD or a UTC timestamp like 2026-08-12T10:20:30Z.");
  const rawChannel = values.channel;
  const rawNotes = values.notes;
  if (rawChannel !== undefined && typeof rawChannel !== "string") throw usage("--channel must be text.");
  if (rawNotes !== undefined && typeof rawNotes !== "string") throw usage("--notes must be text.");
  const providedChannel = typeof rawChannel === "string" ? rawChannel : undefined;
  const providedNotes = typeof rawNotes === "string" ? rawNotes : undefined;
  if (providedChannel !== undefined && providedChannel.trim().length > 120) throw usage("--channel must be 120 characters or fewer.");
  if (providedNotes !== undefined && providedNotes.length > 20_000) throw usage("--notes must be 20,000 characters or fewer.");
  const baseUrl = resolveBaseUrl(values);

  const job = await fetchJob(baseUrl, id);
  assertReadyToApply(job);
  // Omitted options preserve what the dashboard already stored, matching ApplyDialog.
  const channel = providedChannel !== undefined ? providedChannel.trim() : job.submission_channel ?? "";
  const notes = providedNotes !== undefined ? providedNotes : job.application_notes ?? "";
  if (channel.trim().length > 120) throw new CliError("PROTOCOL", `Job ${id} has a stored submission channel longer than the API allows (120 characters); shorten it in the dashboard first.`);
  if (notes.length > 20_000) throw new CliError("PROTOCOL", `Job ${id} has stored application notes longer than the API allows (20,000 characters); shorten them in the dashboard first.`);

  let updated: CliJobRecord;
  try {
    updated = await requestJson(baseUrl, `/api/jobs/${encodeURIComponent(id)}/applied`, JobRecordSchema, {
      method: "POST",
      body: JSON.stringify({ submittedAt, channel, notes }),
    });
  } catch (error) {
    throw withAmbiguousRecordGuidance(error, id);
  }
  const projected = projectJob(updated);
  if (values.json) writeJson({ job: projected });
  else writeHuman([...jobLines(projected), "", "recorded: this application was already submitted outside jobseq; nothing was sent by jobseq."]);
  return 0;
}

const ROOT_HELP = `jobseq — local Job Sequencer CLI for shell-capable agents (loopback only)

Usage: jobseq <command> [options]
   or: jobseq <command> --help

Commands:
  health                              Check the backend.
  search start                        Start a fresh job search with saved settings.
  runs list|show|wait|cancel          Inspect, wait for, or cancel runs.
  jobs list|count|show                Query jobs; starts nothing.
  jobs prepare-apply <job-id>         Copy approved CV + cover letter PDFs for computer use.
  jobs record-applied <job-id>        Record a submission you already made outside jobseq.

Common options (every command):
  --json                  Print exactly one JSON object on stdout (+ newline).
  --base-url <origin>     Loopback backend origin; default ${DEFAULT_BASE_URL}.
  --help                  Print help and exit 0 without contacting the backend.

Three everyday tasks:
  1. Start a fresh job search and wait for it:
       jobseq search start
       jobseq runs wait <run-id> --timeout 600
  2. Count Recommended jobs with no CV or cover letter yet:
       jobseq jobs count --stage Recommended --documents none
  3. Fetch approved documents for an application you will fill in via computer use:
       jobseq jobs prepare-apply <job-id> --output-dir ./handoff/<job-id>
       (then apply on the posting URL yourself; jobseq never touches the website)
       jobseq jobs record-applied <job-id> --submitted-at <YYYY-MM-DD> --confirm-submitted

Recording versus submitting:
  prepare-apply only copies the approved PDFs to a new directory. record-applied
  only records an application you confirm was already submitted elsewhere
  (--confirm-submitted). jobseq never submits applications, approves documents,
  selects jobs, or generates documents. The operator runs the backend.

Output and privacy:
  --json prints one JSON object on stdout; errors go to stderr as
  {"error":{"code","message","status?"}}. Human mode prints concise lines.
  Job and run output omits postings, notes, file paths, prompts, and raw documents.
  Only loopback (127.0.0.1 or localhost) http origins are accepted.

Exit codes:
  0 success
  1 connection, API, protocol, readiness, or file error
  2 bad arguments (nothing was sent)
  3 wait deadline reached (the backend run keeps going)
  4 waited run ended failed/cancelled/timed_out
  130 interrupted`;

const HELP_ENTRIES: Record<string, string> = {
  "health": `jobseq health [--json] [--base-url <origin>]

Checks the local backend over loopback. Exit 0 when {ok:true,service:"job-sequencer"}
is returned, 1 when the backend cannot be reached.`,
  "search": `jobseq search <command>

Commands:
  start   Start a fresh job search with the saved settings and criteria.`,
  "search start": `jobseq search start [--idempotency-key <key>] [--json] [--base-url <origin>]

Starts one scrape run with saved settings. Prints {runId}; follow it with
"jobseq runs wait <run-id>". Omit the key for a fresh run. An explicit
idempotency key (1-200 chars) makes retries reconcile to the same run; it never
represents a different operation. Failures are never retried automatically.`,
  "runs": `jobseq runs <command>

Commands:
  list    Recent runs (newest first).
  show    One run.
  wait    Wait until a run reaches a terminal status.
  cancel  Request cancellation; requires --confirm and is disruptive.`,
  "runs list": `jobseq runs list [--limit <1-100>] [--json] [--base-url <origin>]

Lists recent runs (default 20, newest first) as safe summaries; scrape runs also
expose derived search counts, never raw summaries or trajectories.`,
  "runs show": `jobseq runs show <run-id> [--json] [--base-url <origin>]

Prints one run: status, counters, and scrape search counts when available.`,
  "runs wait": `jobseq runs wait <run-id> [--timeout <seconds>] [--json] [--base-url <origin>]

Polls every second until the run is terminal (default timeout 120s).
Exit 0 when it succeeded, 4 when it failed/cancelled/timed_out, 3 when the
deadline passed (the backend run keeps going; it is not cancelled).`,
  "runs cancel": `jobseq runs cancel <run-id> --confirm [--json] [--base-url <origin>]

Requests cancellation of an active run. The --confirm flag is mandatory; this is
a disruptive operation and never an automatic fallback for a wait timeout.`,
  "jobs": `jobseq jobs <command>

Commands:
  list              Query jobs with filters.
  count             Count jobs with the same filters; never truncated.
  show              One job.
  prepare-apply     Copy approved documents for a computer-use application.
  record-applied    Record a submission you already made yourself.

Query filters (list/count):
  --stage <stages>          Comma-separated stages; default all stages.
  --documents <state>       any (default), none, incomplete, or verified.
  --unapplied               No recorded submission and not Applied/Interview/Offer/Rejected.
  --ready-to-apply          Ready, approved, verified, and unsubmitted.

Document states: verified = both PDFs present and verification succeeded;
none = no documents or verification at all; incomplete = anything else.`,
  "jobs list": `jobseq jobs list [--stage <stages>] [--documents any|none|incomplete|verified] [--unapplied] [--ready-to-apply] [--limit <1-1000>] [--json] [--base-url <origin>]

Lists filtered jobs in server order (score desc). Default limit 20; "total" is
the full filtered count before the limit.`,
  "jobs count": `jobseq jobs count [--stage <stages>] [--documents any|none|incomplete|verified] [--unapplied] [--ready-to-apply] [--json] [--base-url <origin>]

Counts filtered jobs; result is never truncated by a list limit.`,
  "jobs show": `jobseq jobs show <job-id> [--json] [--base-url <origin>]

Prints one job with its document state, approval, and readiness metadata.`,
  "jobs prepare-apply": `jobseq jobs prepare-apply <job-id> --output-dir <path> [--json] [--base-url <origin>]

Fetches the approved CV and cover letter PDFs for a Ready, approved, verified,
unsubmitted job and copies them as cv.pdf and cover-letter.pdf into a new
directory you name explicitly. Requires the parent directory to exist and the
destination to not exist; nothing is overwritten and no directory is created
recursively. Aborts if the job changes while preparing. It does not open the
posting URL, submit anything, or change job state; after you actually submit,
record it with "jobseq jobs record-applied".`,
  "jobs record-applied": `jobseq jobs record-applied <job-id> --submitted-at <date> [--channel <text>] [--notes <text>] --confirm-submitted [--json] [--base-url <origin>]

Records an application you already submitted outside jobseq; it never submits
anything. --submitted-at accepts YYYY-MM-DD or a UTC timestamp such as
2026-08-12T10:20:30Z. Omitted --channel/--notes keep the values already stored
for the job; pass empty strings to clear them. The job must be Ready, approved,
verified, and unsubmitted; repeating afterwards fails without a second change.`,
};

function helpText(positionals: string[]): string {
  for (let length = Math.min(positionals.length, 2); length > 0; length -= 1) {
    const entry = HELP_ENTRIES[positionals.slice(0, length).join(" ")];
    if (entry) return entry;
  }
  return ROOT_HELP;
}

async function dispatch(argv: string[], positionals: string[]): Promise<number> {
  const [group, sub] = positionals;
  switch (group) {
    case "health":
      return healthCommand(argv);
    case "search":
      if (sub === "start") return searchStartCommand(argv);
      throw usage(`Unknown search command: ${sub ?? "(none)"}. Run jobseq search start.`);
    case "runs":
      if (sub === "list") return runsListCommand(argv);
      if (sub === "show") return runsShowCommand(argv);
      if (sub === "wait") return runsWaitCommand(argv);
      if (sub === "cancel") return runsCancelCommand(argv);
      throw usage(`Unknown runs command: ${sub ?? "(none)"}. Run jobseq runs --help.`);
    case "jobs":
      if (sub === "list") return jobsListCommand(argv);
      if (sub === "count") return jobsCountCommand(argv);
      if (sub === "show") return jobsShowCommand(argv);
      if (sub === "prepare-apply") return jobsPrepareApplyCommand(argv);
      if (sub === "record-applied") return jobsRecordAppliedCommand(argv);
      throw usage(`Unknown jobs command: ${sub ?? "(none)"}. Run jobseq jobs --help.`);
    default:
      throw usage(`Unknown command: ${group ?? "(none)"}. Run jobseq --help for usage.`);
  }
}

async function main(argv: string[]): Promise<number> {
  const { positionals, help } = scanArgs(argv);
  const json = argv.includes("--json");
  try {
    if (help || positionals.length === 0) {
      process.stdout.write(`${helpText(positionals)}\n`);
      return 0;
    }
    return await dispatch(argv, positionals);
  } catch (error) {
    return reportError(error, json);
  }
}

process.on("SIGINT", () => {
  // Ctrl-C stops only this client; the backend run is never cancelled implicitly.
  process.exit(130);
});

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    process.stderr.write(`jobseq: ${error instanceof Error && error.message ? error.message : "Unexpected failure."}\n`);
    process.exitCode = 1;
  },
);
