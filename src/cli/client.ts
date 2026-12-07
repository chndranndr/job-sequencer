import { z } from "zod";
import { jobStages, runStatuses, runWorkflows, type JobStage } from "../shared.js";

export type CliErrorCode =
  | "USAGE"
  | "CONNECTION"
  | "HTTP"
  | "PROTOCOL"
  | "NOT_READY"
  | "OUTPUT_CONFLICT"
  | "OUTPUT_IO"
  | "WAIT_TIMEOUT";

export class CliError extends Error {
  readonly code: CliErrorCode;
  readonly status?: number;
  constructor(code: CliErrorCode, message: string, status?: number) {
    super(message);
    this.name = "CliError";
    this.code = code;
    this.status = status;
  }
}

export const DEFAULT_BASE_URL = "http://127.0.0.1:3000";
const DEFAULT_TIMEOUT_MS = 10_000;

/** Only a loopback http origin without path, query, or credentials is a valid backend target. */
export function parseBaseUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new CliError("USAGE", `--base-url must be an absolute http:// URL such as ${DEFAULT_BASE_URL}.`);
  }
  const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (url.protocol !== "http:" || !loopback || url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
    throw new CliError("USAGE", `--base-url must be a loopback origin like ${DEFAULT_BASE_URL} (http only, host 127.0.0.1 or localhost, no path, query, hash, or credentials).`);
  }
  return url;
}

const optionalNullableString = z.string().nullable().optional();
const jobStageValues = [...jobStages] as [JobStage, ...JobStage[]];

export const JobRecordSchema = z.object({
  id: z.string(),
  source: z.string(),
  url: z.string(),
  company: z.string(),
  role: z.string(),
  location: z.string(),
  score: z.number(),
  stage: z.enum(jobStageValues),
  first_seen_at: z.string(),
  updated_at: z.string(),
  cv_source: optionalNullableString,
  cv_pdf: optionalNullableString,
  cover_letter_source: optionalNullableString,
  cover_letter_pdf: optionalNullableString,
  verification: z.object({ success: z.boolean().nullish(), checkedAt: z.string().nullish() }).nullish(),
  approved_at: optionalNullableString,
  submitted_at: optionalNullableString,
  submission_channel: optionalNullableString,
  application_notes: optionalNullableString,
});
export type CliJobRecord = z.infer<typeof JobRecordSchema>;

const scrapeSummarySchema = z.object({
  jobsFound: z.number(),
  recommended: z.number(),
  discarded: z.number(),
  duplicatesSkipped: z.number(),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
});

export const RunRecordSchema = z.object({
  id: z.string(),
  workflow: z.enum(runWorkflows),
  job_id: optionalNullableString,
  status: z.enum(runStatuses),
  provider: z.string(),
  model: z.string(),
  error_code: optionalNullableString,
  attempt_count: z.number().nullish(),
  input_tokens: z.number().nullish(),
  output_tokens: z.number().nullish(),
  total_tokens: z.number().nullish(),
  estimated_cost: z.number().nullish(),
  started_at: z.string(),
  finished_at: optionalNullableString,
  summary: z.unknown().optional(),
});
export type CliRunRecord = z.infer<typeof RunRecordSchema>;

export type ProjectedSearch = {
  jobsFound: number;
  recommended: number;
  discarded: number;
  duplicatesSkipped: number;
  errorCount: number;
  warningCount: number;
};

export type ProjectedRun = {
  id: string;
  workflow: CliRunRecord["workflow"];
  job_id: string | null;
  status: CliRunRecord["status"];
  provider: string;
  model: string;
  error_code: string | null;
  attempt_count: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  estimated_cost: number | null;
  started_at: string;
  finished_at: string | null;
  search: ProjectedSearch | null;
};

