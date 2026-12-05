const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { attachNativeResults, inventory } = require("#inventory");

const results = JSON.parse(readFileSync(process.argv[2], "utf8"));
const report = attachNativeResults(inventory(), results);
const file = "src/drawer/virtual-keyboard-provider/DrawerVirtualKeyboardProvider.test.tsx";
const nativeFile = "drawer-keyboard.native.test.tsx";
const mapped = [654, 2008, 3140, 4304, 4349, 4400, 4455, 4495];
const adjacentBrowser = [707, 3195, 4261, 4538];
const adjacentPartial = new Map([
  [2082, 1],
  [4663, 7],
  [4764, 2],
]);
const expectedRuns = new Map([...mapped.map((line) => [line, 1]), ...adjacentPartial]);
const touched = new Set();
const rows = [...mapped, ...adjacentBrowser, ...adjacentPartial.keys()]
  .sort((left, right) => left - right)
  .map((line) => {
    const matches = report.cases.filter((row) => row.file === file && row.line === line);
    assert.equal(matches.length, 1, `${file}:${line}`);
    const [row] = matches;
    assert.equal(row.runMismatch, undefined, row.title);
    if (mapped.includes(line)) assert.equal(row.parameterRows, 1, row.title);
    const expected = expectedRuns.get(line);
    if (expected) {
      assert.equal(row.status, "dedicated-partial", row.title);
      assert.equal(row.nativeFile, nativeFile, row.title);
      assert.equal(row.nativeResults.length, expected, row.title);
      assert.ok(row.remaining, row.title);
      if (mapped.includes(line)) {
        assert.equal(row.nativeResults[0].fullName, row.nativeTitle.replaceAll(" › ", " "));
      }
      for (const result of row.nativeResults) {
        assert.equal(result.status, "passed", result.fullName);
        assert.ok(!touched.has(result.fullName), result.fullName);
        touched.add(result.fullName);
      }
    } else {
      assert.equal(row.status, "browser-only", row.title);
      assert.equal(row.nativeTitle, undefined, row.title);
      assert.ok(row.reason, row.title);
    }
    const { title, status, nativeTitle, nativeResults, reason, remaining } = row;
    return { line, title, status, nativeTitle, nativeResults, reason, remaining };
  });

const contracts = report.cases.filter(
  (row) =>
    row.status === "native-contract" &&
    row.nativeFile === nativeFile &&
    /nonpositive Android IME frame|no docked occlusion/.test(row.nativeTitle),
);
assert.equal(contracts.length, 2);
for (const row of contracts) {
  assert.equal(row.runMismatch, undefined, row.title);
  assert.equal(row.nativeResults.length, 1, row.title);
  assert.equal(row.nativeResults[0].status, "passed", row.title);
}
const partials = report.cases.filter(
  (row) => row.nativeFile === nativeFile && row.status === "dedicated-partial",
);
assert.equal(partials.length, 52);
assert.equal(
  partials.reduce((runs, row) => runs + row.parameterRows, 0),
  61,
);
for (const row of partials) {
  assert.equal(row.runMismatch, undefined, row.title);
  assert.equal(row.nativeResults.length, row.parameterRows, row.title);
  assert.ok(
    row.nativeResults.every((result) => result.status === "passed"),
    row.title,
  );
  assert.ok(row.remaining, row.title);
}
const deviceBacked = partials.filter((row) => row.deviceFixture);
assert.deepEqual(
  deviceBacked.map(({ line }) => line),
  [
    192, 310, 484, 569, 654, 747, 1745, 2008, 2082, 3140, 3839, 4304, 4349, 4400, 4455, 4495, 4663,
    4764,
  ],
);
assert.equal(report.jest.duplicateMappings, 0);
assert.deepEqual(
  report.jest.unmatchedTests.filter((test) => test.file === nativeFile),
  [],
);
assert.equal(report.jest.failed + report.jest.pending, 0);
process.stdout.write(
  `${JSON.stringify(
    {
      upstream: report.upstreamCommit,
      file,
      mapped: mapped.length,
      rows,
      partials: partials.map(
        ({ file, line, title, nativeTitle, parameterRows, remaining, deviceFixture }) => ({
          file,
          line,
          title,
          nativeTitle,
          parameterRows,
          remaining,
          ...(deviceFixture && { deviceFixture }),
        }),
      ),
      contracts: contracts.map(({ nativeTitle, nativeResults }) => ({
        nativeTitle,
        nativeResults,
      })),
    },
    null,
    2,
  )}\n`,
);
