import { writeFileSync } from "node:fs";
import { join } from "node:path";

// Vitest's JSON report does not include unhandled errors or errors on nested suites.
export default class OutcomeReporter {
  firstAttemptFailures = [];

  onTestCaseResult(test) {
    const attempts = test.attempts();
    if (attempts[0]?.state !== "failed") return;

    this.firstAttemptFailures.push({
      id: test.id,
      file: test.module.moduleId,
      title: test.fullName,
      flaky: test.result().state === "passed",
      attempts: attempts.map(({ state, retryIndex, repeatIndex, errors }) => ({
        state,
        retryIndex,
        repeatIndex,
        errors: (errors ?? []).map(({ message, stack }) => ({ message, stack })),
      })),
    });
  }

  onTestRunEnd(modules, unhandledErrors, reason) {
    const message = (error) => String(error.message ?? error);
    const errors = unhandledErrors.map((error) => `Unhandled Vitest error: ${message(error)}`);
    for (const module of modules) {
      for (const suite of [module, ...module.children.allSuites()]) {
        for (const error of suite.errors()) {
          errors.push(`Vitest suite error in ${module.moduleId}: ${message(error)}`);
        }
      }
    }
    writeFileSync(
      join(process.env.RNBASE_UI_WEB_RUN_DIRECTORY, "vitest-outcome.json"),
      JSON.stringify({ reason, errors, firstAttemptFailures: this.firstAttemptFailures }),
    );
  }
}
