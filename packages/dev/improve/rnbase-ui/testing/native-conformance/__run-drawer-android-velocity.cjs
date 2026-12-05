#!/usr/bin/env node
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { findAll, isTest, lineOf, readSource, repo, testName, upstreamReact } = require("#upstream");
const { utilityDisposition } = require("#swipe-dismiss-coverage");
const expected = require("#drawer-velocity-cases");

const file = "src/utils/useSwipeDismiss.test.tsx";
const lines = [1479, 1579, 1714, 1849, 1949, 2037, 2254];
const args = process.argv.slice(2);
assert.equal(
  args.length,
  5,
  "Usage: node __run-drawer-android-velocity.cjs <react.tgz> <utils.tgz> <android.jar> <dependency-jars> <instrumented-sdk-dir>",
);
const [react, utils, androidJar, dependencyJars, robolectricSdk] = args.map((path) =>
  resolve(path),
);
const exchange = mkdtempSync(join(tmpdir(), "rnbase-drawer-velocity-"));
const resolution = join(exchange, "modules.ndjson");
const output = join(exchange, "jest.json");
const stdio = ["ignore", 2, 2];

function child(command, args, options) {
  return new Promise((resolve, reject) => {
    const process = spawn(command, args, { ...options, stdio });
    process.once("error", reject);
    process.once("close", (code) => resolve(code ?? 1));
  });
}

async function main() {
  const upstreamCommit = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  assert.equal(upstreamCommit, "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601");
  const source = readSource(join(upstreamReact, file));
  const titles = findAll(source, isTest)
    .filter((node) => lines.includes(lineOf(node, source)))
    .map((node) => {
      const declaration = testName(node);
      const line = lineOf(node, source);
      const { nativeTitleVariants } = utilityDisposition(file, declaration);
      assert.deepEqual(
        expected
          .filter((row) => row.line === line)
          .map(({ title }) => `useSwipeDismiss › ${title}`),
        nativeTitleVariants,
      );
      return line;
    });
  assert.deepEqual(titles, lines);

  const archiveSha256 = {};
  for (const [name, archive] of Object.entries({ react, utils })) {
    archiveSha256[name] = createHash("sha256").update(readFileSync(archive)).digest("hex");
    const destination = join(exchange, "node_modules", "@rnbase-ui", name);
    mkdirSync(destination, { recursive: true });
    execFileSync("tar", ["-xzf", archive, "-C", destination, "--strip-components=1"], { stdio });
  }
  const config = {
    ...require("#jest-config"),
    testMatch: [join(__dirname, "drawer-android-velocity.jest.tsx")],
    resolver: join(__dirname, "select-aligned-packed-resolver.cjs"),
    testTimeout: 360_000,
  };
  const [android, jest] = await Promise.all([
    child(
      process.env.GRADLE || "gradle",
      [
        "--offline",
        "test",
        "--project-cache-dir",
        join(exchange, "gradle"),
        `-PbuildDirectory=${join(exchange, "build")}`,
        `-PandroidJar=${androidJar}`,
        `-PdependencyJars=${dependencyJars}`,
        `-ProbolectricSdk=${robolectricSdk}`,
        `-PreactTouchExchange=${exchange}`,
      ],
      { cwd: join(__dirname, "android-drawer-text-selection") },
    ),
    child(
      process.execPath,
      [
        require.resolve("jest/bin/jest"),
        "--config",
        JSON.stringify(config),
        "--runInBand",
        "--json",
        "--outputFile",
        output,
      ],
      {
        cwd: __dirname,
        env: {
          ...process.env,
          RNBASE_DRAWER_VELOCITY_EXCHANGE: exchange,
          SELECT_PACKAGE_STAGE: exchange,
          SELECT_PACKAGE_RESOLUTION: resolution,
          SELECT_PEER_ROOT: resolve(__dirname, "../../../../../../npm/@rnbase-ui"),
        },
      },
    ),
  ]);
  assert.equal(android, 0, "Android MotionEvent exchange failed");
  const modules = readFileSync(resolution, "utf8").trim().split("\n").map(JSON.parse);
  assert.ok(modules.some(({ request }) => request === "@rnbase-ui/react/drawer"));
  assert.ok(modules.some(({ request }) => request.startsWith("@rnbase-ui/utils/")));
  const { testResults } = JSON.parse(readFileSync(output, "utf8"));
  const observations = JSON.parse(readFileSync(join(exchange, "observations.json"), "utf8"));
  const cases = testResults.flatMap((suite) =>
    suite.assertionResults.map(({ title, status }) => ({
      title,
      ...observations.find((row) => row.title === title),
      status,
    })),
  );
  assert.deepEqual(
    cases.filter(({ line }) => line).map(({ title, line }) => [line, title]),
    expected.map(({ title, line }) => [line, title]),
  );
  const motions = readdirSync(exchange).filter((name) => /^response-\d+\.json$/.test(name)).length;
  process.stdout.write(
    JSON.stringify(
      { upstreamCommit, archiveSha256, reactNative: "0.88.1", androidApi: 35, motions, cases },
      null,
      2,
    ) + "\n",
  );
  process.exitCode = jest;
}

main()
  .catch((error) => {
    process.stderr.write(error.stack + "\n");
    process.exitCode = 1;
  })
  .finally(() => {
    if (process.env.RNBASE_DRAWER_KEEP_EXCHANGE) console.error(exchange);
    else rmSync(exchange, { recursive: true, force: true });
  });
