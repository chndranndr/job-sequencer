import type { JobStage } from "../shared.js";
import type { CliJobRecord } from "./client.js";

export type DocumentState = "none" | "incomplete" | "verified";

const appliedStages: readonly JobStage[] = ["Applied", "Interview", "Offer", "Rejected"];

function present(value: string | null | undefined): value is string {
  return typeof value === "string" && value.length > 0;
}

/**
 * Classifies a job from metadata alone: `verified` needs both PDF references and a
 * successful verification, `none` needs no artifact or verification at all, and
 * everything else (one PDF, sources only, stale or failed verification) is `incomplete`.
 */
export function documentState(job: CliJobRecord): DocumentState {
  if (present(job.cv_pdf) && present(job.cover_letter_pdf) && job.verification?.success === true) return "verified";
  const untouched = !present(job.cv_source) && !present(job.cv_pdf) && !present(job.cover_letter_source) && !present(job.cover_letter_pdf) && job.verification == null;
  return untouched ? "none" : "incomplete";
}

/** Metadata eligibility only; files are not guaranteed to exist until fetched. */
export function isReadyToApply(job: CliJobRecord): boolean {
  return job.stage === "Ready" && present(job.approved_at) && documentState(job) === "verified" && !present(job.submitted_at);
}

/** Metadata-only check for `--unapplied`; not proof that no external submission happened. */
export function isNotApplied(job: CliJobRecord): boolean {
  return !present(job.submitted_at) && !appliedStages.includes(job.stage);
}

export type ProjectedJob = {
  id: string;
  source: string;
  url: string;
  company: string;
  role: string;
  location: string;
  score: number;
  stage: JobStage;
  firstSeenAt: string;
  updatedAt: string;
  documents: DocumentState;
  approvedAt: string | null;
  submittedAt: string | null;
  readyToApply: boolean;
};

/** Safe job projection: no posting text, notes, document references, or generation data. */
export function projectJob(job: CliJobRecord): ProjectedJob {
  return {
    id: job.id,
    source: job.source,
    url: job.url,
    company: job.company,
    role: job.role,
    location: job.location,
    score: job.score,
    stage: job.stage,
    firstSeenAt: job.first_seen_at,
    updatedAt: job.updated_at,
    documents: documentState(job),
    approvedAt: job.approved_at ?? null,
    submittedAt: job.submitted_at ?? null,
    readyToApply: isReadyToApply(job),
  };
}
