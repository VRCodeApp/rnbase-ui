#!/usr/bin/env node
const { execFileSync, spawnSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { join, resolve, relative } = require("node:path");

const [baseline, repaired, output] = process.argv.slice(2).map((arg) => resolve(arg));
if (!baseline || !repaired || !output) {
  throw new Error(
    "Usage: node __run-avatar-visibility-api.cjs baseline-app repaired-app output.json",
  );
}
const testRoot = __dirname;
const workspace = execFileSync("git", ["rev-parse", "--show-toplevel"], {
  cwd: testRoot,
  encoding: "utf8",
}).trim();
const temp = mkdtempSync(join(testRoot, ".generated-avatar-visibility-"));
const packedResolver = join(testRoot, "select-aligned-packed-resolver.cjs");
const resolver = join(temp, "resolver.cjs");
const fixturePath = relative(workspace, join(testRoot, "api-fixture.jsx"));
const phases = { cold: "422bcb86", loaded: "d8239f68" };
const cases = [];

try {
  writeFileSync(
    resolver,
    "const packed = require(" +
      JSON.stringify(packedResolver) +
      ");\n" +
      "module.exports = (name, options) => name === '#api-fixture'\n" +
      "  ? options.defaultResolver(process.env.AVATAR_MATRIX_FIXTURE, options)\n" +
      "  : packed(name, options);\n",
  );
  for (const [phase, revision] of Object.entries(phases)) {
    const fixture = join(temp, phase + ".jsx");
    const source = execFileSync("git", ["show", revision + ":" + fixturePath], { cwd: workspace });
    writeFileSync(fixture, source);
    for (const [name, app] of Object.entries({ baseline, repaired })) {
      const result = join(temp, name + "-" + phase + ".json");
      const env = {
        ...process.env,
        SELECT_PACKAGE_STAGE: app,
        SELECT_PEER_ROOT: join(workspace, "npm/@rnbase-ui"),
        SELECT_PACKAGE_RESOLUTION: join(temp, "resolutions.ndjson"),
        AVATAR_MATRIX_FIXTURE: fixture,
      };
      delete env.RNBASE_API_FABRIC;
      const run = spawnSync(
        process.execPath,
        [
          join(testRoot, "__run.cjs"),
          "--testPathPattern=/api--avatar--image--AvatarImage\\.native\\.test\\.jsx$",
          "--testNamePattern=forwards the custom .*style.* attribute defined on the component",
          "--resolver",
          resolver,
          "--json",
          "--outputFile",
          result,
        ],
        { cwd: workspace, env, encoding: "utf8" },
      );
      if (run.error) throw run.error;
      const report = JSON.parse(readFileSync(result, "utf8"));
      const [assertion] = report.testResults.flatMap((suite) =>
        suite.assertionResults.filter(({ status }) => status === "passed" || status === "failed"),
      );
      const expected = phase === "loaded" ? "passed" : "failed";
      const failure = assertion?.failureMessages[0] ?? "";
      if (
        report.numPassedTests + report.numFailedTests !== 1 ||
        assertion?.status !== expected ||
        (expected === "failed" && !/-\s+opacity: 0\.375;[\s\S]*\+\s+opacity: 0;/.test(failure))
      ) {
        throw new Error([name, phase, run.stdout, run.stderr].join("\n"));
      }
      cases.push({
        package: name,
        sourceCommit: readFileSync(join(app, "source-commit.txt"), "utf8").trim(),
        fixtureCommit: revision,
        fixturePhase: phase,
        assertion: assertion.title,
        result: assertion.status,
        expectedOpacity: 0.375,
        observedOpacity: phase === "loaded" ? 0.375 : 0,
      });
    }
  }
  writeFileSync(output, JSON.stringify(cases, null, 2) + "\n");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
