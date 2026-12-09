#!/usr/bin/env node
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { prepareFirefoxFixtures } from "#firefox-fixtures";
import { freezeWebRuntime } from "#frozen-runtime";
import {
  asWorkspacePath,
  harnessRuntime,
  runtimeFiles,
  selectFiles,
  upstreamRuntime,
} from "#inventory";
import { files, generated, harness, requireWebFile, upstream, workspace } from "#paths";

const [target, lane, ...filters] = process.argv.slice(2);
if (target !== "generated" && target !== "reference") {
  throw new Error("Expected the generated package or an explicit upstream reference run.");
}
if (lane !== "jsdom" && lane !== "browser" && lane !== "chromium") {
  throw new Error("Expected the jsdom, Camoufox, or Chromium test lane.");
}
if (filters.some((filter) => filter.startsWith("-"))) {
  throw new Error("Runtime scripts accept only filename filters.");
}
const reference = target === "reference";
const retry = process.env.CI ? 1 : 0;
if (upstreamRuntime.length === 0) {
  throw new Error("No upstream React tests were found. Initialize the upstream submodule.");
}

const revision = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: upstream,
  encoding: "utf8",
}).trim();
const gitlink = execFileSync("git", ["ls-files", "--stage", "--", relative(workspace, upstream)], {
  cwd: workspace,
  encoding: "utf8",
}).match(/^160000 ([a-f0-9]+) 0\t/);
if (gitlink?.[1] !== revision) {
  throw new Error(`Upstream HEAD ${revision} does not match the repository gitlink.`);
}
const upstreamChanges = execFileSync("git", ["status", "--porcelain"], {
  cwd: upstream,
  encoding: "utf8",
}).trim();
if (upstreamChanges) {
  throw new Error("The upstream checkout must contain the unchanged pinned fixtures.");
}
const runDirectory = realpathSync(mkdtempSync(join(tmpdir(), `rnbase-ui-${target}-${lane}-`)));
const reportFile = join(runDirectory, "results.json");
const outcomeFile = join(runDirectory, "vitest-outcome.json");
const artifact = reference ? undefined : join(runDirectory, "package");
const expectedFiles = selectFiles(reference ? upstreamRuntime : runtimeFiles, filters);

function webDigest(dir) {
  const hash = createHash("sha256");
  for (const file of files(dir, "**/*")) {
    if (!statSync(file).isFile()) continue;
    const contents = readFileSync(file);
    hash.update(JSON.stringify([relative(dir, file).replaceAll("\\", "/"), contents.length]));
    hash.update(contents);
  }
  return hash.digest("hex");
}

function snapshotWebArtifact(artifact) {
  const sourcePackage = process.env.RNBASE_UI_WEB_PACKAGE ?? generated;
  const webDist = join(sourcePackage, "dist/web");
  requireWebFile(join(webDist, "index.js"), "the package root", webDist);
  const manifest = readFileSync(join(sourcePackage, "package.json"));
  const originalDigest = webDigest(webDist);
  const snapshot = join(artifact, "dist/web");
  cpSync(webDist, snapshot, { recursive: true });
  writeFileSync(join(artifact, "package.json"), manifest);
  const digest = webDigest(snapshot);
  if (
    originalDigest !== digest ||
    !manifest.equals(readFileSync(join(sourcePackage, "package.json")))
  ) {
    throw new Error(
      "The web artifact changed during snapshot creation. Rerun after the build finishes.",
    );
  }
  const host = readFileSync(
    requireWebFile(join(snapshot, "rn-host.js"), "the generated web host", snapshot),
    "utf8",
  );
  const rnw = readFileSync(
    requireWebFile(
      join(snapshot, "@react-native-web/createElement.js"),
      "the generated RNW module",
      snapshot,
    ),
    "utf8",
  );
  if (
    !host.includes("./@react-native-web/createElement.js") ||
    !/^\/\*! react-native-web@\d+\.\d+\.\d+ createElement\./.test(rnw)
  ) {
    throw new Error("The generated web host is missing the React Native Web createElement bundle.");
  }
  console.log(`Generated web artifact SHA-256: ${digest}`);
  return digest;
}

