import test, { type TestContext } from "node:test";
import { StatementSync } from "node:sqlite";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildServer } from "../src/server/app.js";
import {
  decodeCsvBytes,
  lookupVisaCategories,
  lookupVisaCategory,
  normalizeCompanyKey,
  parseConfirmedCompanies,
  parseJpxListedCompanies,
  replaceCompanyRegistry,
} from "../src/server/company-registry.js";
import { getJobDetail, listJobs, openDatabase, persistScrape } from "../src/server/db.js";

test("openDatabase creates company_registry idempotently", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pjs-visa-db-"));
  const dbPath = join(dir, "jobs.sqlite3");
  try {
    const first = openDatabase(dbPath);
    try {
      const tables = (first.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>).map((row) => row.name);
      assert.ok(tables.includes("company_registry"));
    } finally {
      first.close();
    }
    const second = openDatabase(dbPath);
    try {
      const columns = (second.prepare("PRAGMA table_info(company_registry)").all() as Array<{ name: string }>).map((row) => row.name);
      assert.deepEqual(columns, ["company_key", "basis", "name", "category", "note", "imported_at"]);
    } finally {
      second.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("normalizeCompanyKey handles Japanese/English legal forms, NFKC width, and avoids over-matching", () => {
  assert.equal(normalizeCompanyKey("株式会社メルカリ"), "メルカリ");
  assert.equal(normalizeCompanyKey("メルカリ"), "メルカリ");
  assert.equal(normalizeCompanyKey("(株)メルカリ"), "メルカリ");
  assert.equal(normalizeCompanyKey("（株）メルカリ"), "メルカリ");
  assert.equal(normalizeCompanyKey("㈱メルカリ"), "メルカリ");
  assert.equal(normalizeCompanyKey("メルカリ株式会社"), "メルカリ");
  assert.equal(normalizeCompanyKey("合同会社テスト"), "テスト");
  assert.equal(normalizeCompanyKey("有限会社テスト"), "テスト");

  assert.equal(normalizeCompanyKey("Mercari, Inc."), "mercari");
  assert.equal(normalizeCompanyKey("MERCARI INC"), "mercari");
  assert.equal(normalizeCompanyKey("Ｍｅｒｃａｒｉ　Ｉｎｃ．"), "mercari");
  assert.equal(normalizeCompanyKey("Example Co., Ltd."), "example");
  assert.equal(normalizeCompanyKey("Example K.K."), "example");
  assert.equal(normalizeCompanyKey("Example G.K."), "example");
  assert.equal(normalizeCompanyKey("Example LLC"), "example");

  assert.notEqual(normalizeCompanyKey("Sony Group"), normalizeCompanyKey("Sony"));
  assert.equal(normalizeCompanyKey("Sony Group Corporation"), "sonygroup");
  assert.equal(normalizeCompanyKey("Zinc"), "zinc");
  assert.equal(normalizeCompanyKey("Zinc Inc."), "zinc");
});

test("parseJpxListedCompanies imports Japanese and English editions, skips fund products, and fails without a name column", () => {
  const jpCsv = [
    "日付,コード,銘柄名,市場・商品区分",
    "20260401,4385,株式会社メルカリ,プライム（内国株式）",
    "20260401,1306,NEXT FUNDS TOPIX連動型上場投信,ETF・ETN",
    "20260401,8951,日本ビルファンド投資法人,REIT・ベンチャーファンド・カントリーファンド・インフラファンド",
    "20260401,9281,タカラレーベン・インフラ投資法人,インフラファンド",
    "20260401,8421,信金中央金庫,出資証券",
    "20260401,6758,ソニーグループ,プライム（内国株式）",
  ].join("\n");
  const jpEntries = parseJpxListedCompanies(jpCsv);
  assert.deepEqual(
    jpEntries.map((entry) => ({ key: entry.companyKey, category: entry.category })),
    [
      { key: "メルカリ", category: 1 },
      { key: "ソニーグループ", category: 1 },
    ],
  );

  const enCsv = [
    "Code,Name (English),Market/Product Category",
    "4385,\"Mercari, Inc.\",Prime (Domestic Stocks)",
    "1306,NEXT FUNDS TOPIX ETF,ETF/ETN",
    "8951,Nippon Building Fund Inc.,REIT",
    "9281,Takara Leben Infrastructure Fund,Infrastructure Fund",
    "6758,Sony Group Corporation,Prime (Domestic Stocks)",
  ].join("\n");
  const enEntries = parseJpxListedCompanies(enCsv);
  assert.deepEqual(
    enEntries.map((entry) => entry.companyKey),
    ["mercari", "sonygroup"],
  );

  assert.throws(
    () => parseJpxListedCompanies("Code,Market\n4385,Prime\n"),
    /name column/i,
  );
});

test("decodeCsvBytes handles UTF-8 BOM and falls back to Shift_JIS", () => {
  const utf8Bom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from("Name,Market\nMercari,Prime\n", "utf8")]);
  assert.equal(decodeCsvBytes(utf8Bom), "Name,Market\nMercari,Prime\n");

  // Shift_JIS bytes for: "銘柄名,市場・商品区分\n株式会社メルカリ,プライム\n"
  const sjisBytes = Uint8Array.from([
    0x96, 0xc1, 0x95, 0xbf, 0x96, 0xbc, 0x2c, // 銘柄名,
    0x8e, 0x73, 0x8f, 0xea, 0x81, 0x45, 0x8f, 0xa4, 0x95, 0x69, 0x8b, 0xe6, 0x95, 0xaa, 0x0a, // 市場・商品区分\n
    0x8a, 0x94, 0x8e, 0xae, 0x89, 0xef, 0x8e, 0xd0, 0x83, 0x81, 0x83, 0x8b, 0x83, 0x4a, 0x83, 0x8a, 0x2c, // 株式会社メルカリ,
    0x83, 0x76, 0x83, 0x89, 0x83, 0x43, 0x83, 0x80, 0x0a, // プライム\n
  ]);
  const decoded = decodeCsvBytes(sjisBytes);
  assert.equal(decoded, "銘柄名,市場・商品区分\n株式会社メルカリ,プライム\n");
  assert.deepEqual(
    parseJpxListedCompanies(decoded).map((entry) => entry.companyKey),
    ["メルカリ"],
  );
});

test("parseConfirmedCompanies validates categories 1 and 2 and reports row numbers on failure", () => {
  const valid = parseConfirmedCompanies([
    "company,category,note",
    "\"Acme Japan, Inc.\",2,Recruiter confirmed Cat 2",
    "Mercari Inc,1,English alias",
  ].join("\n"));
  assert.deepEqual(valid, [
    { companyKey: "acmejapan", name: "Acme Japan, Inc.", category: 2, note: "Recruiter confirmed Cat 2" },
    { companyKey: "mercari", name: "Mercari Inc", category: 1, note: "English alias" },
  ]);

  assert.throws(
    () => parseConfirmedCompanies("company,category,note\nAcme,2,ok\nBadCo,3,nope\n"),
    /row 3/i,
  );
  assert.throws(
    () => parseConfirmedCompanies("company,category\nBadCo,C1\n"),
    /row 2/i,
  );
});

test("replaceCompanyRegistry replaces only its own basis and user_confirmed wins over jpx_listed", () => {
  const db = openDatabase(":memory:");
  try {
    replaceCompanyRegistry(
      db,
      "jpx_listed",
      [
        { companyKey: "mercari", name: "Mercari, Inc.", category: 1, note: "" },
        { companyKey: "delistedco", name: "Delisted Co., Ltd.", category: 1, note: "" },
      ],
      "2026-04-01T00:00:00.000Z",
    );
    replaceCompanyRegistry(
      db,
      "user_confirmed",
      [
        { companyKey: "mercari", name: "Mercari", category: 2, note: "Override test" },
        { companyKey: "acmejapan", name: "Acme Japan K.K.", category: 2, note: "HR confirmed" },
      ],
      "2026-04-02T00:00:00.000Z",
    );

    assert.deepEqual(lookupVisaCategory(db, "Mercari, Inc."), {
      category: 2,
      basis: "user_confirmed",
      checkedAt: "2026-04-02T00:00:00.000Z",
      note: "Override test",
    });

    replaceCompanyRegistry(
      db,
      "jpx_listed",
      [{ companyKey: "sonygroup", name: "Sony Group Corporation", category: 1, note: "" }],
      "2026-04-10T00:00:00.000Z",
    );

    assert.equal(lookupVisaCategory(db, "Delisted Co., Ltd."), null);
    assert.deepEqual(lookupVisaCategory(db, "Sony Group Corp."), {
      category: 1,
      basis: "jpx_listed",
      checkedAt: "2026-04-10T00:00:00.000Z",
      note: "",
    });
    assert.deepEqual(lookupVisaCategory(db, "Acme Japan K.K."), {
      category: 2,
      basis: "user_confirmed",
      checkedAt: "2026-04-02T00:00:00.000Z",
      note: "HR confirmed",
    });
    assert.equal(lookupVisaCategory(db, "Unknown Startup"), null);
  } finally {
    db.close();
  }
});

test("GET /api/jobs and GET /api/jobs/:id attach visa_category at read time", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pjs-visa-api-"));
  const db = openDatabase(":memory:");
  const app = await buildServer({ dataDir: dir, db });
  try {
    persistScrape(db, {
      jobs: [
        { sourceId: "j1", source: "tokyodev", url: "https://example.test/j1", company: "株式会社メルカリ", role: "Backend", location: "Tokyo", posting: "Go", score: 88, reason: "fit", strengths: [], gaps: [] },
        { sourceId: "j2", source: "tokyodev", url: "https://example.test/j2", company: "Acme Japan K.K.", role: "Backend", location: "Tokyo", posting: "TS", score: 82, reason: "fit", strengths: [], gaps: [] },
        { sourceId: "j3", source: "tokyodev", url: "https://example.test/j3", company: "Unknown Corp", role: "Backend", location: "Tokyo", posting: "Rust", score: 75, reason: "fit", strengths: [], gaps: [] },
      ],
    });

    assert.equal(listJobs(db).every((job) => job.visa_category === null), true);

    replaceCompanyRegistry(db, "jpx_listed", [{ companyKey: "メルカリ", name: "株式会社メルカリ", category: 1, note: "" }], "2026-04-15T00:00:00.000Z");
    replaceCompanyRegistry(db, "user_confirmed", [{ companyKey: "acmejapan", name: "Acme Japan", category: 2, note: "Recruiter email" }], "2026-04-16T00:00:00.000Z");

    const listRes = await app.inject({ url: "/api/jobs" });
    assert.equal(listRes.statusCode, 200);
    const jobs = listRes.json().jobs as Array<{ id: string; company: string; visa_category: unknown }>;
    const byCompany = new Map(jobs.map((job) => [job.company, job]));

    assert.deepEqual(byCompany.get("株式会社メルカリ")?.visa_category, {
      category: 1,
      basis: "jpx_listed",
      checkedAt: "2026-04-15T00:00:00.000Z",
      note: "",
    });
    assert.deepEqual(byCompany.get("Acme Japan K.K.")?.visa_category, {
      category: 2,
      basis: "user_confirmed",
      checkedAt: "2026-04-16T00:00:00.000Z",
      note: "Recruiter email",
    });
    assert.equal(byCompany.get("Unknown Corp")?.visa_category, null);

    const detailId = byCompany.get("Acme Japan K.K.")!.id;
    const detailRes = await app.inject({ url: `/api/jobs/${detailId}` });
    assert.equal(detailRes.statusCode, 200);
    assert.deepEqual(detailRes.json().visa_category, {
      category: 2,
      basis: "user_confirmed",
      checkedAt: "2026-04-16T00:00:00.000Z",
      note: "Recruiter email",
    });
    assert.deepEqual(getJobDetail(db, detailId)?.visa_category, detailRes.json().visa_category);
  } finally {
    await app.close();
    db.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("companies:import CLI validates arguments and imports JPX and confirmed CSVs", async () => {
  const dir = await mkdtemp(join(tmpdir(), "pjs-visa-cli-"));
  const dbPath = join(dir, "jobs.sqlite3");
  const jpxPath = join(dir, "jpx.csv");
  const confirmedPath = join(dir, "confirmed.csv");
  try {
    const noArgs = spawnSync(process.execPath, ["--import=tsx", "scripts/import-companies.ts"], {
      encoding: "utf8",
    });
    assert.notEqual(noArgs.status, 0);
    assert.match(noArgs.stderr + noArgs.stdout, /usage/i);

    await writeFile(jpxPath, "Code,Name (English),Market/Product Category\n4385,\"Mercari, Inc.\",Prime\n1306,TOPIX ETF,ETF/ETN\n", "utf8");
    await writeFile(confirmedPath, "company,category,note\nAcme Japan,2,Confirmed by HR\n", "utf8");

    const ok = spawnSync(
      process.execPath,
      ["--import=tsx", "scripts/import-companies.ts", "--jpx", jpxPath, "--confirmed", confirmedPath, "--db", dbPath],
      { encoding: "utf8" },
    );
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /jpx_listed:\s*1/i);
    assert.match(ok.stdout, /user_confirmed:\s*1/i);

    const db = openDatabase(dbPath);
    try {
      assert.equal(lookupVisaCategory(db, "Mercari, Inc.")?.category, 1);
      assert.equal(lookupVisaCategory(db, "Acme Japan K.K.")?.category, 2);
    } finally {
      db.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

// Observe executions, not preparations: a single cached statement can still do N lookups.
function recordRegistryReads(t: TestContext) {
  const reads: unknown[][] = [];
  for (const method of ["get", "all", "iterate"] as const) {
    const execute = StatementSync.prototype[method];
    t.mock.method(StatementSync.prototype, method, function (this: StatementSync, ...bindings: unknown[]) {
      if (/\bSELECT\b/i.test(this.sourceSQL) && /\b(?:FROM|JOIN)\s+company_registry\b/i.test(this.sourceSQL)) {
        reads.push(bindings);
      }
      return Reflect.apply(execute, this, bindings);
    });
  }
  return reads;
}

function assertBatchedRegistryReads(reads: unknown[][], keys: string[]) {
  assert.equal(reads.length, Math.ceil(keys.length / 500), "registry query executions");
  assert.ok(reads.every((batch) => batch.length > 0 && batch.length <= 500), "bind 1–500 keys per execution");
  assert.deepEqual(reads.flat().sort(), [...keys].sort(), "bind each requested normalized key exactly once");
}

test("registry lookups stay bounded at batch boundaries", (t) => {
  const db = openDatabase(":memory:");
  try {
    const reads = recordRegistryReads(t);
    for (const count of [0, 1, 499, 500, 501, 1000, 1001]) {
      const keys = Array.from({ length: count }, (_, i) => `company${i}`);
      reads.length = 0;
      assert.deepEqual(lookupVisaCategories(db, keys), Array(count).fill(null));
      assertBatchedRegistryReads(reads, keys);
    }
  } finally {
    db.close();
  }
});

test("job lists batch registry reads and preserve overrides, misses, aliases and fresh imports", (t) => {
  const db = openDatabase(":memory:");
  try {
    const insert = db.prepare(`INSERT INTO jobs
      (id,source_id,source,url,company,role,posting,score,rank_json,stage,first_seen_at,updated_at)
      VALUES(?,?,'fixture',?,?,'Engineer','Offline fixture',80,'{}','Recommended','2026-01-01','2026-01-01')`);
    const companies = Array.from({ length: 1100 }, (_, i) => `Example ${i}, Inc.`);
    companies.push("Ｅｘａｍｐｌｅ ０", "株式会社", "Missing");
    companies.forEach((company, i) => insert.run(String(i), String(i), `https://example.test/${i}`, company));
    replaceCompanyRegistry(db, "jpx_listed", [{ companyKey: "example0", name: "Example 0", category: 1 }], "2026-01-01");
    replaceCompanyRegistry(db, "user_confirmed", [
      { companyKey: "example0", name: "Example 0", category: 2, note: "override" },
      { companyKey: "example1099", name: "Example 1099", category: 1 },
    ], "2026-01-02");
    const reads = recordRegistryReads(t);
    const results = new Map(listJobs(db).map((job) => [job.company, job.visa_category]));
    assertBatchedRegistryReads(reads, [...Array.from({ length: 1100 }, (_, i) => `example${i}`), "missing"]);
    assert.equal(results.size, companies.length);
    assert.deepEqual(results.get("Example 0, Inc."), { category: 2, basis: "user_confirmed", checkedAt: "2026-01-02", note: "override" });
    assert.deepEqual(results.get("Ｅｘａｍｐｌｅ ０"), results.get("Example 0, Inc."));
    assert.equal(results.get("Example 1099, Inc.")?.category, 1);
    assert.equal(results.get("Missing"), null);
    assert.equal(results.get("株式会社"), null);
    reads.length = 0;
    assert.deepEqual(listJobs(db, ["Archived"]), []);
    assertBatchedRegistryReads(reads, []);
    replaceCompanyRegistry(db, "user_confirmed", []);
    assert.equal(listJobs(db).find((job) => job.company === "Example 0, Inc.")?.visa_category?.basis, "jpx_listed");
  } finally {
    db.close();
  }
});
