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
for (const row of catalog.cases) {
  if (!row.file) continue;
  if (!byFile.has(row.file)) byFile.set(row.file, []);
  byFile.get(row.file).push(nativeInventory.titlePattern(row.title));
}
const unmapped = [];
let matchesMultipleTemplates = 0;
for (const suite of suites) {
  const file = relative(upstreamReact, suite.name);
  const patterns = byFile.get(file) ?? [];
  for (const test of suite.assertionResults) {
    const title = [...test.ancestorTitles, test.title].join(" › ");
    const matches = patterns.filter((pattern) => pattern.test(title)).length;
    if (matches === 0) unmapped.push({ file, title, status: test.status });
    if (matches > 1) matchesMultipleTemplates++;
  }
}

console.log(
  JSON.stringify(
    {
      upstreamCommit: catalog.upstreamCommit,
      lane,
      fingerprint,
      matchedRegistrations: fingerprint.count - unmapped.length,
      matchesMultipleTemplates,
      unmappedRegistrations: unmapped.length,
      unmapped,
    },
    null,
    2,
  ),
);
