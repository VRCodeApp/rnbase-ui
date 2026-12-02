#!/usr/bin/env node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { upstream } from "@-/dev.improve.rnbase-ui.web-testing";
import { hasDisposableWindowsDesktop, runNode } from "#screen-reader";
import { pinnedRevision, stageConsumer } from "#stage";

const localLanes = [
  "consumer",
  "upstream-lint-rules",
  "docs",
  "utils-jsdom",
  "utils-browser",
  "utils-chromium",
  "e2e",
  "regressions",
  "screen-reader-list",
  "benchmark",
];
const arguments_ = process.argv.slice(2);
const lanes = arguments_.length ? arguments_ : [...localLanes];
const availableLanes = [...localLanes, "benchmark-build", "screen-reader"];
if (lanes.some((lane) => !availableLanes.includes(lane))) {
  throw new Error(`Unknown integration lane. Choose from ${availableLanes.join(", ")}.`);
}
if (!arguments_.length) {
  if (hasDisposableWindowsDesktop) lanes.push("screen-reader");
  else
    console.log(
      "Screen reader speech requires a disposable Windows desktop. This run will collect the original fixtures.",
    );
}
const revision = pinnedRevision();
if (!existsSync(join(upstream, "node_modules/vite"))) {
  throw new Error(
    `Install the pinned fixture tooling with pnpm -C ${upstream} install --frozen-lockfile.`,
  );
}
const output = process.env.RNBASE_UI_INTEGRATION_OUTPUT;
if (output) mkdirSync(output);
const directory = realpathSync(output ?? mkdtempSync(join(tmpdir(), "rnbase-ui-integration-")));
console.log(`Upstream revision: ${revision}\nIntegration artifacts: ${directory}`);
const fixture = join(directory, "run.json");
const summary = join(directory, "summary.json");
let artifact;
try {
  artifact = stageConsumer(directory);
} catch (error) {
  writeFileSync(summary, JSON.stringify({ revision, stageError: error.message }));
  throw error;
}
writeFileSync(fixture, JSON.stringify({ directory, revision, ...artifact }));
const failed = [];
const runs = [];
async function runLane(lane) {
  runs.push(lane);
  try {
    await runNode([fileURLToPath(new URL("./__lane.mjs", import.meta.url)), lane, fixture]);
    return true;
  } catch (error) {
    console.error(`${lane} failed`, error);
    failed.push(lane);
    return false;
  }
}
for (const lane of lanes) {
  const passed = await runLane(lane);
  if (lane !== "regressions") continue;
  const referencePassed = await runLane("regressions-reference");
  if (!passed || !referencePassed || !(await runLane("regressions-diff"))) continue;
  const diff = JSON.parse(readFileSync(join(directory, "visual-diff.json"), "utf8"));
  if (diff.needsRepeat) {
    const packedRepeatPassed = await runLane("regressions-repeat");
    const referenceRepeatPassed = await runLane("regressions-reference-repeat");
    if (packedRepeatPassed && referenceRepeatPassed) await runLane("regressions-diff");
  }
}
writeFileSync(summary, JSON.stringify({ revision, ...artifact, lanes: runs, failed }));
if (failed.length) process.exitCode = 1;
