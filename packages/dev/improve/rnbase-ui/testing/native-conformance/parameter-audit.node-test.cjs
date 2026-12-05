const assert = require("node:assert/strict");
const { test } = require("node:test");
const { attachNativeResults, inventory, titlePattern } = require("#inventory");

void test("matches empty string parameters within the same test title segment", () => {
  const pattern = titlePattern('dialog › query="%s"');
  assert.match('dialog › query=""', pattern);
  assert.match('dialog › query="Ba"', pattern);
  assert.doesNotMatch('dialog › query="Ba › nested"', pattern);
  assert.doesNotMatch("items › count=", titlePattern("items › count=%d"));
});

void test("audits exact Slider and Menu parameter rows from the pinned declarations", () => {
  const { cases } = inventory();
  const targets = cases.filter(
    (row) =>
      row.exactNativeTitles &&
      ["slider-keyboard.native.test.tsx", "menu-popup-transition-state.native.test.tsx"].includes(
        row.nativeFile,
      ),
  );
  assert.deepEqual(
    targets.map(({ parameterRows }) => parameterRows).sort((left, right) => left - right),
    [8, 8, 8, 8, 8, 8, 8, 12, 16],
  );
  const suites = new Map();
  for (const row of targets) {
    assert.equal(row.nativeTitleVariants.length, row.parameterRows);
    const assertions = suites.get(row.nativeFile) ?? [];
    for (const fullTitle of row.nativeTitleVariants) {
      const parts = fullTitle.split(" › ");
      assertions.push({
        ancestorTitles: parts.slice(0, -1),
        title: parts.at(-1),
        fullName: parts.join(" "),
        status: "passed",
      });
    }
    suites.set(row.nativeFile, assertions);
  }

  function audit(changeSlider, changeMenu = (assertions) => assertions) {
    const testResults = Array.from(suites, ([name, assertions]) => ({
      name,
      assertionResults: (name.startsWith("slider") ? changeSlider : changeMenu)(assertions),
    }));
    const numPassedTests = testResults.reduce(
      (total, suite) => total + suite.assertionResults.length,
      0,
    );
    return attachNativeResults(
      { cases: structuredClone(targets) },
      { numPassedTests, numFailedTests: 0, numPendingTests: 0, testResults },
    ).jest;
  }

  const correct = audit((rows) => rows);
  assert.equal(correct.mappedRuns, 84);
  assert.equal(correct.mappingMismatches, 0);
  assert.equal(correct.unmatchedTests.length, 0);

  const removed = audit((rows) => rows.slice(1));
  assert.equal(removed.mappingMismatches, 1);

  const duplicated = audit((rows) => [...rows, { ...rows[0] }]);
  assert.equal(duplicated.mappingMismatches, 1);

  const substituted = audit((rows) => {
    const index = rows.findIndex(({ title }) => title.includes("horizontal-ltr"));
    assert.ok(index >= 0);
    return rows.with(index, {
      ...rows[index],
      title: rows[index].title.replace("horizontal-ltr", "diagonal-ltr"),
    });
  });
  assert.equal(substituted.mappingMismatches, 1);
  assert.equal(substituted.unmatchedTests.length, 1);
  assert.equal(substituted.passed, correct.passed);

  // Preserve the total while repeating one Menu row and losing another.
  const repeatedMenu = audit(
    (rows) => rows,
    (rows) => [...rows.slice(1), { ...rows[1] }],
  );
  assert.equal(repeatedMenu.mappingMismatches, 1);
  assert.equal(repeatedMenu.passed, correct.passed);
});

