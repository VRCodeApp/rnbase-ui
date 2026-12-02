#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { upstreamPublicTypes, upstreamTypeSpecs } from "#inventory";
import {
  files,
  generated,
  harness,
  isTestSource,
  readManifest,
  upstream,
  upstreamReact,
  upstreamSource,
  webTypes,
} from "#paths";

if (!existsSync(join(webTypes, "index.d.ts"))) {
  throw new Error("No generated web declarations. Run vp run build:rn first.");
}
if (!upstreamPublicTypes.length || !upstreamTypeSpecs.length) {
  throw new Error("No upstream type fixtures were found. Initialize the upstream submodule.");
}

const require = createRequire(import.meta.url);
const typescriptPackage = dirname(require.resolve("typescript/package.json"));
const typescript = readManifest(typescriptPackage);
if (!typescript.version.startsWith("7.") || !typescript.bin?.tsc) {
  throw new Error("The TypeScript 7 compiler is required. Run vp install at the workspace root.");
}
const compiler = join(typescriptPackage, typescript.bin.tsc);
const stage = mkdtempSync(join(tmpdir(), "rnbase-ui-types-"));
const packageRoot = join(stage, "package");
const typesRoot = join(packageRoot, "dist/types");
const source = join(typesRoot, "src");
const publicFixtures = join(stage, "public-types");
const nodeModules = join(stage, "node_modules");

function link(target, path) {
  mkdirSync(dirname(path), { recursive: true });
  symlinkSync(target, path);
}

function compile(label, config, fixtureCount) {
  const path = join(stage, `tsconfig.${label}.json`);
  writeFileSync(path, JSON.stringify(config));
  const result = spawnSync(process.execPath, [compiler, "-p", path, "--pretty", "false"], {
    cwd: stage,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  const diagnostics = result.stdout
    .trim()
    .split("\n")
    .filter((line) => /error TS\d+/.test(line));
  if (result.status !== 0) {
    process.exitCode = 1;
    if (result.stdout) console.error(result.stdout.trimEnd());
    if (result.stderr) console.error(result.stderr.trimEnd());
    if (result.signal) console.error(`Compiler stopped on signal ${result.signal}`);
  }
  console.log(
    `Web declarations (${label}): ${fixtureCount} upstream fixtures, ${diagnostics.length} diagnostics.`,
  );
}

try {
  // Treat web declarations as the implementation adjacent to the unchanged specs.
  // The real exports map resolves to the same files via the web directory symlink.
  cpSync(webTypes, source, { recursive: true });
  link(source, join(typesRoot, "web"));
  for (const file of files(upstreamSource, "**/*.{ts,tsx}").filter(isTestSource)) {
    if (/\.test\.[jt]sx?$/.test(file)) continue;
    cpSync(file, join(source, relative(upstreamSource, file)));
  }
  cpSync(join(upstreamReact, "test"), join(typesRoot, "test"), { recursive: true });
  cpSync(join(upstream, "test/public-types"), publicFixtures, { recursive: true });

  const manifest = readManifest(generated);
  writeFileSync(
    join(packageRoot, "package.json"),
    JSON.stringify({
      ...manifest,
      imports: { ...manifest.imports, "#test-utils": "./dist/types/test/index.ts" },
    }),
  );
  link(join(generated, "node_modules"), join(packageRoot, "node_modules"));
  link(packageRoot, join(nodeModules, "@base-ui/react"));
  link(packageRoot, join(nodeModules, "@rnbase-ui/react"));
  for (const dependency of Object.keys(readManifest(harness).devDependencies)) {
    if (dependency === "@base-ui/react" || dependency === "@rnbase-ui/react") continue;
    link(join(harness, "node_modules", dependency), join(nodeModules, dependency));
  }
  const utilities = join(generated, "../utils/dist/types/web");
  const paths = {
    "@base-ui/utils/platform": [join(utilities, "platform/index.d.ts")],
    "@base-ui/utils/store": [join(utilities, "store/index.d.ts")],
    "@base-ui/utils/*": [join(utilities, "*.d.ts")],
  };

  console.log(`TypeScript ${typescript.version}`);
  compile(
    "public",
    {
      extends: join(upstream, "test/public-types/tsconfig.json"),
      compilerOptions: {
        rootDir: publicFixtures,
        outDir: join(stage, "unused"),
        customConditions: ["browser"],
        paths,
      },
      include: upstreamPublicTypes.map((file) =>
        join(publicFixtures, relative(join(upstream, "test/public-types"), file)),
      ),
      exclude: [],
    },
    upstreamPublicTypes.length,
  );
  compile(
    "colocated",
    {
      extends: join(upstreamReact, "tsconfig.test.json"),
      compilerOptions: {
        rootDir: typesRoot,
        composite: false,
        emitDeclarationOnly: false,
        noEmit: true,
        customConditions: ["browser"],
        paths,
      },
      include: [
        ...upstreamTypeSpecs.map((file) => join(typesRoot, relative(upstreamReact, file))),
        join(source, "global.d.ts"),
        join(typesRoot, "test/addVitestMatchers.ts"),
      ],
      exclude: [],
    },
    upstreamTypeSpecs.length,
  );
} finally {
  rmSync(stage, { recursive: true, force: true });
}
