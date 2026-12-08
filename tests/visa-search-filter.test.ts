import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildServer } from "../src/server/app.js";
import { lookupVisaCategory, replaceCompanyRegistry } from "../src/server/company-registry.js";
import { listJobs, openDatabase } from "../src/server/db.js";
import { createAgentSearchExecutor, RunManager } from "../src/server/runs.js";
import { createScrapeTools } from "../src/server/scrape.js";
import { passesHardSearchConstraints } from "../src/server/search/state.js";
import { createAgentSearchTools } from "../src/server/search/tools.js";
import type { Criteria, Settings, VisaCategory } from "../src/shared.js";

const baseCriteria: Criteria = {
  roles: ["Backend Engineer"],
  locations: ["Tokyo"],
  remoteOnly: false,
  keywords: ["TypeScript"],
  excludeKeywords: [],
  employmentTypes: [],
  maxJobsPerRun: 10,
};

const baseSettings: Settings = {
  provider: "job-sequencer-faux",
  model: "fixture",
  source: "freehire",
  enabledSources: ["freehire"],
  customSources: [],
  scoreThreshold: 60,
  maxResults: 10,
  cvPages: 2,
  coverLetterPages: 1,
};

const c1: VisaCategory = { category: 1, basis: "jpx_listed", checkedAt: "2026-04-15T00:00:00.000Z", note: "" };
const c2: VisaCategory = { category: 2, basis: "user_confirmed", checkedAt: "2026-04-15T00:00:00.000Z", note: "HR confirmed" };

function textResult(value: unknown) {
  const block = (value as { content?: Array<{ type: string; text: string }> }).content?.find((item) => item.type === "text");
  assert.ok(block, "expected text tool result");
  return JSON.parse(block.text) as Record<string, unknown>;
}

test("passesHardSearchConstraints enforces only_c1 and only_c1_c2 while keeping any and prefer_c1_c2 permissive", () => {
  const hitC1 = { title: "Backend Engineer", company: "Mercari", location: "Tokyo", visaCategory: c1 };
  const hitC2 = { title: "Backend Engineer", company: "Acme Japan", location: "Tokyo", visaCategory: c2 };
  const hitUnknown = { title: "Backend Engineer", company: "Unknown Startup", location: "Tokyo", visaCategory: null };

  for (const mode of [undefined, "any", "prefer_c1_c2"] as const) {
    const criteria: Criteria = mode ? { ...baseCriteria, visaCategoryFilter: mode } : baseCriteria;
    assert.equal(passesHardSearchConstraints(hitC1, criteria), true);
    assert.equal(passesHardSearchConstraints(hitC2, criteria), true);
    assert.equal(passesHardSearchConstraints(hitUnknown, criteria), true);
  }

  const onlyC1C2: Criteria = { ...baseCriteria, visaCategoryFilter: "only_c1_c2" };
  assert.equal(passesHardSearchConstraints(hitC1, onlyC1C2), true);
  assert.equal(passesHardSearchConstraints(hitC2, onlyC1C2), true);
  assert.equal(passesHardSearchConstraints(hitUnknown, onlyC1C2), false);

  const onlyC1: Criteria = { ...baseCriteria, visaCategoryFilter: "only_c1" };
  assert.equal(passesHardSearchConstraints(hitC1, onlyC1), true);
  assert.equal(passesHardSearchConstraints(hitC2, onlyC1), false);
  assert.equal(passesHardSearchConstraints(hitUnknown, onlyC1), false);
});

