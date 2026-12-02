import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const codemod = require.resolve("codemod/codemod");
const transform = fileURLToPath(import.meta.resolve("#codemod"));

export function patchSources(
  dist: string,
  reactExports: Record<string, string> = {},
  nativePatch?: { script: URL; targets: readonly string[] },
) {
  const target = realpathSync(dist);
  if (nativePatch) {
    const originals = new Map(
      nativePatch.targets.map((file) => [file, readFileSync(join(target, file))]),
    );
    run(fileURLToPath(nativePatch.script), "tsx");
    for (const [file, original] of originals) {
      if (original.equals(readFileSync(join(target, file)))) {
        throw new Error(`The native JSSG pass did not change ${file}`);
      }
    }
  }
  run(transform, "typescript");
  run(transform, "tsx");

  function run(script: string, language: string) {
    const result = spawnSync(
      codemod,
      [
        "jssg",
        "run",
        "--language",
        language,
        "--target",
        target,
        "--param",
        `dist=${target}`,
        ...(script === transform
          ? ["--param", `reactExports=${encodeURIComponent(JSON.stringify(reactExports))}`]
          : []),
        "--allow-dirty",
        "--no-interactive",
        "--disable-analytics",
        script,
      ],
      { stdio: "inherit" },
    );
    if (result.error) {
      throw result.error;
    }
    if (result.status !== 0) {
      throw new Error(
        `JSSG ${language} pass (${basename(script)}) failed with ${result.signal ?? result.status}`,
      );
    }
  }
}
