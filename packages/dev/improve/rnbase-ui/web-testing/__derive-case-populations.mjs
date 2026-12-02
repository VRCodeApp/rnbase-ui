#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { fingerprintUpstreamCases, indexedUpstreamRevision } from "#case-population";
import { upstreamRuntime } from "#inventory";

const paths = process.argv.slice(2);
const lanes = ["jsdom", "browser", "chromium"];
if (paths.length !== lanes.length) {
  throw new Error("Pass independently collected upstream jsdom, Firefox and Chromium reports.");
}
if (upstreamRuntime.length === 0) {
  throw new Error("No upstream React tests were found. Initialize the upstream submodule.");
}

const revision = indexedUpstreamRevision();
const terminal = new Set(["passed", "failed", "skipped", "todo"]);
const profiles = Object.fromEntries(
  lanes.map((lane, index) => {
    const path = paths[index];
    const report = JSON.parse(readFileSync(path, "utf8"));
    const { rnbaseUi, testResults } = report;
    if (
      rnbaseUi?.target !== "reference" ||
      rnbaseUi.lane !== lane ||
      rnbaseUi.revision !== revision
    ) {
      throw new Error(`Expected an original ${lane} report for indexed pin ${revision}: ${path}`);
    }
    const files = new Set(testResults.map(({ name }) => name));
    const { missing, empty } = rnbaseUi.collectionFailures ?? {};
    if (
      testResults.length !== upstreamRuntime.length ||
      upstreamRuntime.some((file) => !files.has(file)) ||
      missing?.length ||
      empty?.length ||
      testResults.some(
        ({ assertionResults }) =>
          !assertionResults.length ||
          assertionResults.some(
            ({ ancestorTitles, status, title }) =>
              !terminal.has(status) ||
              !Array.isArray(ancestorTitles) ||
              ancestorTitles.some((name) => typeof name !== "string") ||
              typeof title !== "string",
          ),
      )
    ) {
      throw new Error(`Incomplete upstream collection in ${lane} report: ${path}`);
    }
    const population = fingerprintUpstreamCases(testResults);
    if (population.count !== report.numTotalTests) {
      throw new Error(`The ${lane} report's test count disagrees with its case records: ${path}`);
    }
    return [lane, population];
  }),
);
console.log(JSON.stringify({ revision, profiles }, null, 2));
