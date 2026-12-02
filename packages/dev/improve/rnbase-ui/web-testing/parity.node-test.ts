import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { expectedFirefoxFixtures } from "#firefox-fixtures";
import { runtimeFiles, upstreamRuntime } from "#inventory";

const workspace = fileURLToPath(new URL("../../../../../", import.meta.url));
const verify = fileURLToPath(new URL("../build/__verify.ts", import.meta.url));
const auditScript = fileURLToPath(new URL("__audit.mjs", import.meta.url));
const upstream = "repos/com/github/mui/base-ui";
const lanes = ["jsdom", "browser", "chromium"] as const;
type Lane = (typeof lanes)[number];

await test("parity binds retained reports to their roles, engines and indexed upstream pin", async (t) => {
  const scratch = mkdtempSync(join(tmpdir(), "rnbase-parity-audit-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  const indexEntry = execFileSync("git", ["ls-files", "--stage", "--", upstream], {
    cwd: workspace,
    encoding: "utf8",
  });
  const revision = /^160000 ([0-9a-f]+) 0\t/.exec(indexEntry)?.[1];
  assert.ok(revision, "The upstream gitlink must be indexed.");

  const firstUpstreamFile = upstreamRuntime[0];
  function fixtureTitles(file: string, lane: Lane) {
    if (file !== firstUpstreamFile) return ["passes"];
    return lane === "jsdom" ? ["passes", "passes"] : ["passes", "passes", "covers another action"];
  }

  // Freeze expectations from fixture declarations before creating any report under test.
  const baseline = {
    revision,
    profiles: Object.fromEntries(
      lanes.map((lane) => {
        const rows = upstreamRuntime.flatMap((file) =>
          fixtureTitles(file, lane).map((title) =>
            JSON.stringify([
              relative(join(workspace, upstream), file).replaceAll("\\", "/"),
              ["Parity fixture"],
              title,
            ]),
          ),
        );
        return [
          lane,
          {
            count: rows.length,
            sha256: createHash("sha256").update(rows.sort().join("\n")).digest("hex"),
          },
        ];
      }),
    ),
  };
  const preload = join(scratch, "case-population-fixture.mjs");
  writeFileSync(
    preload,
    `import { registerHooks } from "node:module";
registerHooks({
  load(url, context, nextLoad) {
    if (url === ${JSON.stringify(new URL("ordinary-case-populations.json", import.meta.url).href)}) {
      return { format: "json", source: ${JSON.stringify(JSON.stringify(baseline))}, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
`,
  );
  const fixtureEnvironment = {
    ...process.env,
    NODE_OPTIONS: [process.env.NODE_OPTIONS, `--import=${pathToFileURL(preload).href}`]
      .filter(Boolean)
      .join(" "),
  };

  function firefoxFixtures(mode: "corrected" | "untouched") {
    const expected = expectedFirefoxFixtures(revision, mode);
    assert.ok(expected);
    return { ...expected, loadedFiles: Object.keys(expected.files) };
  }

  const reportFile = (target: "generated" | "reference", lane: Lane) => {
    const file = join(scratch, `${target}-${lane}.json`);
    writeFileSync(
      file,
      JSON.stringify({
        success: true,
        numFailedTests: 0,
        testResults: (target === "generated" ? runtimeFiles : upstreamRuntime).map((name) => ({
          name,
          status: "passed",
          assertionResults: fixtureTitles(name, lane).map((title) => ({
            ancestorTitles: ["Parity fixture"],
            title,
            status: "passed",
          })),
        })),
        rnbaseUi: {
          target,
          lane,
          revision,
          webDigest: target === "generated" ? "a".repeat(64) : undefined,
          dependencyLockDigest: "b".repeat(64),
          browserCapabilities: lane === "chromium" ? { product: "Chrome/156.0.0.0" } : undefined,
          chromiumDriverDigest: lane === "chromium" ? "c".repeat(64) : undefined,
          firefoxFixtures: lane === "browser" ? firefoxFixtures("corrected") : undefined,
          infrastructureFailures: [],
          collectionFailures: { missing: [], empty: [] },
          vitestOutcome: { reason: "passed", errors: [] },
          complete: true,
          exitCode: 0,
        },
      }),
    );
    return file;
  };
  const generatedJsdom = reportFile("generated", "jsdom");
  const generatedFirefox = reportFile("generated", "browser");
  const generatedChromium = reportFile("generated", "chromium");
  const referenceJsdom = reportFile("reference", "jsdom");
  const referenceFirefox = reportFile("reference", "browser");
  const referenceChromium = reportFile("reference", "chromium");
  const reports = [
    generatedJsdom,
    generatedFirefox,
    generatedChromium,
    referenceJsdom,
    referenceFirefox,
    referenceChromium,
  ];
  const firefoxAudit = join(scratch, "audit.json");
  const chromiumAudit = join(scratch, "audit-chromium.json");

  function clearAudits() {
    rmSync(firefoxAudit, { force: true });
    rmSync(chromiumAudit, { force: true });
  }

  function replay(paths: string[], env = fixtureEnvironment) {
    clearAudits();
    return spawnSync(process.execPath, [verify, "--web-reports", ...paths], {
      cwd: workspace,
      encoding: "utf8",
      env,
    });
  }

  type FixtureReport = {
    testResults: {
      assertionResults: { ancestorTitles: string[]; title: string; status: string }[];
      name: string;
    }[];
  };

  function changePopulation(path: string, suffix: string, change: (report: FixtureReport) => void) {
    const file = join(scratch, `${suffix}-${basename(path)}`);
    const report = JSON.parse(readFileSync(path, "utf8"));
    change(report);
    writeFileSync(file, JSON.stringify(report));
    return file;
  }

  await t.test("rejects a same-count duplicate substitution in both four-path reports", () => {
    const substituted = [generatedChromium, referenceChromium].map((path) =>
      changePopulation(path, "substituted", ({ testResults }) => {
        const { assertionResults } = testResults[0];
        assertionResults[2] = { ...assertionResults[0] };
      }),
    );
    const result = spawnSync(
      process.execPath,
      [auditScript, generatedJsdom, substituted[0], referenceJsdom, substituted[1]],
      { cwd: workspace, encoding: "utf8", env: fixtureEnvironment },
    );
    assert.equal(result.status, 1, result.stderr);
    const { problems } = JSON.parse(result.stdout);
    assert.equal(problems.length, 2);
    assert.match(problems[0], /^Upstream case population mismatch in generated chromium report/);
    assert.match(problems[1], /^Upstream case population mismatch in reference chromium report/);
    const count = upstreamRuntime.length + 2;
    for (const problem of problems) {
      assert.match(problem, new RegExp(`Expected ${count} .* observed ${count} `));
    }
  });

  await t.test("accepts the same population with report files and assertions reordered", () => {
    const reordered = reports.map((path, index) =>
      index < 3
        ? changePopulation(path, "reordered", ({ testResults }) => {
            testResults.reverse();
            for (const { assertionResults } of testResults) assertionResults.reverse();
          })
        : path,
    );
    const result = replay(reordered);
    assert.equal(result.status, 0, result.stderr);
    for (const path of [firefoxAudit, chromiumAudit]) {
      assert.deepEqual(JSON.parse(readFileSync(path, "utf8")).problems, []);
    }
  });

  await t.test("accepts both correctly assigned browser pairs", () => {
    const result = replay(reports);
    assert.equal(result.status, 0, result.stderr);
    for (const [path, lane] of [
      [firefoxAudit, "browser"],
      [chromiumAudit, "chromium"],
    ]) {
      const audit = JSON.parse(readFileSync(path, "utf8"));
      assert.equal(audit.browserLane, lane);
      assert.deepEqual(audit.problems, []);
    }
  });

  await t.test("binds Firefox comparisons to matching fixture modes and reviewed bytes", () => {
    function withFixtures(
      path: string,
      name: string,
      fixtures: ReturnType<typeof firefoxFixtures>,
    ) {
      const file = join(scratch, `${name}-${basename(path)}`);
      const report = JSON.parse(readFileSync(path, "utf8"));
      report.rnbaseUi.firefoxFixtures = fixtures;
      writeFileSync(file, JSON.stringify(report));
      return file;
    }
    function auditFixtures(generated: string, reference: string) {
      const result = spawnSync(
        process.execPath,
        [auditScript, generatedJsdom, generated, referenceJsdom, reference],
        { cwd: workspace, encoding: "utf8", env: fixtureEnvironment },
      );
      return { status: result.status, ...JSON.parse(result.stdout) };
    }

    const untouched = firefoxFixtures("untouched");
    const untouchedGenerated = withFixtures(generatedFirefox, "untouched", untouched);
    const untouchedReference = withFixtures(referenceFirefox, "untouched", untouched);
    const matching = auditFixtures(untouchedGenerated, untouchedReference);
    assert.equal(matching.status, 0);
    assert.deepEqual(matching.firefoxFixtures, { generated: untouched, reference: untouched });

    const mixed = replay(reports.with(4, untouchedReference));
    assert.equal(mixed.status, 1, mixed.stderr);
    assert.deepEqual(JSON.parse(readFileSync(firefoxAudit, "utf8")).problems, [
      "Mismatched Firefox fixture modes in generated and reference reports",
    ]);

    const drifted = firefoxFixtures("corrected");
    const [file] = Object.keys(drifted.files);
    drifted.files[file] = "d".repeat(64);
    const drift = auditFixtures(
      withFixtures(generatedFirefox, "drift", drifted),
      withFixtures(referenceFirefox, "drift", drifted),
    );
    assert.equal(drift.status, 1);
    assert.deepEqual(
      drift.problems.map((problem: string) => problem.split(" report:")[0]),
      [
        "Missing or changed Firefox fixture content in generated",
        "Missing or changed Firefox fixture content in reference",
      ],
    );

    const unserved = firefoxFixtures("corrected");
    unserved.loadedFiles.pop();
    const unservedResult = auditFixtures(
      generatedFirefox,
      withFixtures(referenceFirefox, "unserved", unserved),
    );
    assert.equal(unservedResult.status, 1);
    assert.equal(unservedResult.problems.length, 1);
    assert.match(unservedResult.problems[0], /^Missing or invalid Firefox fixture load evidence/);
  });

  await t.test("retains the first failure when a generated case passes on retry", () => {
    const recoveredFirefox = join(scratch, "generated-firefox-recovered.json");
    const report = JSON.parse(readFileSync(generatedFirefox, "utf8"));
    const failure = {
      id: "example_0",
      file: report.testResults[0].name,
      title: "Parity fixture > passes",
      flaky: true,
      attempts: [
        { state: "failed", retryIndex: 0, repeatIndex: 0, errors: [{ message: "First failure" }] },
        { state: "passed", retryIndex: 1, repeatIndex: 0, errors: [] },
      ],
    };
    report.rnbaseUi.vitestOutcome.firstAttemptFailures = [failure];
    writeFileSync(recoveredFirefox, JSON.stringify(report));

    const result = replay(reports.with(1, recoveredFirefox));
    assert.equal(result.status, 0, result.stderr);
    const audit = JSON.parse(readFileSync(firefoxAudit, "utf8"));
    assert.deepEqual(audit.firstAttemptFailures.browser.generated, [failure]);
    assert.deepEqual(audit.problems, []);
  });

  await t.test("rejects Firefox reports duplicated into both Chromium slots", () => {
    const result = replay([
      generatedJsdom,
      generatedFirefox,
      generatedFirefox,
      referenceJsdom,
      referenceFirefox,
      referenceFirefox,
    ]);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Expected a generated chromium report/);
    assert.match(result.stderr, /Expected a reference chromium report/);
    assert.ok(existsSync(firefoxAudit));
    assert.ok(!existsSync(chromiumAudit));
  });

  await t.test("rejects swapped browser pairs and a browser report in a jsdom slot", () => {
    const result = replay([
      generatedFirefox,
      generatedChromium,
      generatedFirefox,
      referenceJsdom,
      referenceChromium,
      referenceFirefox,
    ]);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Expected a generated jsdom report/);
    assert.match(result.stderr, /Expected a generated browser report/);
    assert.match(result.stderr, /Expected a reference browser report/);
    assert.match(result.stderr, /Expected a generated chromium report/);
    assert.match(result.stderr, /Expected a reference chromium report/);
    assert.ok(!existsSync(firefoxAudit));
    assert.ok(!existsSync(chromiumAudit));
  });

  await t.test("rejects a matching historical comparison after the indexed gitlink changes", () => {
    const nextRevision = (revision[0] === "a" ? "b" : "a") + revision.slice(1);
    const env = { ...fixtureEnvironment, GIT_INDEX_FILE: join(scratch, "git-index") };
    execFileSync(
      "git",
      ["update-index", "--add", "--cacheinfo", `160000,${nextRevision},${upstream}`],
      {
        cwd: workspace,
        env,
      },
    );
    const result = replay(reports, env);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(
      result.stderr.match(new RegExp(`Expected the indexed upstream revision ${nextRevision}`, "g"))
        ?.length,
      reports.length,
      result.stderr,
    );
    assert.ok(!existsSync(firefoxAudit));
    assert.ok(!existsSync(chromiumAudit));
  });

  const taskNames = [
    "test:jsdom",
    "test:browser",
    "test:chromium",
    "reference:jsdom",
    "reference:browser",
    "reference:chromium",
  ];
  writeFileSync(
    join(scratch, "vp"),
    `#!/bin/sh
case "$3" in
${taskNames
  .map(
    (name, index) =>
      `  *"#${name}") report="$RNBASE_PARITY_REPORT_${index}"; code="$RNBASE_PARITY_EXIT_${index}" ;;`,
  )
  .join("\n")}
  *) exit 0 ;;
esac
if [ -n "$report" ]; then printf 'Case report: %s\\n' "$report"; fi
exit "$code"
`,
    { mode: 0o755 },
  );

  function live(paths: string[], exits: Record<number, number>) {
    clearAudits();
    return spawnSync(process.execPath, [verify], {
      cwd: workspace,
      encoding: "utf8",
      env: {
        ...fixtureEnvironment,
        PATH: [scratch, process.env.PATH].join(delimiter),
        ...Object.fromEntries(
          paths.flatMap((path, index) => [
            [`RNBASE_PARITY_REPORT_${index}`, path],
            [`RNBASE_PARITY_EXIT_${index}`, String(exits[index] ?? 0)],
          ]),
        ),
      },
    });
  }

  function failAssertion(original: string, name: string, errors: string[] = []) {
    const file = join(scratch, name);
    const report = JSON.parse(readFileSync(original, "utf8"));
    report.testResults[0].assertionResults[0] = {
      ...report.testResults[0].assertionResults[0],
      status: "failed",
      failureMessages: ["Expected 1 to be 2"],
    };
    report.testResults[0].status = "failed";
    report.numFailedTests = 1;
    report.success = false;
    report.rnbaseUi.exitCode = 1;
    report.rnbaseUi.vitestOutcome = { reason: "failed", errors };
    writeFileSync(file, JSON.stringify(report));
    return file;
  }

  const baselineFailure = failAssertion(referenceFirefox, "failed-reference-firefox.json");
  const withBaselineFailure = reports.with(4, baselineFailure);
  const generatedFailure = failAssertion(generatedFirefox, "failed-generated-firefox.json");
  const brokenBaseline = failAssertion(referenceFirefox, "broken-reference-firefox.json", [
    "Unhandled Vitest error: browser terminated",
  ]);
  const withOmission = reports.map((path, index) =>
    index === 1 || index === 4
      ? changePopulation(path, "omitted", ({ testResults }) =>
          testResults[0].assertionResults.pop(),
        )
      : path,
  );

  for (const [mode, invoke] of [
    ["live", live],
    ["replay", (paths: string[]) => replay(paths)],
  ] as const) {
    await t.test(`${mode} rejects the same deleted case in both reports`, () => {
      const result = invoke(withOmission, {});
      assert.equal(result.status, 1, result.stderr);
      const { problems } = JSON.parse(readFileSync(firefoxAudit, "utf8"));
      assert.equal(problems.length, 2);
      assert.match(problems[0], /^Upstream case population mismatch in generated browser report/);
      assert.match(problems[1], /^Upstream case population mismatch in reference browser report/);
    });

    await t.test(`${mode} accepts a complete assertion-only reference failure`, () => {
      const result = invoke(withBaselineFailure, { 4: 1 });
      assert.equal(result.status, 0, result.stderr);
      const audit = JSON.parse(readFileSync(firefoxAudit, "utf8"));
      assert.deepEqual(audit.problems, []);
      assert.equal(audit.cases.filter((test) => test.referenceBrowser === "failed").length, 1);
    });

    await t.test(`${mode} fails for a missing or broken reference`, () => {
      const missing = mode === "live" ? "" : join(scratch, "missing.json");
      const result = invoke(reports.with(4, missing), { 4: 1 });
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, /reference:browser report/);
      const broken = invoke(reports.with(4, brokenBaseline), { 4: 1 });
      assert.equal(broken.status, 1, broken.stderr);
      assert.match(broken.stderr, /Unhandled Vitest error: browser terminated/);
    });

    await t.test(`${mode} fails for a generated assertion failure`, () => {
      const result = invoke(withBaselineFailure.with(1, generatedFailure), { 1: 1, 4: 1 });
      assert.equal(result.status, 1, result.stderr);
      const audit = JSON.parse(readFileSync(firefoxAudit, "utf8"));
      assert.ok(audit.problems.some((problem) => problem.startsWith("browser: failed ")));
    });
  }

  await t.test("live rejects a process exit that disagrees with the reference report", () => {
    const result = live(withBaselineFailure, { 4: 0 });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Process exit 0 disagrees with reported exit 1/);
  });
});
