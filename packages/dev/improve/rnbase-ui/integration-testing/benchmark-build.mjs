import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { isInside, readManifest, upstream } from "@-/dev.improve.rnbase-ui.web-testing";
import { pinnedRevision, upstreamRequire, webDigest } from "#stage";

const upstreamHarness = join(upstream, "test/benchmark");
const fixtureRequire = createRequire(join(upstreamHarness, "package.json"));
const runnerPackage = "@mui/internal-benchmark";
const runnerRoot = dirname(fixtureRequire.resolve(`${runnerPackage}/package.json`));
const ts = upstreamRequire("typescript");

export const benchmarkFilters = ["smoke"];

export function benchmarkTool(module) {
  return pathToFileURL(join(runnerRoot, module)).href;
}

export function benchmarkReportTools() {
  return import(pathToFileURL(fixtureRequire.resolve(`${runnerPackage}/runReport`)).href);
}

const benchmarkDirectory = (run) => join(run.directory, "benchmark");
const receiptPath = (run) => join(benchmarkDirectory(run), "build.json");
const sha256 = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");

function pnpm(cwd, args, env = process.env) {
  execFileSync("pnpm", args, { cwd, env, stdio: "inherit" });
}

function pinnedBaselineDependencies(packages) {
  const versions = new Map();
  function visit(directory) {
    const load = createRequire(join(realpathSync(directory), "package.json"));
    for (const name of Object.keys(readManifest(directory).dependencies ?? {})) {
      if (Object.hasOwn(packages, name)) continue;
      const manifest = load.resolve
        .paths(name)
        .map((path) => join(path, name))
        .find((path) => isInside(path, upstream) && existsSync(join(path, "package.json")));
      if (!manifest)
        throw new Error(`Missing pinned upstream dependency ${name} from ${directory}.`);
      const { version } = readManifest(manifest);
      if (versions.get(name) === version) continue;
      if (versions.has(name)) throw new Error(`Multiple upstream runtime versions of ${name}.`);
      versions.set(name, version);
      visit(manifest);
    }
  }
  for (const name of Object.keys(packages)) visit(join(upstream, "packages", basename(name)));
  visit(join(upstreamHarness, "node_modules/react-dom"));
  return Object.fromEntries(versions);
}

function stageBaseline(directory) {
  mkdirSync(directory);
  const env = { ...process.env, NX_DAEMON: "false" };
  delete env.BASE_UI_PUBLISH_DOCS;
  const packages = {
    "@base-ui/utils": join(directory, "upstream-utils.tgz"),
    "@base-ui/react": join(directory, "upstream-react.tgz"),
  };
  for (const [name, archive] of Object.entries(packages)) {
    pnpm(upstream, ["--filter", name, "build"], env);
    pnpm(join(upstream, "packages", basename(name)), [
      "pack",
      "--ignore-scripts",
      "--out",
      archive,
      "--silent",
    ]);
  }
  const { react, "react-dom": reactDOM } = readManifest(upstreamHarness).dependencies;
  const dependencies = {
    react,
    "react-dom": reactDOM,
    ...Object.fromEntries(
      Object.entries(packages).map(([name, file]) => [name, `file:./${basename(file)}`]),
    ),
  };
  const pinned = pinnedBaselineDependencies(packages);
  const overrides = { ...pinned, "@base-ui/utils": dependencies["@base-ui/utils"] };
  writeFileSync(join(directory, "package.json"), JSON.stringify({ private: true, dependencies }));
  writeFileSync(
    join(directory, "pnpm-workspace.yaml"),
    `overrides:\n${Object.entries(overrides)
      .map(([name, spec]) => `  "${name}": "${spec}"`)
      .join("\n")}\n`,
  );
  pnpm(directory, ["install", "--no-frozen-lockfile", "--ignore-scripts", "--prefer-offline"]);
  const archives = Object.fromEntries(
    Object.entries(packages).map(([name, file]) => [name, { file, sha256: sha256(file) }]),
  );
  return { archives, pinned };
}

function registeredCases(file) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const names = [];
  for (const statement of source.statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isCallExpression(statement.expression))
      continue;
    const call = statement.expression;
    const method = call.expression.getText(source);
    if (method !== "smokeBenchmark" && method !== "reactBenchmark") continue;
    const [name] = call.arguments;
    if (!name || !ts.isStringLiteral(name))
      throw new Error(`Expected a literal benchmark name in ${file}.`);
    names.push(method === "smokeBenchmark" ? `Smoke · ${name.text}` : name.text);
  }
  if (names.length === 0 || new Set(names).size !== names.length) {
    throw new Error(`Expected unique benchmark names in ${file}.`);
  }
  return names;
}

