const assert = require("node:assert/strict");
const { join } = require("node:path");
const { test } = require("node:test");
const ts = require("typescript-js");
const { selectedNames } = require("#behavior-planning");
const { behaviorCases } = require("#selection-utilities");
const { inapplicable, rewriteTemporalHelper } = require("#temporal-cases");
const { findAll, isTest, readSource, testName, upstreamReact } = require("#upstream");

function parse(file, text) {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
}

function reformat(source) {
  const formatted = ts.transform(source, [
    (context) => {
      const visit = (node) =>
        ts.isStringLiteral(node)
          ? ts.factory.createStringLiteral(node.text)
          : ts.visitEachChild(node, visit, context);
      return (node) => ts.visitNode(node, visit);
    },
  ]);
  try {
    return ts.createPrinter({ removeComments: true }).printFile(formatted.transformed[0]);
  } finally {
    formatted.dispose();
  }
}

function applyEdits(source, path, selection) {
  const cases = findAll(source, isTest);
  const selected = new Set(selectedNames(cases, selection, source));
  const wanted = new Set(cases.filter((node) => selected.has(testName(node))));
  const edits = selection.sourceEdits(source, path, wanted);
  assert.ok(edits.length);
  let text = source.text;
  for (const [start, end, replacement] of edits.sort(([a], [b]) => b - a)) {
    text = text.slice(0, start) + replacement + text.slice(end);
  }
  return reformat(parse(path, text));
}

for (const [path, selection] of Object.entries(behaviorCases)) {
  if (!selection.sourceEdits) continue;
  void test(`adapts ${path} after changing whitespace and literal quotes`, () => {
    const source = readSource(join(upstreamReact, "src", path));
    const formatted = reformat(source);
    assert.notEqual(formatted, source.text);
    assert.equal(
      applyEdits(parse(path, formatted), path, selection),
      applyEdits(source, path, selection),
    );
  });
}

void test("adapts Gregorian imports and guards from syntax without rewriting matching data strings", () => {
  const source = parse(
    "helper.ts",
    `
    import { expect } from "vitest";
    import { testFormats } from "./testFormats";
    const data = 'vitest';
    test.skipIf( adapterTZ.lib !== "dayjs" )("only in dayjs", () => {});
    it.skipIf(!adapter.isTimezoneCompatible || setDefaultTimezone == null)("default zone", () => {});
  `,
  );
  const rewritten = parse("helper.ts", rewriteTemporalHelper(source, true));
  assert.deepEqual(
    rewritten.statements
      .filter(ts.isImportDeclaration)
      .map((statement) => statement.moduleSpecifier.text),
    ["./temporal-jest.jsx", "./temporal-testFormats.jsx"],
  );
  assert.equal(rewritten.statements[2].declarationList.declarations[0].initializer.text, "vitest");
  const guarded = findAll(rewritten, isTest);
  assert.deepEqual(
    guarded.map((node) => inapplicable(node, { defaultTimezone: false })),
    [
      "Upstream runs this system-timezone case only for Day.js.",
      "This upstream adapter has no default-zone setter.",
    ],
  );
  assert.equal(inapplicable(guarded[1], { defaultTimezone: true }), undefined);
});
