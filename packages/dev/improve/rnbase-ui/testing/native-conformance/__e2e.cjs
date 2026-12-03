#!/usr/bin/env node
const assert = require("node:assert/strict");
const { execFileSync, spawnSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const ts = require("typescript-js");
const { findAll, isTest, lineOf, repo, testName } = require("#upstream");
const scenarios = require("#e2e-scenarios");

const args = process.argv.slice(process.argv[2] === "--" ? 3 : 2);
assert.ok(
  args.length === 0 || (args.length === 2 && args[0] === "--report"),
  "Usage: vp run test:rn:native-e2e -- --report /absolute/path/to/report.json",
);
const reportPath = args[1];

const upstreamPath = "test/e2e/index.test.ts";
const upstreamCommit = execFileSync("git", ["rev-parse", "HEAD:repos/com/github/mui/base-ui"], {
  cwd: __dirname,
  encoding: "utf8",
}).trim();
const upstreamText = execFileSync("git", ["show", `${upstreamCommit}:${upstreamPath}`], {
  cwd: repo,
  encoding: "utf8",
});
const source = ts.createSourceFile(upstreamPath, upstreamText, ts.ScriptTarget.Latest, true);

const declarations = findAll(source, isTest);
const sourceTitles = declarations.map(testName);
assert.deepEqual(
  scenarios.map(({ title }) => title),
  sourceTitles,
);
assert.equal(
  new Set(sourceTitles).size,
  declarations.length,
  "Expected unique upstream e2e titles",
);

const directory = mkdtempSync(join(tmpdir(), "rnbase-e2e-"));
try {
  const resultsFile = join(directory, "jest.json");
  const result = spawnSync(
    process.execPath,
    [
      require.resolve("jest/bin/jest"),
      "--config",
      require.resolve("#jest-config"),
      "--runInBand",
      "--testMatch",
      "<rootDir>/e2e-*.test.tsx",
      "--json",
      "--outputFile",
      resultsFile,
    ],
    { cwd: __dirname, env: { ...process.env, TZ: "UTC" }, stdio: "inherit" },
  );
  if (result.error) throw result.error;
  const jest = JSON.parse(readFileSync(resultsFile, "utf8"));
  const assertions = jest.testResults.flatMap(({ assertionResults }) => assertionResults);
  const results = new Map(
    assertions.map(({ ancestorTitles, title, status }) => [
      [...ancestorTitles, title].join(" › "),
      status,
    ]),
  );
  assert.equal(assertions.length, results.size, "Duplicate native e2e replay titles");
  assert.equal(results.size, sourceTitles.length, "Native e2e replay count changed");
  for (const title of sourceTitles)
    assert.ok(results.has(title), `Missing native e2e replay: ${title}`);

  const originals = scenarios.map(({ title, renderer, ...scenario }, index) => ({
    title,
    sourceLine: lineOf(declarations[index], source),
    renderer,
    rendererStatus: results.get(title),
    rendererPasses: Number(results.get(title) === "passed"),
    exactDeviceRuns: 0,
    partialDeviceRuns: 0,
    baselineDeviceRuns: 0,
    ...scenario,
  }));
  const report = {
    upstreamCommit,
    upstreamPath,
    counts: {
      originalDeclarations: originals.length,
      rendererPassed: originals.filter(({ rendererPasses }) => rendererPasses).length,
      rendererEquivalent: originals.filter(
        ({ renderer, rendererPasses }) => renderer === "equivalent" && rendererPasses,
      ).length,
      rendererPartial: originals.filter(
        ({ renderer, rendererPasses }) => renderer === "partial" && rendererPasses,
      ).length,
      exactDeviceRuns: originals.reduce((total, { exactDeviceRuns }) => total + exactDeviceRuns, 0),
      partialDeviceRuns: originals.reduce(
        (total, { partialDeviceRuns }) => total + partialDeviceRuns,
        0,
      ),
      baselineDeviceRuns: originals.reduce(
        (total, { baselineDeviceRuns }) => total + baselineDeviceRuns,
        0,
      ),
    },
    originals,
  };
  if (reportPath) {
    writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  }
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = result.status ?? 1;
  if (report.counts.rendererPassed !== declarations.length) process.exitCode = 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
