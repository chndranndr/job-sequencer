#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  decodeCsvBytes,
  parseConfirmedCompanies,
  parseJpxListedCompanies,
  replaceCompanyRegistry,
} from "../src/server/company-registry.js";
import { openDatabase } from "../src/server/db.js";

const USAGE = "Usage: npm run companies:import -- [--jpx <listed.csv>] [--confirmed <confirmed.csv>] [--db <data/jobs.sqlite3>]";

type CliOptions = {
  jpxPath?: string;
  confirmedPath?: string;
  dbPath: string;
};

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { dbPath: resolve(process.cwd(), "data/jobs.sqlite3") };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--jpx" || arg === "--confirmed" || arg === "--db") {
      const value = argv[++i];
      if (!value || value.startsWith("--")) {
        throw new Error(`Missing value for ${arg}.\n${USAGE}`);
      }
      if (arg === "--jpx") options.jpxPath = resolve(value);
      else if (arg === "--confirmed") options.confirmedPath = resolve(value);
      else options.dbPath = resolve(value);
    } else if (arg === "--help" || arg === "-h") {
      throw new Error(USAGE);
    } else {
      throw new Error(`Unknown argument: ${arg}\n${USAGE}`);
    }
  }
  if (!options.jpxPath && !options.confirmedPath) {
    throw new Error(`Provide at least one of --jpx or --confirmed.\n${USAGE}`);
  }
  return options;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const db = openDatabase(options.dbPath);
  const importedAt = new Date().toISOString();
  try {
    if (options.jpxPath) {
      const csv = decodeCsvBytes(await readFile(options.jpxPath));
      const entries = parseJpxListedCompanies(csv);
      const stored = replaceCompanyRegistry(db, "jpx_listed", entries, importedAt);
      console.log(`jpx_listed: ${stored}`);
    }
    if (options.confirmedPath) {
      const csv = decodeCsvBytes(await readFile(options.confirmedPath));
      const entries = parseConfirmedCompanies(csv);
      const stored = replaceCompanyRegistry(db, "user_confirmed", entries, importedAt);
      console.log(`user_confirmed: ${stored}`);
    }
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
