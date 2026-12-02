import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { freezeWebRuntime } from "#frozen-runtime";

await test("the private runtime survives relinking and removing the live dependency graph", async () => {
  const scratch = realpathSync(mkdtempSync(join(tmpdir(), "rnbase-ui-frozen-runtime-")));
  const workspace = join(scratch, "workspace");
  const harness = join(workspace, "harness");
  const runDirectory = join(scratch, "run");
  const artifact = join(runDirectory, "package");
  mkdirSync(artifact, { recursive: true });

  function fixture(directory, name, source, dependencies = {}) {
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      join(directory, "package.json"),
      JSON.stringify({
        name,
        version: "1.0.0",
        type: "module",
        exports: { ".": "./index.js", "./package.json": "./package.json" },
        dependencies,
      }),
    );
    writeFileSync(join(directory, "index.js"), source);
  }

  try {
    fixture(harness, "runtime-harness", "", {
      vitest: "workspace:*",
      "@mui/internal-test-utils": "workspace:*",
      "@rnbase-ui/react": "workspace:*",
      "@base-ui/react": "workspace:@rnbase-ui/react@*",
    });
    writeFileSync(
      join(workspace, "pnpm-workspace.yaml"),
      "packages: [harness, runner, helper, product]\n",
    );
    const runner = join(workspace, "runner");
    fixture(runner, "vitest", 'export const marker = "pinned";');
    writeFileSync(
      join(runner, "vitest.mjs"),
      'import { marker as runner } from "vitest";\nimport { marker as helper } from "@mui/internal-test-utils";\nconsole.log(runner, helper);',
    );
    fixture(
      join(workspace, "helper"),
      "@mui/internal-test-utils",
      'export { marker } from "vitest";',
      {
        vitest: "workspace:*",
      },
    );
    fixture(join(workspace, "product"), "@rnbase-ui/react", "", { vitest: "workspace:*" });
    fixture(artifact, "@rnbase-ui/react", 'export { marker } from "vitest";');
    execFileSync("pnpm", ["install", "--lockfile-only", "--offline", "--ignore-scripts"], {
      cwd: workspace,
    });
    mkdirSync(join(harness, "node_modules"), { recursive: true });
    const live = join(harness, "node_modules/vitest");
    symlinkSync(runner, live, "junction");
    const runtime = freezeWebRuntime({ workspace, harness, runDirectory, artifact });

    const replacement = join(workspace, "replacement");
    fixture(replacement, "vitest", 'export const marker = "relinked";');
    rmSync(live);
    symlinkSync(replacement, live, "junction");
    const requireLive = createRequire(join(harness, "package.json"));
    assert.equal(requireLive.resolve("vitest/package.json"), join(replacement, "package.json"));
    rmSync(workspace, { force: true, recursive: true });

    const nextArtifact = join(runDirectory, "next-package");
    fixture(nextArtifact, "@rnbase-ui/react", 'export { marker } from "vitest";');
    const reused = freezeWebRuntime({
      workspace,
      harness,
      runDirectory,
      artifact: nextArtifact,
      existingRuntime: runtime.directory,
    });
    assert.deepEqual(reused, runtime);
    assert.equal(
      execFileSync(process.execPath, [reused.vitest], { encoding: "utf8" }).trim(),
      "pinned pinned",
    );
    for (const snapshot of [artifact, nextArtifact]) {
      const { marker } = await import(pathToFileURL(join(snapshot, "index.js")).href);
      assert.equal(marker, "pinned");
    }
  } finally {
    rmSync(scratch, { force: true, recursive: true });
  }
});
