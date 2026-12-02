import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { nativePatch } from "@-/dev.improve.rnbase-ui.native";
import {
  patchFiles,
  type preparePatches,
} from "@-/dev.improve.rnbase-ui.configs.patching.com.github.mui.base-ui";

const require = createRequire(import.meta.url);
const codemod = require.resolve("codemod/codemod");
const transform = fileURLToPath(import.meta.resolve("#codemod"));
type Plan = Awaited<ReturnType<typeof preparePatches>>;

// Pass the registry once by filename. Large native catalogs otherwise exceed the OS
// argument-size limit on long checkout paths.
function withRegistry(plan: object, apply: (registry: string) => void) {
  const directory = mkdtempSync(join(tmpdir(), "rnbase-ui-patch-plan-"));
  try {
    const registry = join(directory, "registry.mjs");
    writeFileSync(registry, "export default " + JSON.stringify(plan));
    apply(registry);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function run(target: string, script: string, language: string, registry: string, mode: string) {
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
      "--param",
      `registry=${registry}`,
      "--param",
      `mode=${mode}`,
      "--allow-dirty",
      "--no-interactive",
      "--disable-analytics",
      script,
    ],
    { stdio: "inherit" },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(
      `JSSG ${language} pass (${basename(script)}) failed with ${result.signal ?? result.status}`,
    );
  }
}

function applyNative(
  target: string,
  files: Record<string, string>,
  registry: string,
  mode: "general" | "native" | "utilityDeclarations" | "nativeRuntime",
) {
  const originals = Object.keys(files).map(
    (file) => [file, readFileSync(join(target, file))] as const,
  );
  run(
    target,
    fileURLToPath(nativePatch),
    mode === "nativeRuntime" ? "javascript" : mode === "utilityDeclarations" ? "typescript" : "tsx",
    registry,
    mode,
  );
  for (const [file, original] of originals) {
    if (original.equals(readFileSync(join(target, file)))) {
      throw new Error(`The ${mode} JSSG pass did not change ${file}`);
    }
  }
}

export function patchSources(
  dist: string,
  reactExports: Record<string, string> = {},
  patches?: Plan,
) {
  const target = realpathSync(dist);
  const shared =
    patches?.shared ??
    Object.fromEntries([...patchFiles()].filter(([file]) => existsSync(join(target, file))));
  withRegistry({ ...patches, shared, reactExports }, (registry) => {
    if (patches) {
      applyNative(target, patches.general, registry, "general");
      applyNative(target, patches.native, registry, "native");
    }
    run(target, transform, "typescript", registry, "shared");
    run(target, transform, "tsx", registry, "shared");
  });
}

export function patchUtilityDeclarations(
  dist: string,
  {
    utilityDeclarations,
    createdDeclarations,
  }: Pick<Plan, "utilityDeclarations" | "createdDeclarations">,
) {
  // The build directory is gitignored. JSSG respects ignores while descending into
  // subdirectories, so traverse an isolated copy just as we do for upstream sources.
  withRegistry({ utilityDeclarations }, (registry) => {
    const target = join(realpathSync(dirname(registry)), "declarations");
    cpSync(dist, target, { recursive: true });
    for (const file of createdDeclarations) {
      writeFileSync(join(target, file), "// Pending generated declaration\n", { flag: "wx" });
    }
    applyNative(target, utilityDeclarations, registry, "utilityDeclarations");
    run(
      target,
      fileURLToPath(import.meta.resolve("#utility-types")),
      "typescript",
      registry,
      "types",
    );
    cpSync(target, dist, { recursive: true });
  });
}

export function patchNativeRuntime(dist: string, nativeRuntime: Plan["nativeRuntime"]) {
  withRegistry({ nativeRuntime }, (registry) => {
    const target = join(realpathSync(dirname(registry)), "native");
    for (const file of Object.keys(nativeRuntime)) {
      mkdirSync(dirname(join(target, file)), { recursive: true });
      cpSync(join(dist, file), join(target, file));
    }
    applyNative(target, nativeRuntime, registry, "nativeRuntime");
    for (const file of Object.keys(nativeRuntime)) {
      cpSync(join(target, file), join(dist, file));
    }
  });
}
