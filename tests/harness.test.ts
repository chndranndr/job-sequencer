import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { findArchitectureViolations, findBrokenMarkdownLinks, findDebugArtifacts, findProcessSpawnViolations } from "../scripts/harness.js";

test("harness checks detect broken docs and crossed application boundaries", async () => {
  const root = await mkdtemp(join(tmpdir(), "job-sequencer-harness-"));
  try {
    await mkdir(join(root, "src", "server"), { recursive: true });
    await mkdir(join(root, "src", "tracker"), { recursive: true });
    const guide = join(root, "AGENTS.md");
    await writeFile(guide, "[missing](docs/missing.md)\n");
    await writeFile(join(root, "src", "server", "bad.ts"), 'import "../tracker/view.js";\n');

    assert.deepEqual(await findBrokenMarkdownLinks(root, [guide]), ["AGENTS.md -> docs/missing.md"]);
    assert.deepEqual(await findArchitectureViolations(root), ["src/server/bad.ts: server -> tracker"]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("harness check flags debug artifacts left in application source", async () => {
  const root = await mkdtemp(join(tmpdir(), "job-sequencer-harness-"));
  try {
    await mkdir(join(root, "src", "server"), { recursive: true });
    await mkdir(join(root, "src", "tracker"), { recursive: true });
    await writeFile(join(root, "src", "server", "start.ts"), 'console.log("listening");\n');
    await writeFile(join(root, "src", "server", "leftover.ts"), 'export const x = 1;\nconsole.log("x", x);\n');
    await writeFile(join(root, "src", "tracker", "view.tsx"), "export function f() {\n  debugger;\n}\n");
    await writeFile(join(root, "src", "tracker", "clean.ts"), 'export const label = "console.log is documented here";\n');

    assert.deepEqual(await findDebugArtifacts(root), [
      "src/server/leftover.ts:2: console.log",
      "src/tracker/view.tsx:2: debugger",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("harness check confines process spawning to vetted modules without a shell", async () => {
  const root = await mkdtemp(join(tmpdir(), "job-sequencer-harness-"));
  try {
    await mkdir(join(root, "src", "server"), { recursive: true });
    await writeFile(join(root, "src", "server", "documents.ts"), 'import { spawn } from "node:child_process";\nspawn("lualatex", [], { shell: true });\n');
    await writeFile(join(root, "src", "server", "source-plugins.ts"), 'import { exec, spawn } from "node:child_process";\n');
    await writeFile(join(root, "src", "server", "app.ts"), 'import { spawn } from "child_process";\n');

    assert.deepEqual(await findProcessSpawnViolations(root), [
      "src/server/app.ts: child_process outside vetted modules",
      "src/server/documents.ts:2: shell: true",
      "src/server/source-plugins.ts: imports exec",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
