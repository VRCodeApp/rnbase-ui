import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

function caseIdentities(files) {
  const occurrences = new Map();
  return new Map(
    files.flatMap(({ name, assertionResults }) =>
      assertionResults.map(({ ancestorTitles, title, status }) => {
        const parts = [resolve(name), ...ancestorTitles, title];
        const identity = JSON.stringify(parts);
        const occurrence = (occurrences.get(identity) ?? 0) + 1;
        occurrences.set(identity, occurrence);
        return [JSON.stringify([parts, occurrence]), { parts, occurrence, status }];
      }),
    ),
  );
}

function collectedCases(module) {
  return Array.from(module.children.allTests(), (test) => {
    const ancestorTitles = [];
    for (let suite = test.parent; suite.type === "suite"; suite = suite.parent) {
      ancestorTitles.unshift(suite.name);
    }
    const { mode } = test.options;
    return {
      ancestorTitles,
      title: test.name,
      status: mode === "todo" ? "todo" : test.result().state === "skipped" ? "skipped" : "active",
    };
  });
}

function failureTrace(error) {
  const message = error.message ?? String(error);
  const stack =
    error.stack && !error.stack.includes(message)
      ? `${message}\n${error.stack}`
      : (error.stack ?? message);
  return error.cause ? `${stack}\nCaused by: ${failureTrace(error.cause)}` : stack;
}

export async function collectFixtureCases(run, lane, files, config, createVitest) {
  const ctx = await createVitest(
    { run: true, watch: false },
    {
      ...config,
      configFile: false,
      cacheDir: join(run.directory, `${lane}-reference-vite-cache`),
      test: {
        ...config.test,
        name: `${lane}-reference-collection`,
        allowOnly: false,
        fsModuleCachePath: join(run.directory, `${lane}-reference-module-cache`),
      },
    },
  );
  try {
    const { testModules, unhandledErrors } = await ctx.collect([], { staticParse: false });
    const testResults = testModules.map((module) => ({
      name: resolve(module.moduleId),
      assertionResults: collectedCases(module),
    }));
    const suites = testModules.flatMap((module) => [module, ...module.children.allSuites()]);
    const failures = [...unhandledErrors, ...suites.flatMap((suite) => suite.errors())];
    const actualFiles = new Set(
      testResults.filter((file) => file.assertionResults.length).map((file) => file.name),
    );
    const missing = files.filter((file) => !actualFiles.has(file));
    const report = join(run.directory, `${lane}-reference-cases.json`);
    writeFileSync(
      report,
      JSON.stringify(
        {
          revision: run.revision,
          vitest: ctx.version,
          environment:
            config.test.browser?.instances.map(({ browser }) => browser) ?? config.test.environment,
          testResults,
          missing,
          failures: failures.map(failureTrace),
        },
        null,
        2,
      ),
    );
    if (failures.length || missing.length || actualFiles.size !== files.length) {
      throw new Error(`Incomplete original fixture collection for ${lane}. See ${report}.`);
    }
    return testResults;
  } finally {
    await ctx.close();
  }
}

export function auditFixtureCases(run, lane, testResults, reference) {
  const path = join(run.directory, `${lane}-case-audit.json`);
  const actual = caseIdentities(testResults);
  const expected = caseIdentities(reference);
  const failures = [];
  for (const [key, item] of expected) {
    const result = actual.get(key);
    if (result?.status !== (item.status === "active" ? "passed" : item.status)) {
      failures.push({ ...item, actual: result?.status ?? "unregistered" });
    }
  }
  for (const [key, item] of actual) {
    if (!expected.has(key)) failures.push({ ...item, expected: "unregistered" });
  }
  const counts = { expected: expected.size, actual: actual.size, failures: failures.length };
  writeFileSync(path, JSON.stringify({ ...counts, failures }, null, 2));
  console.log(`${lane} case identity and skip audit: ${JSON.stringify(counts)}. ${path}`);
  if (failures.length) throw new Error(`Original fixture cases differ in ${lane}. See ${path}.`);
  return counts;
}

export function auditRetainedCases(run, lane, reference) {
  const report = JSON.parse(readFileSync(join(run.directory, `${lane}.json`), "utf8"));
  if (
    report.rnbaseUi?.revision !== run.revision ||
    report.rnbaseUi?.archiveDigest !== run.archiveDigest ||
    report.rnbaseUi?.webDigest !== run.webDigest ||
    report.rnbaseUi?.lane !== lane ||
    !report.success
  )
    throw new Error(`Cannot audit a failed or mismatched ${lane} report.`);
  return auditFixtureCases(run, lane, report.testResults, reference);
}