function packageResolution(consumer, packageName, packageDirectories, moduleCounts) {
  return {
    name: "rnbase-ui-benchmark-package",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (source !== "@base-ui/react" && !source.startsWith("@base-ui/react/")) return;
      const subpath = source.slice("@base-ui/react".length);
      const resolved = await this.resolve(
        `${packageName}${subpath}`,
        join(consumer, "package.json"),
        {
          ...options,
          skipSelf: true,
        },
      );
      if (!resolved || !isInside(resolved.id, packageDirectories[0])) {
        this.error(`Benchmark fixture could not load ${source} from ${packageDirectories[0]}.`);
      }
      return resolved;
    },
    generateBundle() {
      const modules = [...this.getModuleIds()].filter((id) => !id.startsWith("\0"));
      const leaked = modules.find((id) => isInside(id, join(upstream, "packages")));
      if (leaked) this.error(`Benchmark bundled a file from the upstream workspace: ${leaked}.`);
      for (const directory of packageDirectories) {
        const count = modules.filter((id) => isInside(id, directory)).length;
        if (!count) this.error(`Benchmark bundle did not include any modules from ${directory}.`);
        moduleCounts[directory] = count;
      }
    },
  };
}

export async function buildBenchmark(run) {
  if (
    run.revision !== pinnedRevision() ||
    run.webDigest !== webDigest(join(run.artifact, "dist/web"))
  ) {
    throw new Error(
      "Benchmark build requires the recorded upstream pin and compiled web artifact.",
    );
  }
  const directory = benchmarkDirectory(run);
  mkdirSync(directory, { recursive: true });
  const staging = mkdtempSync(join(directory, "staging-"));
  const baseline = join(staging, "baseline-consumer");
  const harness = join(staging, "test/benchmark");
  const buildsDir = join(staging, "builds");
  mkdirSync(harness, { recursive: true });
  const { archives: baselineArchives, pinned: baselineDependencies } = stageBaseline(baseline);
  cpSync(join(upstreamHarness, "src"), join(harness, "src"), {
    recursive: true,
    filter: (file) => basename(file) !== "__bench__",
  });
  copyFileSync(join(upstream, "tsconfig.base.json"), join(staging, "tsconfig.base.json"));
  copyFileSync(join(upstreamHarness, "tsconfig.json"), join(harness, "tsconfig.json"));
  // Keep the harness's type-only project references resolvable.
  symlinkSync(join(upstream, "packages"), join(staging, "packages"), "junction");
  writeFileSync(join(harness, "package.json"), JSON.stringify({ private: true }));
  symlinkSync(join(upstreamHarness, "node_modules"), join(harness, "node_modules"), "junction");
  const { discoverBenchFiles } = await import(benchmarkTool("runner/benchFiles.mjs"));
  const { benchmarkPlugin } = await import(
    pathToFileURL(fixtureRequire.resolve(`${runnerPackage}/vitePlugin`)).href
  );
  const { build } = await import(pathToFileURL(fixtureRequire.resolve("vite")).href);
  const fixtures = await discoverBenchFiles({ harnessDir: harness, filters: benchmarkFilters });
  if (fixtures.length !== 1)
    throw new Error(`Expected one upstream smoke fixture, found ${fixtures.length}.`);
  const cases = registeredCases(join(harness, "src", fixtures[0].file));
  const variants = [
    ["current", run.directory, "@rnbase-ui/react", [join(run.artifact, "dist/web")]],
    [
      "baseline",
      baseline,
      "@base-ui/react",
      ["@base-ui/react", "@base-ui/utils"].map((name) =>
        realpathSync(join(baseline, "node_modules", name)),
      ),
    ],
  ];
  const builds = {};
  for (const [variant, consumer, name, packageDirectories] of variants) {
    const outDir = join(buildsDir, variant);
    const moduleCounts = {};
    await build({
      configFile: false,
      root: harness,
      mode: "production",
      logLevel: "warn",
      plugins: [
        packageResolution(consumer, name, packageDirectories, moduleCounts),
        benchmarkPlugin({ harnessDir: harness, reactProfiling: true }),
      ],
      build: { outDir },
      benchmark: { files: fixtures.map((fixture) => fixture.file) },
    });
    builds[variant] = { outDir, moduleCounts, sha256: webDigest(outDir) };
  }
  const { version, gitSha } = readManifest(runnerRoot);
  const dependencies = Object.fromEntries(
    ["@playwright/test", "vite", "react", "react-dom"].map((name) => [
      name,
      fixtureRequire(`${name}/package.json`).version,
    ]),
  );
  const receipt = {
    run,
    baselineArchives,
    baselineDependencies,
    buildsDir,
    builds,
    fixtures,
    cases,
    tools: { runner: { version, gitSha }, ...dependencies },
  };
  writeFileSync(receiptPath(run), JSON.stringify(receipt, null, 2));
  console.log(`Built ${cases.length} upstream smoke benchmarks against both packed packages.`);
  return receipt;
}

export async function prepareBenchmark(run) {
  let receipt;
  try {
    receipt = JSON.parse(readFileSync(receiptPath(run), "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return buildBenchmark(run);
  }
  if (
    run.revision !== pinnedRevision() ||
    receipt.run.revision !== run.revision ||
    receipt.run.archiveDigest !== run.archiveDigest ||
    receipt.run.webDigest !== run.webDigest ||
    webDigest(join(run.artifact, "dist/web")) !== run.webDigest ||
    Object.values(receipt.baselineArchives).some(
      ({ file, sha256: expected }) => sha256(file) !== expected,
    ) ||
    Object.values(receipt.builds).some(({ outDir, sha256 }) => webDigest(outDir) !== sha256)
  )
    throw new Error("Prepared smoke benchmark build does not match its recorded inputs.");
  return receipt;
}
