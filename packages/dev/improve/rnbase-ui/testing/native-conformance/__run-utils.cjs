#!/usr/bin/env node
const { spawnSync } = require("node:child_process");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { audit, plan } = require("#utils-runtime");
const baseConfig = require("#jest-config");
const { stageLegacyServers } = require("#utils-runtime-legacy-server");

const requested = process.env.RNBASE_UTILS_RUNTIME_REPORT_FILE;

const args = process.argv.slice(process.argv[2] === "--" ? 3 : 2);
if (args.length === 1 && args[0] === "--inventory") {
  process.stdout.write(JSON.stringify(plan(), null, 2) + "\n");
} else {
  const directory = mkdtempSync(join(__dirname, ".generated-utils-"));
  const reportPath = join(directory, "jest.json");
  try {
    const report = plan(directory);
    const config = { ...baseConfig, testMatch: [join(directory, "*.native.test.tsx")] };
    const result = spawnSync(
      process.execPath,
      [
        require.resolve("jest/bin/jest"),
        "--config",
        JSON.stringify(config),
        "--runInBand",
        ...(requested || args.length === 0 ? ["--json", "--outputFile", reportPath] : []),
        ...args,
      ],
      {
        cwd: __dirname,
        env: { ...process.env, TZ: "UTC", ...stageLegacyServers(directory) },
        stdio: "inherit",
      },
    );
    if (result.error) throw result.error;
    if (requested || args.length === 0) {
      const results = JSON.parse(readFileSync(reportPath, "utf8"));
      try {
        if (args.length === 0) audit(report, results);
      } finally {
        if (requested)
          writeFileSync(requested, JSON.stringify({ ...report, results }, null, 2) + "\n");
      }
    }
    process.exitCode = result.status ?? 1;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
