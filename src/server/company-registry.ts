import type { DatabaseSync } from "node:sqlite";
import type { VisaCategory, VisaCategoryBasis } from "../shared.js";

export type CompanyRegistryInput = {
  companyKey: string;
  name: string;
  category: 1 | 2;
  note?: string;
};

const JAPANESE_LEGAL_FORMS = /(?:株式会社|有限会社|合同会社|合資会社|合名会社|\(株\)|\(有\)|\(同\))/g;
const ENGLISH_LEGAL_SUFFIX =
  /(?:[\s,./-]+(?:co\.?\s*,?\s*ltd\.?|corporation|corp\.?|incorporated|inc\.?|limited|ltd\.?|l\.l\.c\.?|llc|k\.k\.?|kk|g\.k\.?|gk|p\.l\.c\.?|plc))[\s,./-]*$/i;
const JPX_NAME_HEADERS = ["銘柄名", "name (english)", "issue name", "company name", "name"];
const JPX_MARKET_HEADERS = ["市場・商品区分", "market/product category", "section/products", "market", "category"];
const JPX_EXCLUDED_MARKET = /\b(?:etf|etn|reit)\b|インフラファンド|infrastructure\s*fund|出資証券|ベンチャーファンド|カントリーファンド/i;

export function normalizeCompanyKey(name: string): string {
  let value = name.normalize("NFKC").trim().toLowerCase();
  value = value.replace(JAPANESE_LEGAL_FORMS, " ").trim();
  while (ENGLISH_LEGAL_SUFFIX.test(value)) {
    value = value.replace(ENGLISH_LEGAL_SUFFIX, "").trim();
  }
  return value.replace(/[^\p{L}\p{N}]+/gu, "");
}

export function decodeCsvBytes(bytes: Uint8Array): string {
  const withoutBom =
    bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
      ? bytes.subarray(3)
      : bytes;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(withoutBom);
  } catch {
    return new TextDecoder("shift_jis").decode(withoutBom);
  }
}

export function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (inQuotes) {
      if (ch === "\"") {
        if (csv[i + 1] === "\"") {
          field += "\"";
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === "\"") {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && csv[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function findHeaderIndex(headers: string[], candidates: readonly string[]): number {
  for (const candidate of candidates) {
    const idx = headers.indexOf(candidate);
    if (idx !== -1) return idx;
  }
  return -1;
}

function isBlankRow(row: string[]): boolean {
  return row.every((cell) => cell.trim() === "");
}

export function parseJpxListedCompanies(csv: string): CompanyRegistryInput[] {
  const rows = parseCsvRows(csv);
  if (rows.length === 0) {
    throw new Error("JPX CSV is empty and has no name column.");
  }
  const headers = rows[0].map((cell) => cell.normalize("NFKC").trim().toLowerCase());
  const nameIdx = findHeaderIndex(headers, JPX_NAME_HEADERS);
  if (nameIdx === -1) {
    throw new Error(`JPX CSV is missing a recognized name column (expected one of: ${JPX_NAME_HEADERS.join(", ")}).`);
  }
  const marketIdx = findHeaderIndex(headers, JPX_MARKET_HEADERS);

  const byKey = new Map<string, CompanyRegistryInput>();
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (isBlankRow(row)) continue;
    if (marketIdx !== -1) {
      const market = (row[marketIdx] ?? "").normalize("NFKC").trim();
      if (JPX_EXCLUDED_MARKET.test(market)) continue;
    }
    const name = (row[nameIdx] ?? "").trim();
    const companyKey = normalizeCompanyKey(name);
    if (!companyKey || byKey.has(companyKey)) continue;
    byKey.set(companyKey, { companyKey, name, category: 1, note: "" });
  }
  return [...byKey.values()];
}

export function parseConfirmedCompanies(csv: string): CompanyRegistryInput[] {
  const rows = parseCsvRows(csv);
  if (rows.length === 0) {
    throw new Error("Confirmed CSV is empty (expected header: company,category[,note]).");
  }
  const headers = rows[0].map((cell) => cell.normalize("NFKC").trim().toLowerCase());
  const companyIdx = headers.indexOf("company");
  const categoryIdx = headers.indexOf("category");
  const noteIdx = headers.indexOf("note");
  if (companyIdx === -1 || categoryIdx === -1) {
    throw new Error("Confirmed CSV must include 'company' and 'category' columns.");
  }

  const byKey = new Map<string, CompanyRegistryInput>();
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (isBlankRow(row)) continue;
    const rowNumber = i + 1;
    const name = (row[companyIdx] ?? "").trim();
    const companyKey = normalizeCompanyKey(name);
    if (!companyKey) {
      throw new Error(`Confirmed CSV row ${rowNumber}: company name is empty.`);
    }
    const rawCategory = (row[categoryIdx] ?? "").normalize("NFKC").trim();
    if (rawCategory !== "1" && rawCategory !== "2") {
      throw new Error(`Confirmed CSV row ${rowNumber}: invalid category "${rawCategory}" (expected 1 or 2).`);
    }
    const note = noteIdx !== -1 ? (row[noteIdx] ?? "").trim() : "";
    byKey.set(companyKey, {
      companyKey,
      name,
      category: rawCategory === "1" ? 1 : 2,
      note,
    });
  }
  return [...byKey.values()];
}

export function replaceCompanyRegistry(
  db: DatabaseSync,
  basis: VisaCategoryBasis,
  entries: readonly CompanyRegistryInput[],
  importedAt = new Date().toISOString(),
): number {
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("DELETE FROM company_registry WHERE basis=?").run(basis);
    const insert = db.prepare(
      "INSERT OR REPLACE INTO company_registry(company_key,basis,name,category,note,imported_at) VALUES(?,?,?,?,?,?)",
    );
    let count = 0;
    for (const entry of entries) {
      if (!entry.companyKey) continue;
      insert.run(entry.companyKey, basis, entry.name, entry.category, entry.note ?? "", importedAt);
      count++;
    }
    db.exec("COMMIT");
    return count;
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch { /* preserve original error */ }
    throw error;
  }
}

/** Match only requested employers; bound SQL parameters without caching across registry imports. */
export function lookupVisaCategories(db: DatabaseSync, companies: readonly string[]): (VisaCategory | null)[] {
  const keys = companies.map(normalizeCompanyKey);
  const unique = [...new Set(keys.filter(Boolean))];
  const matches = new Map<string, VisaCategory>();
  const batchSize = 500;
  for (let i = 0; i < unique.length; i += batchSize) {
    const batch = unique.slice(i, i + batchSize);
    const rows = db.prepare(
      `SELECT company_key, category, basis, imported_at, note FROM company_registry
       WHERE company_key IN (${batch.map(() => "?").join(",")})`,
    ).all(...batch) as { company_key: string; category: 1 | 2; basis: VisaCategoryBasis; imported_at: string; note: string }[];
    for (const row of rows) {
      // A confirmed entry takes precedence regardless of SQLite's result order.
      if (row.basis === "user_confirmed" || !matches.has(row.company_key)) {
        matches.set(row.company_key, { category: row.category, basis: row.basis, checkedAt: row.imported_at, note: row.note });
      }
    }
  }
  return keys.map((key) => matches.get(key) ?? null);
}

export function lookupVisaCategory(db: DatabaseSync, company: string): VisaCategory | null {
  return lookupVisaCategories(db, [company])[0];
}