test("createAgentSearchTools enriches hits with visaCategory and gates promising counts in strict modes", async () => {
  const db = openDatabase(":memory:");
  try {
    replaceCompanyRegistry(db, "jpx_listed", [{ companyKey: "メルカリ", name: "株式会社メルカリ", category: 1, note: "" }], "2026-04-15T00:00:00.000Z");
    replaceCompanyRegistry(db, "user_confirmed", [{ companyKey: "acmejapan", name: "Acme Japan K.K.", category: 2, note: "HR confirmed" }], "2026-04-16T00:00:00.000Z");

    const tools = createAgentSearchTools({
      sources: [{ key: "freehire" }],
      goal: { criteria: { ...baseCriteria, visaCategoryFilter: "only_c1" }, enabledSources: ["freehire"] },
      lookupVisaCategory: (company) => lookupVisaCategory(db, company),
      createSourceTools: () => createScrapeTools({
        source: "freehire",
        runCli: async () => ({
          stdout: JSON.stringify({
            meta: { count: 3 },
            results: [
              { id: "c1-job", title: "Backend Engineer", url: "https://example.test/c1", company: "株式会社メルカリ", location: "Tokyo" },
              { id: "c2-job", title: "Backend Engineer", url: "https://example.test/c2", company: "Acme Japan K.K.", location: "Tokyo" },
              { id: "unk-job", title: "Backend Engineer", url: "https://example.test/unk", company: "Unknown Startup", location: "Tokyo" },
            ],
          }),
          stderr: "",
          code: 0,
        }),
      }),
    });

    const response = textResult(await tools.searchJobs.execute("call-1", { source: "freehire", query: "Backend", location: "Tokyo", limit: 10 }, undefined, undefined, undefined as never));
    const hits = response.hits as Array<{ sourceId: string; visaCategory: VisaCategory | null }>;
    assert.equal(hits.length, 3);
    assert.equal(hits.find((hit) => hit.sourceId === "c1-job")?.visaCategory?.category, 1);
    assert.equal(hits.find((hit) => hit.sourceId === "c2-job")?.visaCategory?.category, 2);
    assert.equal(hits.find((hit) => hit.sourceId === "unk-job")?.visaCategory, null);

    const snapshot = tools.state.snapshot();
    assert.equal(snapshot.sourceStats.freehire.promisingHits, 1);
  } finally {
    db.close();
  }
});

