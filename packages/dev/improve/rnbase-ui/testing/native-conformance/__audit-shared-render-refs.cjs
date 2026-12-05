#!/usr/bin/env node
const { readFileSync } = require("node:fs");
const { attachNativeResults, inventory } = require("#inventory");

const [mountedReport, mutationReport, ...extraArgs] = process.argv.slice(2);
if (extraArgs.length || Boolean(mountedReport) !== Boolean(mutationReport)) {
  throw new Error("Usage: node __audit-shared-render-refs.cjs [<mounted.json> <mutation.json>]");
}

const { upstreamCommit, cases } = inventory();
const byDeclaration = new Map();
let excludedClassCases = 0;
let excludedClassChecks = 0;
for (const row of cases) {
  if (!row.helper) continue;
  if (row.classMembershipAssertions !== undefined) {
    excludedClassCases++;
    excludedClassChecks += row.classMembershipAssertions;
    continue;
  }
  const key = `${row.helper}:${row.helperLine}`;
  const group = byDeclaration.get(key) ?? {
    helper: row.helper,
    line: row.helperLine,
    registrations: 0,
    executions: 0,
    unexpandedRegistrations: 0,
  };
  group.registrations++;
  if (row.parameterRows === null) group.unexpandedRegistrations++;
  else group.executions += row.parameterRows;
  byDeclaration.set(key, group);
}

const refs = cases.filter((row) => row.browserRenderRefAssertions);
const activePublic = refs.filter(
  (row) => row.upstreamRegistration !== "skipped" && row.coverageScope !== "native-internal",
);

function audit(path, mutated) {
  const result = JSON.parse(readFileSync(path, "utf8"));
  for (const suite of result.testResults) {
    suite.assertionResults = suite.assertionResults.filter((test) => test.status !== "pending");
  }
  const mapped = attachNativeResults({ cases: structuredClone(refs) }, result);
  const wrongOutcomes = mapped.cases.filter((row) => {
    const expected = mutated && row.helperLine === 96 ? "failed" : "passed";
    return row.runMismatch || row.nativeResults[0]?.status !== expected;
  });
  const { passed, failed, duplicateMappings, unmatchedTests } = mapped.jest;
  if (wrongOutcomes.length || duplicateMappings || unmatchedTests.length) {
    const first = wrongOutcomes[0];
    throw new Error(
      `Unexpected results in ${path}: ${wrongOutcomes.length} wrong outcomes, ${duplicateMappings} duplicates and ${unmatchedTests.length} unmatched tests. First mismatch: ${first?.nativeTitle ?? "none"}`,
    );
  }
  for (const suite of result.testResults) {
    for (const test of suite.assertionResults) {
      if (
        test.status === "failed" &&
        !test.failureMessages.some(
          (message) =>
            message.includes('"recipient": "render"') && message.includes('"matchesHost": false'),
        )
      ) {
        throw new Error(
          `The mutation failed somewhere other than the render ref: ${test.fullName}`,
        );
      }
    }
  }
  return { passed, failed };
}

process.stdout.write(
  JSON.stringify(
    {
      upstreamCommit,
      excludedClassCases,
      excludedClassChecks,
      sharedDeclarations: [...byDeclaration.values()].sort(
        (left, right) => right.executions - left.executions,
      ),
      renderRefs: {
        registrations: refs.length,
        families: new Set(refs.map((row) => row.family)).size,
        activePublic: activePublic.length,
        nativeInternal: refs.filter((row) => row.coverageScope === "native-internal").length,
        upstreamSkippedAdapted: refs.filter((row) => row.upstreamRegistration === "skipped").length,
        alternate: refs.filter((row) => row.title.includes(" › with a non-native button › "))
          .length,
        browserChecks: refs.reduce(
          (count, row) => count + row.browserRenderRefAssertions.length,
          0,
        ),
        ...(mountedReport && {
          mounted: audit(mountedReport, false),
          mutation: audit(mutationReport, true),
        }),
      },
    },
    null,
    2,
  ) + "\n",
);