/** Exposes only safe run fields; scrape summaries become derived counts, never raw text. */
export function projectRun(run: CliRunRecord): ProjectedRun {
  const summary = run.workflow === "scrape" ? scrapeSummarySchema.safeParse(run.summary) : undefined;
  const search = summary?.success
    ? {
        jobsFound: summary.data.jobsFound,
        recommended: summary.data.recommended,
        discarded: summary.data.discarded,
        duplicatesSkipped: summary.data.duplicatesSkipped,
        errorCount: summary.data.errors.length,
        warningCount: summary.data.warnings.length,
      }
    : null;
  return {
    id: run.id,
    workflow: run.workflow,
    job_id: run.job_id ?? null,
    status: run.status,
    provider: run.provider,
    model: run.model,
    error_code: run.error_code ?? null,
    attempt_count: run.attempt_count ?? null,
    input_tokens: run.input_tokens ?? null,
    output_tokens: run.output_tokens ?? null,
    total_tokens: run.total_tokens ?? null,
    estimated_cost: run.estimated_cost ?? null,
    started_at: run.started_at,
    finished_at: run.finished_at ?? null,
    search,
  };
}

function apiErrorMessage(text: string, status: number): string {
  if (status >= 500) return "The backend failed to process the request.";
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === "object" && "error" in body && typeof body.error === "string") return body.error;
  } catch {
    // Fall through to the generic message for unexpected bodies.
  }
  return "The backend rejected the request.";
}

async function performFetch(url: URL, init: RequestInit | undefined, timeoutMs: number): Promise<Response> {
  try {
    return await fetch(url, { ...init, redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    if (!(error instanceof Error)) throw new CliError("CONNECTION", `Cannot reach the Job Sequencer backend at ${url.origin}. Make sure it is running (npm start) and retry.`);
    const causeMessage = error.cause instanceof Error ? error.cause.message : "";
    if (/redirect/i.test(causeMessage)) throw new CliError("PROTOCOL", `The backend answered with a redirect for ${url.pathname}; jobseq expects direct responses from the local API.`);
    const timedOut = error.name === "TimeoutError" || /timed out|timeout/i.test(causeMessage);
    throw new CliError("CONNECTION", `Cannot reach the Job Sequencer backend at ${url.origin} (${timedOut ? "request timed out" : "connection failed"}). Make sure it is running (npm start) and retry.`);
  }
}

async function readBodyText(response: Response, url: URL): Promise<string> {
  try {
    return await response.text();
  } catch {
    throw new CliError("CONNECTION", `The connection to ${url.origin} dropped while reading the response.`);
  }
}

export async function requestJson<T>(baseUrl: URL, path: string, schema: z.ZodType<T>, init?: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  const url = new URL(path, baseUrl);
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await performFetch(url, { ...init, headers }, timeoutMs);
  const text = await readBodyText(response, url);
  if (!response.ok) throw new CliError("HTTP", `${apiErrorMessage(text, response.status)} (HTTP ${response.status})`, response.status);
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    throw new CliError("PROTOCOL", `The backend returned invalid JSON for ${url.pathname}.`);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new CliError("PROTOCOL", `The backend returned an unexpected response shape for ${url.pathname}.`);
  return parsed.data;
}

export async function requestPdf(baseUrl: URL, path: string): Promise<Uint8Array> {
  const url = new URL(path, baseUrl);
  const response = await performFetch(url, undefined, DEFAULT_TIMEOUT_MS);
  if (!response.ok) {
    const text = await readBodyText(response, url);
    throw new CliError("HTTP", `${apiErrorMessage(text, response.status)} (HTTP ${response.status})`, response.status);
  }
  const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
  if (!contentType.includes("application/pdf")) throw new CliError("PROTOCOL", `Expected a PDF from ${url.pathname} but the backend sent ${contentType || "no content type"}.`);
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await response.arrayBuffer());
  } catch {
    throw new CliError("CONNECTION", `The connection to ${url.origin} dropped while reading the document.`);
  }
  if (bytes.byteLength === 0) throw new CliError("PROTOCOL", `The backend returned an empty document for ${url.pathname}.`);
  return bytes;
}
