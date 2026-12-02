import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { fingerprintUpstreamCases, indexedUpstreamRevision } from "#case-population";
import { expectedFirefoxFixtures } from "#firefox-fixtures";
import { asWorkspacePath, harnessRuntime, runtimeFiles, upstreamRuntime } from "#inventory";
import ordinaryCasePopulations from "#ordinary-case-populations" with { type: "json" };

export function auditOrdinaryWebReports(paths) {
  const revision = indexedUpstreamRevision();
  if (ordinaryCasePopulations.revision !== revision) {
    throw new Error(`No ordinary upstream case populations recorded for indexed pin ${revision}.`);
  }
  return auditReports(paths, ({ rnbaseUi, testResults }, path, problems) => {
    const { target, lane } = rnbaseUi;
    if (rnbaseUi.revision !== revision) {
      problems.push(`Expected the indexed upstream revision ${revision} in ${path}`);
    }
    const expected = ordinaryCasePopulations.profiles[lane];
    const actual = fingerprintUpstreamCases(testResults);
    if (!expected) {
      problems.push(`No ordinary upstream case population recorded for ${lane}.`);
    } else if (actual.count !== expected.count || actual.sha256 !== expected.sha256) {
      problems.push(
        `Upstream case population mismatch in ${target} ${lane} report: ${path}. Expected ${expected.count} (${expected.sha256}), observed ${actual.count} (${actual.sha256}).`,
      );
    }
  });
}

export function auditWebReports(paths) {
  return auditReports(paths);
}