console.log(
  reference
    ? `Upstream reference ${lane}: ${upstreamRuntime.length} original upstream test files.`
    : `RN-to-web ${lane}: ${upstreamRuntime.length} upstream test files and ${harnessRuntime.length} harness tests.`,
);
const infrastructureFailures = [];
let digest;
let runtime;
let server;
let chromiumDriver;
let chromiumDriverDigest;
let firefoxFixtures;
function fileDigest(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}
function infrastructureFailure(error) {
  const message = String(error);
  infrastructureFailures.push(message);
  console.error(`Web test infrastructure failure: ${message}`);
  process.exitCode = 1;
}

try {
  if (artifact) digest = snapshotWebArtifact(artifact);
  runtime = freezeWebRuntime({
    workspace,
    harness,
    runDirectory,
    artifact,
    existingRuntime: process.env.RNBASE_UI_WEB_RUNTIME,
  });
  console.log(`Frozen web test dependencies for lockfile SHA-256: ${runtime.lockDigest}`);
  console.log(`Frozen web test runtime: ${runtime.directory}`);
  const baseConfig = join(
    runtime.directory,
    reference ? "reference.config.mjs" : "vitest.config.mjs",
  );
  const load = (file) => import(pathToFileURL(join(runtime.directory, file)).href);
  if (lane === "chromium") {
    const require = createRequire(join(runtime.directory, "package.json"));
    chromiumDriver = require.resolve("#chromium");
    chromiumDriverDigest = fileDigest(chromiumDriver);
    console.log(`Frozen Chromium driver SHA-256: ${chromiumDriverDigest}`);
    if (!reference && !filters.length) {
      execFileSync(
        process.execPath,
        ["--test", join(runtime.directory, "chromium.node-test.mjs")],
        {
          stdio: "inherit",
        },
      );
    }
    const { launchChromium } = await import(pathToFileURL(chromiumDriver).href);
    server = await launchChromium({ runDirectory });
  } else if (lane === "browser") {
    firefoxFixtures = prepareFirefoxFixtures(upstream, revision, runDirectory, baseConfig);
    console.log(`Firefox fixtures: ${firefoxFixtures.receipt.mode}`);
    const { launchCamoufox } = await load("camoufox.mjs");
    server = await launchCamoufox();
  }
  const command = [
    runtime.vitest,
    "run",
    "--config",
    firefoxFixtures?.config ?? baseConfig,
    `--retry=${retry}`,
    "--reporter=default",
    "--reporter=json",
    `--reporter=${fileURLToPath(new URL("./outcome-reporter.mjs", import.meta.url))}`,
    `--outputFile.json=${reportFile}`,
  ];
  if (lane === "browser") {
    // The dedicated Gecko fixture covers the deferred pointer-up cleanup and commit.
    const firefoxTestNames =
      /^(?!<NumberField\.ScrubArea \/> > (?:tracks visual viewport scale and removes scrub listeners after pointer lock exits|calls onValueChange while scrubbing and onValueCommitted on pointerup)$)/;
    command.push(`--testNamePattern=${firefoxTestNames.source}`);
  }
  const exitCode = await new Promise((done, reject) => {
    const child = spawn(process.execPath, command, {
      cwd: runtime.directory,
      env: {
        ...process.env,
        TZ: "UTC",
        VITEST_ENV: lane === "browser" ? "firefox" : lane,
        RNBASE_UI_WEB_LANE: lane,
        RNBASE_UI_WEB_RUN_DIRECTORY: runDirectory,
        RNBASE_UI_WEB_SOURCE_WORKSPACE: workspace,
        RNBASE_UI_WEB_ARTIFACT: artifact ?? "",
        RNBASE_UI_WEB_FILTERS: JSON.stringify(filters),
        RNBASE_UI_CAMOUFOX_ENDPOINT: lane === "browser" ? server.wsEndpoint() : "",
        RNBASE_UI_CHROMIUM_ENDPOINT: lane === "chromium" ? server.wsEndpoint() : "",
      },
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (signal) infrastructureFailure(`Vitest exited on ${signal}.`);
      done(code ?? 1);
    });
  });
  process.exitCode = exitCode;
  firefoxFixtures?.verify(expectedFiles);
  if (chromiumDriver && fileDigest(chromiumDriver) !== chromiumDriverDigest) {
    infrastructureFailure("The frozen Chromium driver changed during execution.");
  }
} catch (error) {
  infrastructureFailure(error);
} finally {
  await server?.close().catch(infrastructureFailure);
}

