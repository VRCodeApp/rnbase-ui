const menuCases = ["Enter", "screen reader activation"].flatMap((activation) =>
  [1, 2, 3].map(
    (attempt) =>
      `announces the first action and exposes the filter input with ${activation} (${attempt})`,
  ),
);
const expectedCases = [
  ...[
    ...menuCases,
    "announces the first submenu action and its filter input in the navigation loop",
  ].map((title) => ({ file: "menu-filter.spec.ts", title })),
  { file: "radio.spec.ts", title: "announces a radio option's accessible name" },
];

function allSpecs(suites = []) {
  return suites.flatMap((suite) => [...suite.specs, ...allSpecs(suite.suites)]);
}

export function screenReaderEvidence(report) {
  const specs = allSpecs(report?.suites);
  const cases = expectedCases.map((expected) => {
    const matches = specs.filter(
      ({ file, title }) => file === expected.file && title === expected.title,
    );
    const tests = matches.flatMap((spec) => spec.tests);
    const attempts = tests.flatMap((test) => test.results.map(({ status }) => status));
    const [test] = tests;
    const passed =
      matches.length === 1 &&
      tests.length === 1 &&
      test.projectName === "chromium" &&
      test.expectedStatus === "passed" &&
      test.status === "expected" &&
      attempts.length === 1 &&
      attempts[0] === "passed";
    return {
      ...expected,
      matches: matches.length,
      status: test?.status ?? "missing",
      attempts,
      passed,
    };
  });
  const collectionOnly =
    report?.rnbaseUi?.collectionOnly === true || report?.config?.argv?.includes("--list") === true;
  const passed =
    !collectionOnly &&
    specs.length === cases.length &&
    report?.errors?.length === 0 &&
    cases.every((test) => test.passed);
  return { registered: specs.length, passed, cases };
}