function auditReports(
  [jsdomReport, browserReport, jsdomReference, browserReference],
  checkPopulation,
) {
  const problems = [];
  const localTests = new Set(harnessRuntime.map(asWorkspacePath));
  const executed = (status) => status === "passed" || status === "failed";

  function readReport(path, target, lane) {
    const report = JSON.parse(readFileSync(path, "utf8"));
    const reportedLane = report.rnbaseUi?.lane;
    const expectedLane =
      lane ??
      (reportedLane === "browser" || reportedLane === "chromium" ? reportedLane : undefined);
    if (
      report.rnbaseUi?.target !== target ||
      !expectedLane ||
      reportedLane !== expectedLane ||
      !report.rnbaseUi?.revision
    ) {
      throw new Error(`Expected a ${target} ${lane ?? "browser"} report in ${path}`);
    }
    if (!report.rnbaseUi.complete)
      problems.push(`Incomplete ${target} ${expectedLane} report: ${path}`);
    const { firefoxFixtures } = report.rnbaseUi;
    if (checkPopulation && expectedLane === "browser") {
      const { loadedFiles, ...attribution } = firefoxFixtures ?? {};
      const expected = expectedFirefoxFixtures(report.rnbaseUi.revision, attribution.mode);
      if (!expected || !isDeepStrictEqual(attribution, expected)) {
        problems.push(`Missing or changed Firefox fixture content in ${target} report: ${path}`);
      } else if (
        !Array.isArray(loadedFiles) ||
        loadedFiles.some((file) => !Object.hasOwn(expected.files, file)) ||
        new Set(loadedFiles).size !== loadedFiles.length ||
        (report.rnbaseUi.complete && loadedFiles.length !== Object.keys(expected.files).length)
      ) {
        problems.push(
          `Missing or invalid Firefox fixture load evidence in ${target} report: ${path}`,
        );
      }
    }
    for (const failure of report.rnbaseUi.infrastructureFailures ?? []) {
      problems.push(`${target} ${expectedLane} infrastructure failure: ${failure}`);
    }
    const { chromiumDriverDigest, dependencyLockDigest, shards } = report.rnbaseUi;
    if (typeof dependencyLockDigest !== "string" || !/^[a-f0-9]{64}$/.test(dependencyLockDigest)) {
      problems.push(
        `Missing or invalid frozen dependency lock digest in ${target} ${expectedLane} report: ${path}`,
      );
    }
    if (target === "generated" && !/^[a-f0-9]{64}$/.test(report.rnbaseUi.webDigest ?? "")) {
      problems.push(`Missing generated web artifact digest in ${expectedLane} report: ${path}`);
    }
    if (expectedLane === "chromium") {
      if (
        typeof chromiumDriverDigest !== "string" ||
        !/^[a-f0-9]{64}$/.test(chromiumDriverDigest)
      ) {
        problems.push(`Missing or invalid Chromium driver SHA-256 in ${target} report: ${path}`);
      }
      if (
        shards !== undefined &&
        (!Array.isArray(shards) ||
          !shards.length ||
          shards.some((shard) => shard?.chromiumDriverDigest !== chromiumDriverDigest))
      ) {
        problems.push(`Inconsistent Chromium driver SHA-256 across ${target} shards: ${path}`);
      }
    }
    if (target === "generated" && (report.rnbaseUi.exitCode !== 0 || !report.success)) {
      problems.push(`Generated ${expectedLane} suite failed: ${path}`);
    }

    const expectedFiles = target === "generated" ? runtimeFiles : upstreamRuntime;
    const collectedFiles = new Set(report.testResults.map(({ name }) => name));
    const missing = expectedFiles.filter((name) => !collectedFiles.has(name));
    const empty = report.testResults.filter(
      ({ assertionResults }) => assertionResults.length === 0,
    );
    for (const file of [...missing, ...empty.map(({ name }) => name)]) {
      problems.push(`Uncollected ${target} ${expectedLane} file: ${asWorkspacePath(file)}`);
    }
    checkPopulation?.(report, path, problems);

    const cases = new Map(
      report.testResults.flatMap(({ name, assertionResults }) => {
        const seen = new Map();
        const file = asWorkspacePath(name);
        return assertionResults.map(({ ancestorTitles, title, status }) => {
          const test = [file, ...ancestorTitles, title].join(" > ");
          const occurrence = (seen.get(test) ?? 0) + 1;
          seen.set(test, occurrence);
          return [occurrence === 1 ? test : `${test} [${occurrence}]`, { file, status }];
        });
      }),
    );
    return {
      lane: reportedLane,
      revision: report.rnbaseUi.revision,
      webDigest: report.rnbaseUi.webDigest,
      dependencyLockDigest,
      browserCapabilities: report.rnbaseUi.browserCapabilities,
      chromiumDriverDigest,
      firefoxFixtures,
      firstAttemptFailures: report.rnbaseUi.vitestOutcome?.firstAttemptFailures ?? [],
      cases,
    };
  }

  function compare(lane, generated, reference) {
    if (generated.revision !== reference.revision) {
      problems.push(`Mismatched upstream revision in ${lane} reports`);
    }
    if (generated.dependencyLockDigest !== reference.dependencyLockDigest) {
      problems.push(`Mismatched frozen dependency locks in ${lane} reports`);
    }
    if (checkPopulation && lane === "browser") {
      if (generated.firefoxFixtures?.mode !== reference.firefoxFixtures?.mode) {
        problems.push("Mismatched Firefox fixture modes in generated and reference reports");
      } else if (
        !isDeepStrictEqual(generated.firefoxFixtures?.files, reference.firefoxFixtures?.files)
      ) {
        problems.push("Mismatched Firefox fixture content in generated and reference reports");
      }
    }
    for (const [name, expected] of reference.cases) {
      const actual = generated.cases.get(name);
      if (!actual) {
        problems.push(`${lane}: missing case ${name}`);
      } else if (executed(expected.status) && !executed(actual.status)) {
        problems.push(`${lane}: new skip ${name}`);
      }
    }
    for (const [name, actual] of generated.cases) {
      const local = localTests.has(actual.file);
      if (!local && !reference.cases.has(name)) problems.push(`${lane}: unexpected case ${name}`);
      if (actual.status === "failed" || (local && actual.status !== "passed")) {
        problems.push(`${lane}: ${actual.status} ${name}`);
      }
    }
  }

  if (!jsdomReport || !browserReport || !jsdomReference || !browserReference) {
    throw new Error(
      "Pass generated jsdom, generated browser, reference jsdom and reference browser reports, in that order.",
    );
  }
  const jsdom = readReport(jsdomReport, "generated", "jsdom");
  const browser = readReport(browserReport, "generated");
  const referenceJsdom = readReport(jsdomReference, "reference", "jsdom");
  const referenceBrowser = readReport(browserReference, "reference", browser.lane);
  compare("jsdom", jsdom, referenceJsdom);
  compare(browser.lane, browser, referenceBrowser);
  if (jsdom.revision !== browser.revision)
    problems.push("Mismatched upstream revision across web lanes");
  if (jsdom.webDigest !== browser.webDigest)
    problems.push("Mismatched generated web artifact across lanes");
  if (jsdom.dependencyLockDigest !== browser.dependencyLockDigest)
    problems.push("Mismatched frozen dependency locks across generated web lanes");
  if (
    browser.lane === "chromium" &&
    browser.chromiumDriverDigest !== referenceBrowser.chromiumDriverDigest
  ) {
    problems.push("Mismatched Chromium driver SHA-256 across generated and reference runs");
  }
  if (
    browser.lane === "chromium" &&
    (!browser.browserCapabilities ||
      !isDeepStrictEqual(browser.browserCapabilities, referenceBrowser.browserCapabilities))
  ) {
    problems.push(
      "Missing or mismatched Chromium capabilities across generated and reference runs",
    );
  }

  const totals = { both: 0, browserOnly: 0, jsdomOnly: 0, neither: 0 };
  const names = [
    ...new Set([
      ...jsdom.cases.keys(),
      ...browser.cases.keys(),
      ...referenceJsdom.cases.keys(),
      ...referenceBrowser.cases.keys(),
    ]),
  ].sort((left, right) => left.localeCompare(right));
  const cases = names.map((name) => {
    const jsdomStatus = jsdom.cases.get(name)?.status ?? "unregistered";
    const browserStatus = browser.cases.get(name)?.status ?? "unregistered";
    if (executed(jsdomStatus)) {
      totals[executed(browserStatus) ? "both" : "jsdomOnly"]++;
    } else {
      totals[executed(browserStatus) ? "browserOnly" : "neither"]++;
    }
    return {
      name,
      jsdom: jsdomStatus,
      browser: browserStatus,
      referenceJsdom: referenceJsdom.cases.get(name)?.status ?? "unregistered",
      referenceBrowser: referenceBrowser.cases.get(name)?.status ?? "unregistered",
    };
  });
  return {
    totals,
    browserLane: browser.lane,
    firefoxFixtures:
      checkPopulation && browser.lane === "browser"
        ? { generated: browser.firefoxFixtures, reference: referenceBrowser.firefoxFixtures }
        : undefined,
    chromiumDriverDigest: browser.chromiumDriverDigest,
    webDigests: { jsdom: jsdom.webDigest, browser: browser.webDigest },
    problems,
    firstAttemptFailures: {
      jsdom: {
        generated: jsdom.firstAttemptFailures,
        reference: referenceJsdom.firstAttemptFailures,
      },
      browser: {
        generated: browser.firstAttemptFailures,
        reference: referenceBrowser.firstAttemptFailures,
      },
    },
    cases,
  };
}
