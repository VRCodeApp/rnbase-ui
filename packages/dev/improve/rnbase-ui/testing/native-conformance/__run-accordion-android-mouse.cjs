#!/usr/bin/env node
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const { findAll, isTest, lineOf, readSource, repo, testName, upstreamReact } = require("#upstream");

const sourceFile = "src/accordion/root/AccordionRoot.test.tsx";
const lines = [472, 595, 625, 650, 676, 706, 744, 769];
const args = process.argv.slice(2);
assert.equal(
  args.length,
  5,
  "Usage: node __run-accordion-android-mouse.cjs <react.tgz> <utils.tgz> <android.jar> <dependency-jars> <instrumented-sdk-dir>",
);
const [react, utils, androidJar, dependencyJars, robolectricSdk] = args.map((path) =>
  resolve(path),
);
const exchange = mkdtempSync(join(tmpdir(), "rnbase-accordion-mouse-"));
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
  const source = readSource(join(upstreamReact, sourceFile));
  const originals = findAll(source, isTest)
    .map((node) => ({ line: lineOf(node, source), title: testName(node) }))
    .filter(({ line }) => lines.includes(line));
  assert.deepEqual(
    originals.map(({ line }) => line),
    lines,
  );

  const archiveSha256 = {};
  for (const [name, archive] of Object.entries({ react, utils })) {
    archiveSha256[name] = createHash("sha256").update(readFileSync(archive)).digest("hex");
    const destination = join(exchange, "node_modules", "@rnbase-ui", name);
    mkdirSync(destination, { recursive: true });
    execFileSync("tar", ["-xzf", archive, "-C", destination, "--strip-components=1"], { stdio });
  }
  const config = {
    ...require("#jest-config"),
    testMatch: [join(__dirname, "accordion-android-mouse.jest.tsx")],
    resolver: join(__dirname, "select-aligned-packed-resolver.cjs"),
    testTimeout: 360_000,
  };
  const [android, jest] = await Promise.all([
    child(
      process.env.GRADLE || "gradle",
      [
        "--offline",
        "--max-workers=2",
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
          RNBASE_ACCORDION_MOUSE_EXCHANGE: exchange,
          SELECT_PACKAGE_STAGE: exchange,
          SELECT_PACKAGE_RESOLUTION: resolution,
          SELECT_PEER_ROOT: resolve(__dirname, "../../../../../../npm/@rnbase-ui"),
        },
      },
    ),
  ]);
  assert.equal(android, 0, "Android MotionEvent exchange failed");
  const modules = readFileSync(resolution, "utf8").trim().split("\n").map(JSON.parse);
  assert.ok(modules.some(({ request }) => request === "@rnbase-ui/react/accordion"));
  assert.ok(modules.some(({ request }) => request.startsWith("@rnbase-ui/utils/")));
  const { testResults } = JSON.parse(readFileSync(output, "utf8"));
  const cases = testResults.flatMap((suite) =>
    suite.assertionResults.map(({ title, status }) => ({ title, status })),
  );
  for (const { line, title } of originals) {
    const name = title.slice(title.lastIndexOf(" › ") + 3);
    const matched = cases.filter((entry) =>
      line === 472 ? entry.title.startsWith(`${name} (`) : entry.title === `${line} ${name}`,
    );
    assert.equal(matched.length, line === 472 ? 4 : 1, title);
  }
  const motions = readdirSync(exchange).filter((name) => /^response-\d+\.json$/.test(name)).length;
  if (jest === 0) assert.equal(motions, 38, "Expected 19 mounted down/up pairs");
  console.log(
    JSON.stringify(
      {
        upstreamCommit,
        sourceFile,
        archiveSha256,
        reactNative: "0.88.1",
        androidApi: 35,
        motions,
        originals,
        cases,
      },
      null,
      2,
    ),
  );
  process.exitCode = jest;
}

main()
  .catch((error) => {
    console.error(error.stack);
    process.exitCode = 1;
  })
  .finally(() => {
    if (process.env.RNBASE_ACCORDION_KEEP_EXCHANGE) console.error(exchange);
    else rmSync(exchange, { recursive: true, force: true });
  });
