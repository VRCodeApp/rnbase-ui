import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { run as runTests } from "node:test";
import { upstream } from "@-/dev.improve.rnbase-ui.web-testing";

export async function verifyUpstreamLintRules(run) {
  const fixture = join(upstream, "scripts/eslint/testRules.test.mjs");
  // ESLint RuleTester uses the supplied describe and it to register each original test.
  const registration =
    'import { describe, it } from "node:test"; Object.assign(globalThis, { describe, it });';
  const tests = runTests({
    files: [fixture],
    execArgv: ["--import", `data:text/javascript,${encodeURIComponent(registration)}`],
  });
  let summary;
  const cases = [];
  const failures = [];
  for await (const { type, data } of tests) {
    if (type === "test:summary" && !data.file) summary = data;
    if (type === "test:pass" && data.details.type === "test") cases.push(data.name);
    if (type === "test:fail") failures.push({ name: data.name, error: data.details.error?.stack });
  }
  const report = join(run.directory, "upstream-lint-rules.json");
  writeFileSync(report, JSON.stringify({ fixture, summary, cases, failures }, null, 2));
  if (!summary?.success || failures.length || cases.length === 0) {
    throw new Error(`Original upstream developer lint rules did not pass. See ${report}.`);
  }
  console.log(
    `Upstream developer lint rules: ${cases.length} passed in ${summary.counts.suites} suites.`,
  );
}
