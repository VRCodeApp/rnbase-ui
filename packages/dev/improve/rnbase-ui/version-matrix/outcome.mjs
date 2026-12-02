import assert from "node:assert/strict";
import { relative } from "node:path";
import { workspace } from "@-/dev.improve.rnbase-ui.web-testing";

export function vitestOutcomeReporter(outcome) {
  return {
    onTestRunEnd(modules, errors, reason) {
      outcome.reason = reason;
      outcome.infrastructureFailures = errors.map((error) => error.stack ?? error.message);
      for (const module of modules) {
        for (const suite of [module, ...module.children.allSuites()]) {
          for (const error of suite.errors()) {
            outcome.infrastructureFailures.push(
              `${module.moduleId}: ${error.stack ?? error.message}`,
            );
          }
        }
      }
    },
  };
}

export function inspectRuntimeOutcome(report, target, expected, liveStatus) {
  const { rnbaseUi, testResults } = report;
  const { exitCode, infrastructureFailures, vitestRunReason } = rnbaseUi;
  assert.ok(exitCode === 0 || exitCode === 1, "Missing or unexpected runner exit status.");
  if (liveStatus !== undefined)
    assert.equal(liveStatus, exitCode, "Runner exit differs from its report.");
  assert.deepEqual(
    infrastructureFailures ?? [],
    [],
    "Vitest reported infrastructure or collection errors.",
  );
  assert.equal(testResults.length, expected.length, "Runtime file count differs from inventory.");
  assert.deepEqual(
    new Set(testResults.map(({ name }) => name)),
    new Set(expected),
    "Runtime file identities differ from inventory.",
  );

  const failedCases = [];
  let passed = 0;
  let skipped = 0;
  let todo = 0;
  for (const file of testResults) {
    assert.equal(file.message, "", `Vitest could not complete ${file.name}.`);
    assert.ok(file.assertionResults.length, `No cases registered in ${file.name}.`);
    const path = relative(workspace, file.name).replaceAll("\\", "/");
    const occurrences = new Map();
    let fileFailed = false;
    for (const test of file.assertionResults) {
      const name = [path, ...test.ancestorTitles, test.title].join(" > ");
      const occurrence = (occurrences.get(name) ?? 0) + 1;
      occurrences.set(name, occurrence);
      if (test.status === "passed") {
        passed++;
      } else if (test.status === "skipped") {
        skipped++;
      } else if (test.status === "todo") {
        todo++;
      } else {
        assert.equal(test.status, "failed", `Unfinished case ${name}.`);
        assert.ok(test.failureMessages.some(Boolean), `No recorded assertion error for ${name}.`);
        fileFailed = true;
        failedCases.push(occurrence === 1 ? name : `${name} [${occurrence}]`);
      }
    }
    assert.equal(
      file.status,
      fileFailed ? "failed" : "passed",
      `Unattributed failure in ${file.name}.`,
    );
  }
  const failed = failedCases.length;
  assert.equal(report.numPassedTests, passed);
  assert.equal(report.numFailedTests, failed);
  assert.equal(report.numPendingTests, skipped);
  assert.equal(report.numTodoTests, todo);
  assert.equal(report.numTotalTests, passed + failed + skipped + todo);
  assert.equal(
    report.success,
    failed === 0,
    "Vitest failure is not attributable to registered cases.",
  );
  assert.equal(exitCode, failed ? 1 : 0, "Runner exit is not attributable to registered cases.");
  if (vitestRunReason !== undefined || failed) {
    assert.ok(Array.isArray(infrastructureFailures), "Missing Vitest infrastructure evidence.");
    assert.equal(
      vitestRunReason,
      failed ? "failed" : "passed",
      "Vitest run did not complete normally.",
    );
  }
  if (target === "generated") assert.equal(failed, 0, "Generated assertions failed.");
  return { exitCode, passed, failed, skipped, todo, failedCases };
}
