// Offline HTTP-handler benchmark: node --import=tsx scripts/benchmark-job-list.ts
import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildServer } from "../src/server/app.js";
import { openDatabase } from "../src/server/db.js";

for (const [jobs, companies] of [[1, 1], [100, 100], [1000, 100], [1000, 1000]]) {
  const dir = await mkdtemp(join(tmpdir(), "job-list-bench-"));
  const db = openDatabase(":memory:");
  const app = await buildServer({ db, dataDir: dir });
  try {
    const insert = db.prepare(`INSERT INTO jobs
      (id,source_id,source,url,company,role,posting,score,rank_json,stage,first_seen_at,updated_at)
      VALUES(?,?,'fixture',?,?,'Engineer',?,75,'{}','Recommended','2026-01-01','2026-01-01')`);
    for (let i = 0; i < jobs; i++) insert.run(String(i), String(i), `https://example.test/${i}`, `Example ${i % companies}, Inc.`, "Fixture posting. ".repeat(32));
    const registry = db.prepare("INSERT INTO company_registry VALUES(?,?,?,?,?,?)");
    for (let i = 0; i < 4000; i++) {
      registry.run(`example${i}`, "jpx_listed", `Example ${i}`, 1, "", "2026-01-01");
      if (i % 3 === 0) registry.run(`example${i}`, "user_confirmed", `Example ${i}`, 2, "fixture", "2026-01-02");
    }
    let digest = "";
    const elapsed: number[] = [];
    for (let i = 0; i < 33; i++) {
      const start = performance.now();
      const response = await app.inject({ url: "/api/jobs" });
      const ms = performance.now() - start;
      assert.equal(response.statusCode, 200);
      if (i === 0) {
        assert.equal(response.json().jobs.length, jobs);
        digest = createHash("sha256").update(response.body).digest("hex");
      }
      if (i >= 3) elapsed.push(ms);
    }
    elapsed.sort((a, b) => a - b);
    console.log(JSON.stringify({ jobs, companies, samples: elapsed.length, medianMs: +((elapsed[14] + elapsed[15]) / 2).toFixed(3), responseSha256: digest }));
  } finally {
    await app.close();
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
}
