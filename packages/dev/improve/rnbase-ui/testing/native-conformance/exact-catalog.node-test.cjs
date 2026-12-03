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
