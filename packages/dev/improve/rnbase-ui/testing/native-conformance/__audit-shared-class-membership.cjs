#!/usr/bin/env node
const { readFileSync } = require("node:fs");
const {
  browserClassMembershipCoverage,
  classMembershipCoverage,
  inventory,
} = require("#inventory");

const paths = process.argv.slice(2);
if (paths.length !== 3) {
  throw new Error(
    "Usage: node __audit-shared-class-membership.cjs <fabric.json> <browser.json> <vitest-outcome.json>",
  );
}
const [fabric, browser, outcome] = paths.map((path) => JSON.parse(readFileSync(path, "utf8")));
const { cases, upstreamCommit } = inventory();
if (browser.rnbaseUi) {
  const { target, lane, revision } = browser.rnbaseUi;
  if (
    target !== "generated" ||
    !["browser", "chromium"].includes(lane) ||
    revision !== upstreamCommit
  ) {
    throw new Error("Expected a generated browser report from the pinned upstream revision");
  }
}
const result = {
  upstreamCommit,
  fabric: classMembershipCoverage(cases, fabric),
  browser: browserClassMembershipCoverage(cases, browser, outcome),
};
process.stdout.write(JSON.stringify(result, null, 2) + "\n");
