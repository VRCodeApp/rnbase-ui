#!/usr/bin/env node
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { attachNativeResults, inventory } = require("#inventory");

const args = process.argv.slice(2);
const popupDelay = args[0] === "--popup-delay";
const tooltipOpacity = args[0] === "--tooltip-opacity";
const popup = popupDelay || tooltipOpacity;
if (popup) args.shift();
const suite = popup ? "shared-popup-hover-delay" : "navigation-menu-hover-hit";
const opacityTitle = "inline opacity: 0 is removed before user CSS transitions run";
assert.equal(
  args.length,
  5,
  "Usage: node __run-navigation-hover-hit.cjs [--popup-delay|--tooltip-opacity] <react.tgz> <utils.tgz> <android.jar> <dependency-jars> <instrumented-sdk-dir>",
);
const [reactArchive, utilsArchive, androidJar, dependencyJars, robolectricSdk] = args.map((path) =>
  resolve(path),
);
const run = mkdtempSync(join(tmpdir(), "rnbase-" + suite + "-"));
const resolution = join(run, "modules.ndjson");
const reportFile = join(run, "jest.json");
const stdio = ["ignore", 2, 2];

function runChild(command, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio, ...options });
    child.once("error", reject);
    child.once("exit", (code) => resolve(code ?? 1));
  });
}

async function runExchange() {
  const archiveSha256 = {};
  for (const [name, archive] of [
    ["react", reactArchive],
    ["utils", utilsArchive],
  ]) {
    const destination = join(run, "node_modules", "@rnbase-ui", name);
    mkdirSync(destination, { recursive: true });
    execFileSync("tar", ["-xzf", archive, "--strip-components=1", "-C", destination], { stdio });
    archiveSha256[name] = createHash("sha256").update(readFileSync(archive)).digest("hex");
  }
  const [jvm, jest] = await Promise.all([
    runChild(
      process.env.GRADLE || "gradle",
      [
        "--offline",
        "test",
        "--project-cache-dir",
        join(run, "cache"),
        `-PbuildDirectory=${join(run, "build")}`,
        `-PandroidJar=${androidJar}`,
        `-PdependencyJars=${dependencyJars}`,
        `-ProbolectricSdk=${robolectricSdk}`,
        `-PmountedHoverExchange=${run}`,
      ],
      { cwd: join(__dirname, "android-drawer-text-selection") },
    ),
    runChild(
      process.execPath,
      [
        join(__dirname, "__run.cjs"),
        "--testPathPattern=" + suite,
        ...(tooltipOpacity ? ["--testNamePattern=" + opacityTitle] : []),
        ...(popupDelay ? ["--testNamePattern=^(?!.*" + opacityTitle + ")"] : []),
        "--resolver",
        join(__dirname, "select-aligned-packed-resolver.cjs"),
        "--json",
        "--outputFile",
        reportFile,
      ],
      {
        cwd: __dirname,
        env: {
          ...process.env,
          [popup ? "RNBASE_POPUP_HOVER_EXCHANGE" : "RNBASE_NAVIGATION_HOVER_EXCHANGE"]: run,
          SELECT_PACKAGE_STAGE: run,
          SELECT_PACKAGE_RESOLUTION: resolution,
          SELECT_PEER_ROOT: resolve(__dirname, "../../../../../../npm/@rnbase-ui"),
        },
      },
    ),
  ]);
  assert.equal(jvm, 0, "Android hit-testing exchange failed");
  const requests = readFileSync(resolution, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line).request);
  const parts = popupDelay
    ? ["preview-card", "tooltip"]
    : tooltipOpacity
      ? ["tooltip"]
      : ["navigation-menu"];
  for (const entry of [...parts, "host"]) {
    const specifier = "@rnbase-ui/react/" + entry;
    assert.ok(requests.includes(specifier), `Missing packed entry ${specifier}`);
  }
  assert.ok(requests.some((request) => request.startsWith("@rnbase-ui/utils/")));

  const recording = JSON.parse(readFileSync(join(run, "recording.json"), "utf8"));
  const results = JSON.parse(readFileSync(reportFile, "utf8"));
  const report = attachNativeResults(inventory(), results);
  const nativeFile = suite + ".native.test.tsx";
  const cases = report.cases
    .filter((row) => row.nativeFile === nativeFile && row.status !== "native-contract")
    .filter((row) => !popup || row.title.includes(opacityTitle) === tooltipOpacity);
  const assertions =
    results.testResults.find((result) => result.name.endsWith("/" + nativeFile))
      ?.assertionResults ?? [];
  if (popupDelay) {
    for (const family of parts) {
      const rows = cases.filter((row) => row.family === family);
      assert.deepEqual(rows.map((row) => row.helperLine).sort(), [294, 314, 346, 376, 396]);
    }
    assert.equal(cases.length, 10);
    for (const row of cases) {
      const retained = row.helperLine === 314 || row.helperLine === 346;
      assert.equal(row.status, retained ? "dedicated-shared-partial" : "dedicated-shared");
      assert.equal(row.nativeResults?.length, 1);
      assert.equal(
        assertions.filter(
          (test) => [...test.ancestorTitles, test.title].join(" › ") === row.nativeTitle,
        ).length,
        1,
        `Expected one exact result for ${row.nativeTitle}`,
      );
    }
    assert.equal(assertions.filter((test) => test.status !== "pending").length, 14);
    assert.deepEqual(report.jest.unmatchedTests, []);
  } else if (tooltipOpacity) {
    assert.equal(cases.length, 1);
    assert.equal(cases[0].line, 694);
    assert.equal(cases[0].status, "dedicated-partial");
    assert.equal(cases[0].nativeResults?.length, 3);
    assert.deepEqual(report.jest.unmatchedTests, []);
  } else {
    assert.deepEqual(
      cases.map(({ line }) => line),
      [104, 120],
    );
    assert.ok(
      cases.every((row) => row.status === "dedicated-partial" && row.nativeResults?.length),
    );
  }
  const output = popupDelay
    ? process.env.RNBASE_POPUP_HOVER_RECORDING
    : tooltipOpacity
      ? process.env.RNBASE_TOOLTIP_OPACITY_RECORDING
      : process.env.RNBASE_NAVIGATION_HOVER_RECORDING;
  if (output && jest === 0) copyFileSync(join(run, "recording.json"), output);
  process.stdout.write(
    JSON.stringify(
      {
        reactNative: "0.88.1",
        androidApi: 35,
        upstreamCommit: report.upstreamCommit,
        archiveSha256,
        origin: recording.origin,
        mountedSamples: Object.values(popup ? recording.cases : recording.frames).reduce(
          (sum, frames) => sum + frames.length,
          0,
        ),
        ...(tooltipOpacity && { opacity: recording.opacity }),
        jest: { passed: results.numPassedTests, failed: results.numFailedTests },
        cases,
      },
      null,
      2,
    ) + "\n",
  );
  process.exitCode = jest;
}

runExchange()
  .catch((error) => {
    process.stderr.write(error.stack + "\n");
    process.exitCode = 1;
  })
  .finally(() => rmSync(run, { recursive: true, force: true }));
