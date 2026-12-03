const assert = require("node:assert/strict");
const { test } = require("node:test");
const { attachNativeResults, inventory } = require("#inventory");

const localeSuite = "native-server-boundaries.native.test.tsx";
const sliderSuite = "slider-drag.native.test.tsx";
const localeDeclaration = "useFormatLocale › returns $name";
const localeTitles = [
  "returns en-US until hydrated without a locale",
  "returns the passed locale while hydrating",
];
const overlapTitle = "gives the last used thumb priority when measured thumb bounds overlap";

void test("preserves exact dedicated locale titles and registers the native Slider overlap separately", () => {
  const { cases } = inventory();
  const localeRows = cases.filter(
    (row) => row.file === "src/utils/useFormatLocale.test.tsx" && row.title === localeDeclaration,
  );
  assert.equal(localeRows.length, 1);
  const [locale] = localeRows;
  assert.equal(locale.line, 22);
  assert.equal(locale.status, "dedicated-partial");
  assert.equal(locale.coverageScope, "native-internal");
  assert.equal(locale.nativeFile, localeSuite);
  assert.equal(locale.parameterRows, 2);
  assert.equal(locale.exactNativeTitles, true);
  assert.deepEqual(
    locale.nativeTitleVariants,
    localeTitles.map((title) => `useFormatLocale › ${title}`),
  );

  const overlapRows = cases.filter(
    (row) =>
      row.nativeFile === sliderSuite && row.nativeTitle === `<Slider.Root /> › ${overlapTitle}`,
  );
  assert.equal(overlapRows.length, 1);
  const [overlap] = overlapRows;
  assert.equal(overlap.status, "native-contract");
  assert.equal(overlap.parameterRows, 1);

  function audit(titles) {
    const testResults = [
      {
        name: localeSuite,
        assertionResults: titles.map((title) => result("useFormatLocale", title)),
      },
      {
        name: sliderSuite,
        assertionResults: [result("<Slider.Root />", overlapTitle)],
      },
    ];
    return attachNativeResults(
      { cases: structuredClone([locale, overlap]) },
      { testResults, numPassedTests: 3, numFailedTests: 0, numPendingTests: 0 },
    ).jest;
  }

  const correct = audit(localeTitles);
  assert.equal(correct.mappedRuns, 2);
  assert.equal(correct.nativeContractRuns, 1);
  assert.equal(correct.mappingMismatches, 0);
  assert.equal(correct.duplicateMappings, 0);
  assert.deepEqual(correct.unmatchedTests, []);

  const substitution = audit([localeTitles[0], "returns another locale while hydrating"]);
  assert.equal(substitution.mappingMismatches, 1);
  assert.equal(substitution.unmatchedTests.length, 1);
  const duplicate = audit([localeTitles[0], localeTitles[0]]);
  assert.equal(duplicate.mappingMismatches, 1);
});

function result(suite, title) {
  return { ancestorTitles: [suite], title, fullName: `${suite} ${title}`, status: "passed" };
}

void test("maps all four pinned useClick phase declarations by exact title", () => {
  const nativeFile = "private-click-phases.native.test.tsx";
  const declarations = new Map([
    [122, "opens from the mousedown event path"],
    [132, "closes from the mousedown event path"],
    [142, "ignores the click event after mousedown when event is mousedown-only"],
    [184, "delays touch opening from the deferred mousedown event path"],
  ]);
  const cases = inventory().cases.filter(
    (row) =>
      row.file === "src/utils/popups/interactions/useClick.test.tsx" && declarations.has(row.line),
  );
  assert.equal(cases.length, declarations.size);
  for (const row of cases) {
    const title = `useClick › ${declarations.get(row.line)}`;
    assert.equal(row.title, title);
    assert.equal(row.status, "dedicated-partial");
    assert.equal(row.coverageScope, "native-internal");
    assert.equal(row.nativeFile, nativeFile);
    assert.equal(row.exactNativeTitles, true);
    assert.deepEqual(row.nativeTitleVariants, [title]);
    assert.match(row.remaining, /browser/i);
    assert.match(row.remaining, /physical device delivery/);
  }

  function audit(titles) {
    return attachNativeResults(
      { cases: structuredClone(cases) },
      {
        testResults: [
          { name: nativeFile, assertionResults: titles.map((title) => result("useClick", title)) },
        ],
        numPassedTests: titles.length,
        numFailedTests: 0,
        numPendingTests: 0,
      },
    ).jest;
  }

  const [first, second, third, fourth] = declarations.values();
  const correct = audit([first, second, third, fourth]);
  assert.equal(correct.mappedRuns, 4);
  assert.equal(correct.mappingMismatches, 0);
  assert.equal(correct.duplicateMappings, 0);
  assert.deepEqual(correct.unmatchedTests, []);
  assert.equal(audit([first, second, third]).mappingMismatches, 1);
  const renamed = audit([first, second, third, fourth + " (alternative)"]);
  assert.equal(renamed.mappingMismatches, 1);
  assert.equal(renamed.unmatchedTests.length, 1);
  assert.equal(audit([first, second, third, third]).mappingMismatches, 2);
});