test("RunManager + createAgentSearchExecutor enforces only_c1, only_c1_c2, and guides prefer_c1_c2", async () => {
  async function runWithFilter(filter: "only_c1" | "only_c1_c2" | "prefer_c1_c2") {
    const db = openDatabase(":memory:");
    let capturedPrompt = "";
    try {
      replaceCompanyRegistry(db, "jpx_listed", [{ companyKey: "メルカリ", name: "株式会社メルカリ", category: 1, note: "" }], "2026-04-15T00:00:00.000Z");
      replaceCompanyRegistry(db, "user_confirmed", [{ companyKey: "acmejapan", name: "Acme Japan K.K.", category: 2, note: "HR confirmed" }], "2026-04-16T00:00:00.000Z");

      let boundTools: ReturnType<typeof createAgentSearchTools> | undefined;
      const executor = createAgentSearchExecutor({
        db,
        loadGuidance: async () => "Use bounded search.",
        createTools: (options) => {
          boundTools = createAgentSearchTools({
            ...options,
            createSourceTools: () => createScrapeTools({
              source: "freehire",
              runCli: async (args) => {
                if (args[0] === "search") {
                  return {
                    stdout: JSON.stringify({
                      meta: { count: 3 },
                      results: [
                        { id: "c1-job", title: "Backend Engineer", url: "https://example.test/c1", company: "株式会社メルカリ", location: "Tokyo" },
                        { id: "c2-job", title: "Backend Engineer", url: "https://example.test/c2", company: "Acme Japan K.K.", location: "Tokyo" },
                        { id: "unk-job", title: "Backend Engineer", url: "https://example.test/unk", company: "Unknown Startup", location: "Tokyo" },
                      ],
                    }),
                    stderr: "",
                    code: 0,
                  };
                }
                const id = args[1];
                return {
                  stdout: JSON.stringify({ id, title: "Backend Engineer", url: `https://example.test/${id.replace("-job", "")}`, description: "Build TypeScript services in Tokyo." }),
                  stderr: "",
                  code: 0,
                };
              },
            }),
          });
          return boundTools;
        },
        createSession: async () => ({
          subscribe: () => () => {},
          prompt: async () => {},
          abort: async () => {},
          dispose: () => {},
        }),
        runPi: async ({ prompt, onAssistantText }) => {
          capturedPrompt = prompt;
          assert.ok(boundTools);
          await boundTools.searchJobs.execute("s1", { source: "freehire", query: "Backend", location: "Tokyo", limit: 10 }, undefined, undefined, undefined as never);
          await boundTools.finishSearch.execute("f1", { reason: "Budget exhausted", reasonCategory: "budget_exhausted" }, undefined, undefined, undefined as never);
          // Model deliberately returns all three jobs to test deterministic enforcement.
          onAssistantText?.(JSON.stringify({
            jobs: [
              { sourceId: "c1-job", source: "freehire", url: "https://example.test/c1", company: "株式会社メルカリ", role: "Backend Engineer", location: "Tokyo", posting: "Build TypeScript services.", score: 88, reason: "C1 match", strengths: ["TS"], gaps: [] },
              { sourceId: "c2-job", source: "freehire", url: "https://example.test/c2", company: "Acme Japan K.K.", role: "Backend Engineer", location: "Tokyo", posting: "Build TypeScript services.", score: 85, reason: "C2 match", strengths: ["TS"], gaps: [] },
              { sourceId: "unk-job", source: "freehire", url: "https://example.test/unk", company: "Unknown Startup", role: "Backend Engineer", location: "Tokyo", posting: "Build TypeScript services.", score: 82, reason: "Unknown match", strengths: ["TS"], gaps: [] },
            ],
          }));
        },
      });

      const manager = new RunManager(db, executor, async () => ({
        profile: "# Candidate\nBackend TypeScript engineer",
        criteria: { ...baseCriteria, visaCategoryFilter: filter },
        settings: baseSettings,
        searchBudget: { maxSearchCalls: 1, maxDetailCalls: 0, minSearchesPerSource: 1 },
      }));
      const started = await manager.start();
      const runId = typeof started === "string" ? started : (started as { runId?: string; id?: string }).runId ?? (started as { id?: string }).id!;
      for (let i = 0; i < 60; i++) {
        const current = db.prepare("SELECT status, error FROM runs WHERE id=?").get(runId) as { status: string; error?: string };
        if (current.status !== "running" && current.status !== "queued") {
          assert.equal(current.status, "succeeded", current.error ?? "run failed");
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const savedCompanies = listJobs(db).map((job) => job.company).sort();
      return { savedCompanies, capturedPrompt };
    } finally {
      db.close();
    }
  }

  const onlyC1 = await runWithFilter("only_c1");
  assert.deepEqual(onlyC1.savedCompanies, ["株式会社メルカリ"]);
  assert.match(onlyC1.capturedPrompt, /never guess|never invent/i);

  const onlyC1C2 = await runWithFilter("only_c1_c2");
  assert.deepEqual(onlyC1C2.savedCompanies, ["Acme Japan K.K.", "株式会社メルカリ"]);

  const preferC1C2 = await runWithFilter("prefer_c1_c2");
  assert.deepEqual(preferC1C2.savedCompanies, ["Acme Japan K.K.", "Unknown Startup", "株式会社メルカリ"]);
  assert.match(preferC1C2.capturedPrompt, /prefer|prioritize/i);
});

test("criteria API persists visaCategoryFilter and rejects invalid values", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pjs-visa-criteria-"));
  const db = openDatabase(":memory:");
  const app = await buildServer({ dataDir: dir, db });
  try {
    const ok = await app.inject({
      method: "PUT",
      url: "/api/criteria",
      payload: { ...baseCriteria, visaCategoryFilter: "only_c1" },
    });
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.json().visaCategoryFilter, "only_c1");

    const loaded = await app.inject({ url: "/api/criteria" });
    assert.equal(loaded.statusCode, 200);
    assert.equal(loaded.json().visaCategoryFilter, "only_c1");

    const invalid = await app.inject({
      method: "PUT",
      url: "/api/criteria",
      payload: { ...baseCriteria, visaCategoryFilter: "only_c3" },
    });
    assert.equal(invalid.statusCode, 400);
  } finally {
    await app.close();
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});
