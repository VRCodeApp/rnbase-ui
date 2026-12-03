#!/usr/bin/env node
const { execFileSync } = require("node:child_process");
const { mkdirSync, mkdtempSync, rmSync, symlinkSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

const args = process.argv.slice(2).map((path) => resolve(path));
if (args.length !== 5) {
  throw new Error(
    "Usage: node __run-drawer-selection.cjs <react.tgz> <utils.tgz> <android.jar> <dependency-jars> <instrumented-sdk-dir>",
  );
}
const [react, utils, androidJar, dependencyJars, robolectricSdk] = args;
const run = mkdtempSync(join(tmpdir(), "rnbase-drawer-selection-"));

try {
  for (const [name, archive] of Object.entries({ react, utils })) {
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
    testMatch: [join(__dirname, "drawer-android-selection.jest.tsx")],
    testTimeout: 120_000,
  };
  execFileSync(
    process.execPath,
    [require.resolve("jest/bin/jest"), "--runInBand", "--config", JSON.stringify(config)],
    {
      cwd: __dirname,
      stdio: "inherit",
      env: {
        ...process.env,
        DRAWER_SELECTION_RUN: run,
        DRAWER_SELECTION_GRADLE_ARGS: JSON.stringify({
          androidJar,
          dependencyJars,
          robolectricSdk,
        }),
      },
    },
  );
} finally {
  rmSync(run, { recursive: true, force: true });
}
