#!/usr/bin/env node
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { createHash } = require("node:crypto");
const { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

const args = process.argv.slice(2);
assert.equal(
  args.length,
  5,
  "Usage: node __run-choice-modifiers.cjs <react.tgz> <utils.tgz> <android.jar> <dependency-jars> <instrumented-sdk-dir>",
);
const [reactArchive, utilsArchive, androidJar, dependencyJars, robolectricSdk] = args.map((path) =>
  resolve(path),
);
const run = mkdtempSync(join(tmpdir(), "rnbase-choice-modifiers-"));
const stdio = ["ignore", 2, 2];
const resolution = join(run, "modules.ndjson");
const hosts = join(run, "hosts.json");
const events = join(run, "events.json");

function jest(env) {
  execFileSync(
    process.execPath,
    [
      join(__dirname, "__run.cjs"),
      "--testPathPattern=choice-modifier-fabric",
      "--resolver",
      join(__dirname, "select-aligned-packed-resolver.cjs"),
    ],
    {
      cwd: __dirname,
      stdio,
      env: {
        ...process.env,
        SELECT_PACKAGE_STAGE: run,
        SELECT_PACKAGE_RESOLUTION: resolution,
        SELECT_PEER_ROOT: resolve(__dirname, "../../../../../../npm/@rnbase-ui"),
        RNBASE_CHOICE_MODIFIER_HOSTS: "",
        RNBASE_CHOICE_MODIFIER_EVENTS: "",
        ...env,
      },
    },
  );
}

function normalizeTrials(cases) {
  const result = {};
  for (const [name, { events, modifiers }] of Object.entries(cases).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const route = name.slice(name.indexOf("/") + 1);
    const start = events[0].payload.timestamp;
    const normalize = (contact) => ({
      ...contact,
      target: 8,
      ...(typeof contact.timestamp === "number" && { timestamp: 1000 + contact.timestamp - start }),
    });
    const trial = {
      events: events.map(({ type, payload }) => ({
        type,
        payload: {
          ...normalize(payload),
          ...(payload.changedTouches && { changedTouches: payload.changedTouches.map(normalize) }),
          ...(payload.touches && { touches: payload.touches.map(normalize) }),
        },
      })),
      ...(modifiers !== undefined && { modifiers }),
    };
    // The Android fixture has already verified each host's identity and modifier mask.
    result[route] ??= trial;
  }
  return result;
}

try {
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
  jest({ RNBASE_CHOICE_MODIFIER_HOSTS: hosts });
  execFileSync(
    process.env.GRADLE || "gradle",
    [
      "--offline",
      "--no-daemon",
      "test",
      "--project-cache-dir",
      join(run, "cache"),
      `-PbuildDirectory=${join(run, "build")}`,
      `-PandroidJar=${androidJar}`,
      `-PdependencyJars=${dependencyJars}`,
      `-ProbolectricSdk=${robolectricSdk}`,
      `-PrnbaseTarball=${reactArchive}`,
      `-PchoiceModifierHosts=${hosts}`,
      `-PchoiceModifierEvents=${events}`,
    ],
    { cwd: join(__dirname, "android-drawer-text-selection"), stdio },
  );
  writeFileSync(resolution, "");
  jest({ RNBASE_CHOICE_MODIFIER_EVENTS: events });
  const requests = readFileSync(resolution, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line).request);
  for (const entry of ["checkbox", "switch", "radio", "radio-group"]) {
    assert.ok(
      requests.includes(`@rnbase-ui/react/${entry}`),
      `Missing packed React entry ${entry}`,
    );
  }
  assert.ok(
    requests.some((request) => request.startsWith("@rnbase-ui/utils/")),
    "Missing packed Utils",
  );
  const { surface, cases, ...checks } = JSON.parse(readFileSync(events, "utf8"));
  const receipt = normalizeTrials(cases);
  const output = process.env.RNBASE_CHOICE_MODIFIER_RECORDING;
  if (output) writeFileSync(output, JSON.stringify(receipt, null, 2) + "\n");
  process.stdout.write(
    JSON.stringify(
      {
        reactNative: "0.88.1",
        androidApi: 35,
        archiveSha256,
        surface,
        mountedTrials: Object.keys(cases).length,
        ...checks,
        trials: receipt,
      },
      null,
      2,
    ) + "\n",
  );
} finally {
  rmSync(run, { recursive: true, force: true });
}
