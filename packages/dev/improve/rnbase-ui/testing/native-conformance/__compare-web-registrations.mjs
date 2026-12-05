#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import {
  fingerprintUpstreamCases,
  pinnedCasePopulations as populations,
} from "@-/dev.improve.rnbase-ui.testing.web/case-population";
import { upstreamReact } from "#upstream";
import nativeInventory from "#inventory";

const args = process.argv.slice(process.argv[2] === "--" ? 3 : 2);
const [lane, path] = args;
if (!Object.hasOwn(populations.profiles, lane) || !path || args.length !== 2) {
  throw new Error(
    "Pass jsdom, browser or chromium, followed by a full upstream Vitest JSON report.",
  );
}
const reference = JSON.parse(readFileSync(path, "utf8"));
const metadata = reference.rnbaseUi;
if (metadata && (metadata.target !== "reference" || metadata.lane !== lane || !metadata.complete)) {
  throw new Error("Expected a complete upstream reference report for the selected lane.");
}

const catalog = nativeInventory.inventory();
if (catalog.upstreamCommit !== populations.revision) throw new Error("Upstream revision mismatch.");
const marker = "/repos/com/github/mui/base-ui/packages/react/";
const suites = reference.testResults.map(({ name, assertionResults }) => {
  const offset = name.lastIndexOf(marker);
  if (offset < 0) throw new Error(`Unexpected upstream suite path: ${name}`);
  return { name: join(upstreamReact, name.slice(offset + marker.length)), assertionResults };
});
const fingerprint = fingerprintUpstreamCases(suites);
const expected = populations.profiles[lane];
if (fingerprint.count !== expected.count || fingerprint.sha256 !== expected.sha256) {
  throw new Error(`The collected titles do not match the pinned ${lane} reference population.`);
}

const byFile = new Map();
const sourceCounts = new Map();
for (const row of catalog.cases) {
  if (!row.file || row.status === "native-contract") continue;
  if (!Number.isInteger(row.parameterRows)) {
    throw new Error(`Unresolved upstream parameter count: ${row.file}:${row.line} › ${row.title}`);
  }
  sourceCounts.set(row.file, (sourceCounts.get(row.file) ?? 0) + row.parameterRows);
  if (!byFile.has(row.file)) byFile.set(row.file, []);
  byFile.get(row.file).push({
    pattern: nativeInventory.titlePattern(row.title),
    upstreamRegistration: row.upstreamRegistration,
  });
}
const unmapped = [];
const collectedCounts = new Map();
let matchesMultipleTemplates = 0;
let reviewedSkippedRegistrations = 0;
for (const suite of suites) {
  const file = relative(upstreamReact, suite.name);
  collectedCounts.set(file, (collectedCounts.get(file) ?? 0) + suite.assertionResults.length);
  const patterns = byFile.get(file) ?? [];
  for (const test of suite.assertionResults) {
    const title = [...test.ancestorTitles, test.title].join(" › ");
    const matches = patterns.filter(({ pattern }) => pattern.test(title));
    if (matches.some((row) => row.upstreamRegistration === "skipped")) {
      if (test.status !== "skipped") {
        throw new Error(
          `Expected a skipped upstream registration, received ${test.status}: ${file} › ${title}`,
        );
      }
      reviewedSkippedRegistrations++;
    }
    if (matches.length === 0) unmapped.push({ file, title, status: test.status });
    if (matches.length > 1) matchesMultipleTemplates++;
  }
}

// The pinned Tabs suite omits the RTL table in jsdom. NumberField returns
// before registering the scrub cases that require browser input.
const browserExtras = new Map([
  ["src/tabs/root/TabsRoot.test.tsx", 16],
  ["src/number-field/scrub-area/NumberFieldScrubArea.test.tsx", 14],
]);
const countMismatches = [];
for (const file of new Set([...sourceCounts.keys(), ...collectedCounts.keys()])) {
  const browserCount = sourceCounts.get(file) ?? 0;
  const expectedCount = browserCount - (lane === "jsdom" ? (browserExtras.get(file) ?? 0) : 0);
  const collectedCount = collectedCounts.get(file) ?? 0;
  if (expectedCount !== collectedCount) {
    countMismatches.push({ file, expectedCount, collectedCount });
  }
}

console.log(
  JSON.stringify(
    {
      upstreamCommit: catalog.upstreamCommit,
      lane,
      fingerprint,
      filesCompared: collectedCounts.size,
      countMismatches,
      matchedRegistrations: fingerprint.count - unmapped.length,
      matchesMultipleTemplates,
      reviewedSkippedRegistrations,
      unmappedRegistrations: unmapped.length,
      unmapped,
    },
    null,
    2,
  ),
);
if (countMismatches.length || unmapped.length) process.exitCode = 1;
