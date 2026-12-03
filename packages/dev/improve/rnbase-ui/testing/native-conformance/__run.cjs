#!/usr/bin/env node
const { spawnSync } = require("node:child_process");
const { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { join } = require("node:path");
const { generate } = require("#generate");
const { checkResults } = require("#inventory");

const directory = mkdtempSync(join(__dirname, ".generated-"));
const args = process.argv.slice(process.argv[2] === "--" ? 3 : 2);
const report = join(directory, "jest.json");
const requestedReport = process.env.RNBASE_CONFORMANCE_REPORT_FILE;
// A custom resolver changes module loading while preserving the full test population.
const audit = args.length === 0 || (args.length === 2 && args[0] === "--resolver");
try {
  const patterns = args.flatMap((arg, index) =>
    arg === "--testPathPattern"
      ? [args[index + 1]]
      : arg.startsWith("--testPathPattern=")
        ? [arg.slice("--testPathPattern=".length)]
        : [],
  );
  const filter = patterns.length ? new RegExp(patterns.join("|"), "i") : undefined;
  generate(directory, filter ? (name) => filter.test(join(directory, name)) : undefined);
  const result = spawnSync(
    process.execPath,
    [
      require.resolve("jest/bin/jest"),
      "--config",
      require.resolve("#jest-config"),
      "--runInBand",
      ...(audit ? ["--json", "--outputFile", report] : []),
      ...args,
    ],
    {
      cwd: __dirname,
      env: { ...process.env, TZ: "UTC", RNBASE_CONFORMANCE_GENERATED: directory },
      stdio: "inherit",
    },
  );
  if (result.error) {
    throw result.error;
  }
  if (audit) {
    if (!existsSync(report)) throw new Error("Jest did not produce a native conformance report");
    if (requestedReport) copyFileSync(report, requestedReport);
    checkResults(JSON.parse(readFileSync(report, "utf8")));
  }
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
