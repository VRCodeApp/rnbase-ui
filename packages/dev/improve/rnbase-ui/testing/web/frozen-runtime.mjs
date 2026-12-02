import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { isInside, readManifest } from "#paths";

export function freezeWebRuntime({ workspace, harness, runDirectory, artifact, existingRuntime }) {
  const directory = existingRuntime ? realpathSync(existingRuntime) : join(runDirectory, "harness");
  const provenance = join(directory, ".rnbase-web-lock");
  if (!existingRuntime) {
    const lockfile = join(workspace, "pnpm-lock.yaml");
    const lock = readFileSync(lockfile);
    execFileSync(
      "pnpm",
      [
        "--filter",
        readManifest(harness).name,
        "deploy",
        "--legacy",
        "--prefer-offline",
        "--frozen-lockfile",
        "--ignore-scripts",
        directory,
      ],
      { cwd: workspace, encoding: "utf8" },
    );
    if (!lock.equals(readFileSync(lockfile))) {
      throw new Error("The workspace lockfile changed while freezing the web test runtime.");
    }
    writeFileSync(provenance, createHash("sha256").update(lock).digest("hex"));
  }
  const lockDigest = readFileSync(provenance, "utf8");
  if (!/^[a-f0-9]{64}$/.test(lockDigest)) {
    throw new Error(`The frozen web runtime has invalid lockfile provenance: ${directory}`);
  }

  // A deploy must be portable even if the workspace later removes its old peer graph.
  const modules = join(directory, "node_modules");
  for (const entry of readdirSync(modules, { recursive: true, withFileTypes: true })) {
    if (entry.isSymbolicLink()) {
      const path = join(entry.parentPath, entry.name);
      if (!isInside(realpathSync(path), directory)) {
        throw new Error(`The frozen web runtime links outside its install: ${path}`);
      }
    }
  }

  const require = createRequire(join(directory, "package.json"));
  const vitest = require.resolve("vitest/package.json");
  const testUtils = require.resolve("@mui/internal-test-utils");
  if (createRequire(testUtils).resolve("vitest/package.json") !== vitest) {
    throw new Error("The frozen Vitest CLI and upstream test helpers use separate installations.");
  }

  if (artifact) {
    const installedPackage = require.resolve("@rnbase-ui/react/package.json");
    if (require.resolve("@base-ui/react/package.json") !== installedPackage) {
      throw new Error("The frozen Base UI alias does not resolve to the generated package.");
    }
    // Use the packed package's isolated dependencies while Vite transforms the exact web snapshot.
    const dependencies = join(dirname(installedPackage), "../..");
    symlinkSync(dependencies, join(artifact, "node_modules"), "junction");
  }

  return {
    directory,
    vitest: join(dirname(vitest), "vitest.mjs"),
    lockDigest,
  };
}
