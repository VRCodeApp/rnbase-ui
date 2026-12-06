const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  browserClassMembershipCoverage,
  classMembershipCoverage,
  inventory,
} = require("#inventory");

void test("counts exact Fabric class memberships as a subset of partial declarations", () => {
  const report = inventory();
  const reviewed = report.cases.filter((row) => row.classMembershipAssertions !== undefined);
  const suites = new Map();
  for (const { nativeFile, nativeTitle } of reviewed) {
    const parts = nativeTitle.split(" › ");
    const result = { ancestorTitles: parts.slice(0, -1), title: parts.at(-1), status: "passed" };
    if (!suites.has(nativeFile)) suites.set(nativeFile, []);
    suites.get(nativeFile).push(result);
  }
  const testResults = [...suites].map(([name, assertionResults]) => ({ name, assertionResults }));
  const pending = { ancestorTitles: [], title: "unrelated API assertion", status: "pending" };
  testResults[0].assertionResults.push(pending);
  const rows = [...reviewed, { status: "generated-api-partial", remaining: reviewed[0].remaining }];
  assert.deepEqual(classMembershipCoverage(rows, { testResults }), {
    browserClassOnly: { declarations: 681, membershipAssertions: 1145 },
    upstreamSkippedAdapted: { declarations: 3, membershipAssertions: 5 },
  });
  assert.equal(reviewed.filter((row) => row.coverageScope === "native-internal").length, 3);
  for (const { file, line, fixture } of reviewed.filter(
    (row) => row.upstreamRegistration === "skipped",
  )) {
    assert.equal(file, "src/navigation-menu/content/NavigationMenuContent.test.tsx");
    assert.equal(line, 9);
    assert.equal(fixture, "NavigationMenu.Content");
  }

  const [first, ...others] = testResults;
  const [one, ...rest] = first.assertionResults;
  function audit(assertionResults) {
    return classMembershipCoverage(rows, {
      testResults: [{ ...first, assertionResults }, ...others],
    });
  }
  assert.throws(() => audit(rest), /Missing Fabric class membership result/);
  assert.throws(() => audit([one, one, ...rest]), /Expected exactly one passing/);
  assert.throws(
    () => audit([{ ...one, status: "failed" }, ...rest]),
    /Expected exactly one passing/,
  );
  assert.throws(
    () => audit([one, ...rest, { ...pending, status: "passed" }]),
    /Expected exactly one passing/,
  );
  const wrongSuite = [{ ...first, name: "unrelated.native.test.jsx" }, ...others];
  assert.throws(
    () => classMembershipCoverage(rows, { testResults: wrongSuite }),
    /Expected exactly one passing/,
  );

  const wrongSkip = reviewed.map((row) => ({ ...row, upstreamRegistration: undefined }));
  assert.throws(() => classMembershipCoverage(wrongSkip, { testResults }), /Unreviewed skipped/);
});

void test("matches repeated browser titles by source file, outcome and registration count", () => {
  const title = "Base UI component API › prop: render › merge";
  const row = { file: "src/parts.test.tsx", title, classMembershipAssertions: 2 };
  const rows = [
    row,
    row,
    { ...row, file: "src/skipped.test.tsx", upstreamRegistration: "skipped" },
  ];
  const test = {
    ancestorTitles: ["Base UI component API", "prop: render"],
    title: "merge",
    status: "passed",
  };
  const passed = { name: "/packages/react/src/parts.test.tsx", assertionResults: [test, test] };
  const skipped = {
    name: "/packages/react/src/skipped.test.tsx",
    assertionResults: [{ ...test, status: "skipped" }],
  };
  const clean = { reason: "passed", errors: [], firstAttemptFailures: [] };
  function audit(suites, outcome = clean) {
    return browserClassMembershipCoverage(rows, { success: true, testResults: suites }, outcome);
  }
  assert.deepEqual(audit([passed, skipped]), { passed: 2, skipped: 1, membershipAssertions: 4 });
  assert.throws(() => audit([{ ...passed, assertionResults: [test] }, skipped]), /Missing browser/);
  assert.throws(
    () => audit([passed, { ...skipped, assertionResults: [test] }]),
    /Unexpected browser/,
  );
  assert.throws(() => audit([passed, skipped, passed]), /Duplicate browser/);
  assert.throws(
    () => audit([passed, skipped], { ...clean, errors: ["uncaught"] }),
    /environment errors/,
  );
});