void test("opening-order variants must run in their assigned renderer suites", () => {
  const row = inventory().cases.find(
    ({ file, title }) =>
      file.endsWith("/useDismiss.test.tsx") && title.includes("respects opening order"),
  );
  assert.ok(row?.nativeFilesByTitle);
  const suites = new Map();
  for (const name of row.nativeTitleVariants) {
    const file = row.nativeFilesByTitle[name] ?? row.nativeFile;
    if (!suites.has(file)) suites.set(file, []);
    const parts = name.split(" › ");
    suites.get(file).push({
      ancestorTitles: parts.slice(0, -1),
      title: parts.at(-1),
      fullName: parts.join(" "),
      status: "passed",
    });
  }
  function check() {
    return attachNativeResults(
      { cases: [structuredClone(row)] },
      {
        numPassedTests: 10,
        numFailedTests: 0,
        numPendingTests: 0,
        testResults: [...suites].map(([name, assertionResults]) => ({ name, assertionResults })),
      },
    ).jest;
  }
  assert.equal(check().mappedRuns, 10);
  const [fabricFile] = Object.values(row.nativeFilesByTitle);
  const mouse = suites.get(fabricFile).pop();
  suites.get(row.nativeFile).push(mouse);
  const wrongSuite = check();
  assert.equal(wrongSuite.mappedRuns, 9);
  assert.equal(wrongSuite.mappingMismatches, 1);
  assert.equal(wrongSuite.unmatchedTests.length, 1);
});

void test("keeps registered upstream variants separate from adapted native executions", () => {
  const { cases } = inventory();
  const popover = cases.filter(
    ({ file, line }) => file?.endsWith("/PopoverRoot.test.tsx") && [1800, 1823].includes(line),
  );
  const markOthers = cases.find(
    ({ file, line }) => file?.endsWith("/markOthers.test.ts") && line === 116,
  );
  assert.equal(popover.length, 2);
  assert.ok(markOthers);
  for (const row of popover) {
    assert.equal(row.parameterRows, 3);
    assert.equal(row.nativeParameterRows, 2);
    assert.deepEqual(
      row.nativeTitleVariants,
      ["contained triggers", "detached triggers"].map((name) => row.title.replace("$name", name)),
    );
  }
  assert.equal(markOthers.parameterRows, 1);
  assert.equal(markOthers.nativeParameterRows, 2);
  assert.deepEqual(
    markOthers.nativeTitleVariants,
    ["first", "second"].map(
      (owner) =>
        `native modal sibling exposure › keeps the underlay hidden until the last modal closes (${owner} closes first)`,
    ),
  );
  const opaqueSlider = cases.find(
    ({ file, line }) => file?.endsWith("/SliderIndicator.test.tsx") && line === 25,
  );
  assert.equal(opaqueSlider?.parameterRows, 12);
  assert.equal(opaqueSlider.nativeTitleVariants.length, 12);
  assert.equal(opaqueSlider.nativeParameterRows, undefined);

  const rows = [...popover, markOthers];
  function assertion(fullTitle) {
    const parts = fullTitle.split(" › ");
    return {
      ancestorTitles: parts.slice(0, -1),
      title: parts.at(-1),
      fullName: parts.join(" "),
      status: "passed",
    };
  }
  function audit({ extraPopover = [], dropRelease = false } = {}) {
    const testResults = [
      {
        name: popover[0].nativeFile,
        assertionResults: [
          ...popover.flatMap(({ nativeTitleVariants }) => nativeTitleVariants),
          ...extraPopover,
        ].map(assertion),
      },
      {
        name: markOthers.nativeFile,
        assertionResults: markOthers.nativeTitleVariants.slice(dropRelease ? 1 : 0).map(assertion),
      },
    ];
    return attachNativeResults(
      { cases: structuredClone(rows) },
      {
        numPassedTests: testResults.reduce((sum, suite) => sum + suite.assertionResults.length, 0),
        numFailedTests: 0,
        numPendingTests: 0,
        testResults,
      },
    ).jest;
  }
  const correct = audit();
  assert.equal(correct.mappedRuns, 6);
  assert.equal(correct.mappingMismatches, 0);
  assert.equal(correct.unmatchedTests.length, 0);

  const skipped = audit({
    extraPopover: popover.map(({ title }) => title.replace("$name", "multiple detached triggers")),
  });
  assert.equal(skipped.mappedRuns, 6);
  assert.equal(skipped.unmatchedTests.length, 2);
  assert.equal(audit({ dropRelease: true }).mappingMismatches, 1);
});
