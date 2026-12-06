#!/usr/bin/env node
const { execFileSync } = require("node:child_process");
const { createHash, randomUUID } = require("node:crypto");
const {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
} = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { readDrawerCases } = require("#device-evidence");
const { repo: upstream } = require("#upstream");
const gates = readDrawerCases();

const args = process.argv.slice(process.argv[2] === "--" ? 3 : 2);
const combined = args[0] === "--combined";
if (args.length !== (combined ? 4 : 5)) {
  throw new Error(
    "Usage: node __run-drawer-selection.cjs {<react.tgz> <utils.tgz> | --combined} <android.jar> <dependency-jars> <instrumented-sdk-dir>",
  );
}
const [androidJar, dependencyJars, robolectricSdk] = args.slice(-3).map((path) => resolve(path));
const run = mkdtempSync(join(tmpdir(), "rnbase-drawer-selection-"));
const runId = randomUUID();
const jestFile = "drawer-text-selection.native.test.tsx";
const stdio = ["ignore", 2, 2];

function git(cwd, ...args) {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function assertClean(cwd, revision) {
  if (git(cwd, "rev-parse", "HEAD") !== revision || git(cwd, "status", "--porcelain")) {
    throw new Error(`Combined inventory requires unchanged, clean source at ${revision} in ${cwd}`);
  }
}

function pack(root, name, directory) {
  execFileSync(
    "pnpm",
    [
      "--dir",
      join(root, "npm", "@rnbase-ui", name),
      "pack",
      "--ignore-scripts",
      "--pack-destination",
      directory,
      "--json",
    ],
    { cwd: root, stdio },
  );
  const archives = readdirSync(directory).filter((file) => file.endsWith(".tgz"));
  if (archives.length !== 1) throw new Error(`Expected one freshly packed ${name} archive`);
  return join(directory, archives[0]);
}

function readRunFile(name) {
  return JSON.parse(readFileSync(join(run, name), "utf8"));
}

function combinedInventory(platform, rendererResults, fabricResults) {
  const { attachNativeResults, fabricApiCoverage, inventory } = require("#inventory");
  const report = attachNativeResults(inventory(), rendererResults);
  if (report.upstreamCommit !== platform.upstreamCommit) throw new Error("Upstream pin changed");
  for (const gate of platform.cases) {
    const matches = report.cases.filter(
      (row) => row.file === gate.file && row.line === gate.line && row.title === gate.title,
    );
    if (
      matches.length !== 1 ||
      matches[0].status !== "dedicated-partial" ||
      matches[0].nativeFile !== "drawer-text-selection.native.test.tsx" ||
      matches[0].nativeTitle !== gate.title ||
      matches[0].nativeResults?.length !== 1 ||
      matches[0].nativeResults[0].status !== "passed"
    ) {
      throw new Error(
        `Expected one passing renderer counterpart for ${gate.file}:${gate.line} › ${gate.title}`,
      );
    }
    matches[0].platformResult = { runId, platform: platform.platform, status: gate.status };
  }
  const counts = Object.fromEntries(
    ["platformBacked", "rendererOnly", "missingRN", "browserOnly", "partial"].map((name) => [
      name,
      { declarations: 0, knownRows: 0, unresolvedDeclarations: 0 },
    ]),
  );
  const missing = [];
  function count(name, row) {
    counts[name].declarations++;
    if (row.parameterRows === null) counts[name].unresolvedDeclarations++;
    else counts[name].knownRows += row.parameterRows;
  }
  for (const row of report.cases) {
    if (
      ["native-contract", "test-infrastructure", "upstream-inapplicable", "internal"].includes(
        row.status,
      ) ||
      row.coverageScope === "test-infrastructure"
    )
      continue;
    if (row.status === "browser-only") count("browserOnly", row);
    else if (row.platformResult) count("platformBacked", row);
    else if (row.nativeResults?.some(({ status }) => status === "passed"))
      count("rendererOnly", row);
    else {
      count("missingRN", row);
      missing.push({ file: row.file, line: row.line, title: row.title });
    }
    if (row.platformResult || row.status.endsWith("-partial")) count("partial", row);
  }
  report.rnExecution = {
    ...counts,
    ...fabricApiCoverage(report.cases, fabricResults),
    missing,
  };
  report.platform = platform;
  return report;
}

try {
  const root = git(__dirname, "rev-parse", "--show-toplevel");
  const fixtureRevision = git(root, "rev-parse", "HEAD");
  const upstreamCommit = git(upstream, "rev-parse", "HEAD");
  if (gates.length !== 2 || gates.some((gate) => gate.upstreamCommit !== upstreamCommit)) {
    throw new Error(
      `Drawer selection titles are pinned to a different upstream revision: ${upstreamCommit}`,
    );
  }
  if (combined) {
    assertClean(root, fixtureRevision);
    assertClean(upstream, upstreamCommit);
    execFileSync("vp", ["run", "build:rn"], { cwd: root, stdio });
  }
  const archives = {};
  let reactTarball;
  for (const [index, name] of ["react", "utils"].entries()) {
    const directory = join(run, name);
    mkdirSync(directory);
    const archive = combined ? pack(root, name, directory) : join(directory, `${name}.tgz`);
    if (name === "react") reactTarball = archive;
    if (!combined) copyFileSync(resolve(args[index]), archive);
    archives[name] = createHash("sha256").update(readFileSync(archive)).digest("hex");
    const destination = join(run, "node_modules", "@rnbase-ui", name);
    mkdirSync(destination, { recursive: true });
    execFileSync("tar", ["-xzf", archive, "-C", destination, "--strip-components=1"]);
    // Resolve transitive dependencies and peers through the workspace's locked install.
    const packageDir = resolve(__dirname, "node_modules", "@rnbase-ui", name);
    symlinkSync(resolve(packageDir, "node_modules"), join(destination, "node_modules"), "dir");
  }
  const config = {
    ...require("#jest-config"),
    resolver: join(__dirname, "drawer-selection-packed-resolver.cjs"),
    testMatch: [join(__dirname, jestFile)],
    testTimeout: 120_000,
  };
  execFileSync(
    process.execPath,
    [
      require.resolve("jest/bin/jest"),
      "--runInBand",
      "--config",
      JSON.stringify(config),
      "--json",
      "--outputFile",
      join(run, "platform-jest.json"),
    ],
    {
      cwd: __dirname,
      stdio,
      env: {
        ...process.env,
        DRAWER_SELECTION_RUN: run,
        DRAWER_SELECTION_RUN_ID: runId,
        DRAWER_SELECTION_GRADLE_ARGS: JSON.stringify({
          rnbaseTarball: reactTarball,
          androidJar,
          dependencyJars,
          robolectricSdk,
        }),
      },
    },
  );
  const results = readRunFile("platform-jest.json");
  const trials = readRunFile("trials.json");
  const surfaceControl = readRunFile("surface-control.json");
  if (!results.success || trials.runId !== runId || surfaceControl.runId !== runId) {
    throw new Error("Missing completed Android and Fabric exchange");
  }
  const tests = results.testResults.flatMap((suite) => suite.assertionResults);
  const cases = gates.map(({ file, line, title, remaining }) => {
    const matches = tests.filter(
      (test) => [...test.ancestorTitles, test.title].join(" › ") === title,
    );
    if (matches.length !== 1 || matches[0].status !== "passed") {
      throw new Error(
        `Expected one passing Android platform result for ${file}:${line} › ${title}`,
      );
    }
    return { file, line, title, status: "passed", remaining };
  });
  const platform = {
    platform: "android-jvm-api-35",
    reactNative: "0.88.1",
    fixtureRevision,
    ...(combined ? { sourceRevision: fixtureRevision } : {}),
    upstreamCommit,
    archiveSha256: archives,
    runId,
    completedExchange: true,
    cases,
    exchange: { ...trials, mouse: undefined },
    surfaceControl,
  };
  let report = platform;
  if (combined) {
    const rendererReport = join(run, "renderer-jest.json");
    const fabricReport = join(run, "fabric-api-jest.json");
    function runRenderer(args, environment) {
      execFileSync(
        process.execPath,
        [
          join(__dirname, "__run.cjs"),
          "--resolver",
          join(__dirname, "select-aligned-packed-resolver.cjs"),
          ...args,
        ],
        {
          cwd: __dirname,
          stdio,
          env: {
            ...process.env,
            SELECT_PACKAGE_STAGE: run,
            SELECT_PEER_ROOT: join(root, "npm", "@rnbase-ui"),
            ...environment,
          },
        },
      );
    }
    runRenderer([], {
      RNBASE_API_FABRIC: "",
      RNBASE_CONFORMANCE_REPORT_FILE: rendererReport,
      SELECT_PACKAGE_RESOLUTION: join(run, "renderer-modules.ndjson"),
    });
    runRenderer(
      [
        "--testPathPattern",
        "api--",
        "--testNamePattern",
        "className|should (pass the ref to the custom component|merge the rendering element ref with the custom component ref)$",
        "--json",
        "--outputFile",
        fabricReport,
      ],
      {
        RNBASE_API_FABRIC: "1",
        SELECT_PACKAGE_RESOLUTION: join(run, "fabric-api-modules.ndjson"),
      },
    );
    assertClean(root, fixtureRevision);
    assertClean(upstream, upstreamCommit);
    report = combinedInventory(
      platform,
      readRunFile("renderer-jest.json"),
      readRunFile("fabric-api-jest.json"),
    );
  }
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
} finally {
  try {
    const requestedReport = process.env.RNBASE_CONFORMANCE_REPORT_FILE;
    const rendererReport = join(run, "renderer-jest.json");
    if (combined && requestedReport && existsSync(rendererReport)) {
      copyFileSync(rendererReport, requestedReport);
    }
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
}
