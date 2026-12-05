#!/usr/bin/env node
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const { createHash } = require("node:crypto");
const { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");
const {
  arrayLiteralOf,
  callName,
  findAll,
  isTest,
  lineOf,
  readSource,
  repo,
  testName,
  upstreamReact,
} = require("#upstream");
const sources = [
  ["src/slider/control/SliderControl.test.tsx", [258, 285, 353, 387, 425, 452, 493, 558, 619]],
  ["src/slider/root/SliderRoot.test.tsx", [146, 866, 990, 1061, 1765, 1780, 2119, 2181]],
];

const args = process.argv.slice(2);
assert.equal(
  args.length,
  5,
  "Usage: node __run-slider-android-contacts.cjs <react.tgz> <utils.tgz> <android.jar> <dependency-jars> <instrumented-sdk-dir>",
);
const [react, utils, androidJar, dependencyJars, robolectricSdk] = args.map((path) =>
  resolve(path),
);
const run = mkdtempSync(join(tmpdir(), "rnbase-slider-contacts-"));
const output = join(run, "jest.json");
const resolution = join(run, "modules.ndjson");
const stdio = ["ignore", 2, 2];

function child(command, args, options) {
  return new Promise((resolve, reject) => {
    const process = spawn(command, args, { ...options, stdio });
    process.once("error", reject);
    process.once("close", (code) => resolve(code ?? 1));
  });
}

function pinnedCases() {
  const cases = new Map();
  for (const [file, lines] of sources) {
    const source = readSource(join(upstreamReact, file));
    for (const node of findAll(source, isTest)) {
      const line = lineOf(node, source);
      if (!lines.includes(line)) continue;
      const title = testName(node);
      const table = callName(node.expression)?.endsWith(".each")
        ? arrayLiteralOf(node.expression.arguments[0], source)
        : null;
      for (const name of table
        ? table.elements.map((row) => title.replace("%s", row.text))
        : [title]) {
        cases.set(name, {
          file,
          line,
          coverage: [1765, 1780, 2119, 2181].includes(line)
            ? "window-focus"
            : line === 452
              ? "terminal-phase"
              : "portable",
        });
      }
    }
  }
  assert.equal(cases.size, 25, "The pinned Slider gesture titles or parameter rows changed");
  return cases;
}

async function main() {
  const archiveSha256 = {};
  for (const [name, archive] of Object.entries({ react, utils })) {
    archiveSha256[name] = createHash("sha256").update(readFileSync(archive)).digest("hex");
    const destination = join(run, "node_modules", "@rnbase-ui", name);
    mkdirSync(destination, { recursive: true });
    execFileSync("tar", ["-xzf", archive, "-C", destination, "--strip-components=1"], { stdio });
  }
  const upstreamCommit = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();
  assert.equal(upstreamCommit, "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601");
  const originalCases = pinnedCases();
  const manager = readFileSync(
    join(
      run,
      "node_modules/@rnbase-ui/react/android/src/main/java/com/rnbaseui/keyboard/RnbaseHardwareKeyScopeManager.java",
    ),
    "utf8",
  );
  const bridge = manager.includes('@ReactProp(name = "sliderContactFocus")') ? "current" : "legacy";
  const config = {
    ...require("#jest-config"),
    testMatch: [join(__dirname, "slider-android-contacts.jest.tsx")],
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
        join(run, "gradle"),
        `-PbuildDirectory=${join(run, "build")}`,
        `-PandroidJar=${androidJar}`,
        `-PdependencyJars=${dependencyJars}`,
        `-ProbolectricSdk=${robolectricSdk}`,
        `-PreactTouchExchange=${run}`,
        `-PreactTouchViewFocus=${process.env.RNBASE_SLIDER_VIEW_FOCUS === "1"}`,
        `-PreactTouchSliderBridge=${bridge}`,
        `-PrnbaseTarball=${react}`,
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
          RNBASE_SLIDER_CONTACT_EXCHANGE: run,
          RNBASE_SLIDER_CONTACT_BRIDGE: bridge,
          SELECT_PACKAGE_STAGE: run,
          SELECT_PACKAGE_RESOLUTION: resolution,
          SELECT_PEER_ROOT: resolve(__dirname, "../../../../../../npm/@rnbase-ui"),
        },
      },
    ),
  ]);
  assert.equal(android, 0, "Android contact exchange failed");
  const requests = readFileSync(resolution, "utf8").trim().split("\n").map(JSON.parse);
  assert.ok(requests.some(({ request }) => request === "@rnbase-ui/react/slider"));
  assert.ok(requests.some(({ request }) => request.startsWith("@rnbase-ui/utils/")));
  const result = JSON.parse(readFileSync(output, "utf8"));
  const frames = readdirSync(run).filter((name) => /^response-\d+\.json$/.test(name));
  const cases = result.testResults.flatMap((suite) =>
    suite.assertionResults.map(({ ancestorTitles, title, status }) => {
      const name = [...ancestorTitles, title].join(" › ");
      const original = originalCases.get(name);
      originalCases.delete(name);
      return { title: name, ...original, status };
    }),
  );
  assert.equal(
    originalCases.size,
    0,
    `Missing pinned cases: ${[...originalCases.keys()].join(", ")}`,
  );
  process.stdout.write(
    JSON.stringify(
      {
        upstreamCommit,
        archiveSha256,
        reactNative: "0.88.1",
        androidApi: 35,
        motions: frames.length,
        cases,
      },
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
    if (process.env.RNBASE_SLIDER_KEEP_EXCHANGE) console.error(run);
    else rmSync(run, { recursive: true, force: true });
  });