if (!existsSync(reportFile)) {
  if (!infrastructureFailures.length) infrastructureFailure("Vitest did not write a case report.");
  writeFileSync(
    reportFile,
    JSON.stringify({ success: false, numPassedTests: 0, numFailedTests: 0, testResults: [] }),
  );
}

{
  const report = JSON.parse(readFileSync(reportFile, "utf8"));
  const vitestOutcome = existsSync(outcomeFile)
    ? JSON.parse(readFileSync(outcomeFile, "utf8"))
    : undefined;
  if (vitestOutcome && reference && lane === "browser") {
    // Upstream calls setPointerCapture with the synthetic pointer ids its tests
    // fire. Firefox rejects an id no active pointer uses, so the unmodified
    // baseline raises this from upstream source. The generated code guards it.
    const baseline = "Unhandled Vitest error: Element.setPointerCapture: Invalid pointer id";
    vitestOutcome.baselineErrors = vitestOutcome.errors.filter((error) => error === baseline);
    vitestOutcome.errors = vitestOutcome.errors.filter((error) => error !== baseline);
  }
  if (vitestOutcome) {
    infrastructureFailures.push(...vitestOutcome.errors);
    if (vitestOutcome.errors.length) process.exitCode ||= 1;
    if (vitestOutcome.reason === "interrupted")
      infrastructureFailure("Vitest interrupted the run.");
  } else if (!infrastructureFailures.length) {
    infrastructureFailure("Vitest did not record its run outcome.");
  }
  const firstAttemptFailures = vitestOutcome?.firstAttemptFailures ?? [];
  const recovered = firstAttemptFailures.filter(({ flaky }) => flaky).length;
  const reported = new Set(report.testResults.map((test) => resolve(workspace, test.name)));
  const missing = expectedFiles.filter((file) => !reported.has(file));
  const empty = report.testResults.filter((test) => test.assertionResults.length === 0);
  const assertions = report.testResults.flatMap((test) => test.assertionResults);
  const executed = assertions.filter(
    ({ status }) => status === "passed" || status === "failed",
  ).length;
  const todo = assertions.filter(({ status }) => status === "todo").length;
  console.log(
    [
      `${reference ? "Upstream reference" : "Generated web"} lane: ${lane}${filters.length ? " (filtered)" : ""}`,
      `Files reported: ${reported.size}/${expectedFiles.length}`,
      `Files without collected cases: ${empty.length}`,
      `Cases registered: ${assertions.length}`,
      `Cases executed: ${executed} (${report.numPassedTests} passed, ${report.numFailedTests} failed)`,
      `Cases skipped: ${assertions.length - executed - todo}`,
      `Cases marked todo: ${todo}`,
      `First-attempt failures: ${firstAttemptFailures.length} (${recovered} recovered on retry)`,
      `Case report: ${reportFile}`,
    ].join("\n"),
  );
  if (!infrastructureFailures.length && (missing.length || empty.length)) {
    for (const file of missing) console.error(`Missing test file: ${asWorkspacePath(file)}`);
    for (const file of empty) console.error(`No collected cases: ${asWorkspacePath(file.name)}`);
    process.exitCode = 1;
  }
  const rnbaseUi = {
    target,
    lane,
    revision,
    retry,
    webDigest: digest,
    browserCapabilities: lane === "chromium" ? server?.capabilities : undefined,
    chromiumDriverDigest,
    firefoxFixtures: firefoxFixtures?.receipt,
    dependencyLockDigest: runtime?.lockDigest,
    dependencyRuntime: runtime?.directory,
    infrastructureFailures,
    vitestOutcome,
    collectionFailures: {
      missing: missing.map(asWorkspacePath),
      empty: empty.map(({ name }) => asWorkspacePath(name)),
    },
    complete: !filters.length && !missing.length && !empty.length && !infrastructureFailures.length,
    exitCode: process.exitCode,
  };
  writeFileSync(reportFile, JSON.stringify({ ...report, rnbaseUi }));
}
