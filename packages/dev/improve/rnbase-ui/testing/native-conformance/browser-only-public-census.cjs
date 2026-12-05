#!/usr/bin/env node
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { findAll, isTest, lineOf, readSource, upstreamReact } = require("#upstream");

const [reportPath] = process.argv.slice(2);
assert.ok(reportPath, "Pass the JSON report from __inventory.cjs.");
const report = JSON.parse(readFileSync(reportPath, "utf8"));
assert.equal(report.upstreamCommit, "ecd391a1e65ed44f4dc837ae8d5ddba03fb08601");

const browserRows = report.cases.filter(({ status }) => status === "browser-only");
const excluded = { privateUtility: 0, infrastructure: 0, assignedCombobox: 0 };
const groups = new Map();
for (const row of browserRows) {
  if (row.coverageScope === "test-infrastructure" || !row.file.startsWith("src/")) {
    excluded.infrastructure++;
    continue;
  }
  if (/^(src\/(internals|utils)\/|src\/number-field\/utils\/)/.test(row.file)) {
    excluded.privateUtility++;
    continue;
  }
  if (
    row.file.startsWith("src/combobox/") &&
    /\b(?:mouse.?down|IME|composition)\b/i.test(row.title)
  ) {
    excluded.assignedCombobox++;
    continue;
  }
  const file = row.helper ?? row.file;
  const line = row.helperLine ?? row.line;
  const id = `${file}:${line}`;
  if (!groups.has(id)) {
    const source = readSource(join(upstreamReact, file));
    const tests = findAll(source, (node) => isTest(node) && lineOf(node, source) === line);
    assert.equal(tests.length, 1, `Expected one pinned declaration at ${id}`);
    const [test] = tests;
    groups.set(id, { file, line, original: test.getText(source), registrations: [] });
  }
  groups.get(id).registrations.push({
    file: row.file,
    line: row.line,
    title: row.title,
    parameterRows: row.parameterRows,
    reason: row.reason,
  });
}

const sourceGroups = [...groups.values()].sort(
  (a, b) => a.file.localeCompare(b.file) || a.line - b.line,
);
const registrations = sourceGroups.flatMap((group) => group.registrations);
assert.ok(registrations.every(({ parameterRows }) => Number.isInteger(parameterRows)));
const parameterRows = registrations.reduce((sum, row) => sum + row.parameterRows, 0);
const byFamily = Object.fromEntries(
  [...new Set(registrations.map(({ file }) => file.split("/")[1]))]
    .sort((a, b) => a.localeCompare(b))
    .map((family) => [
      family,
      registrations.filter(({ file }) => file.split("/")[1] === family).length,
    ]),
);
process.stdout.write(
  JSON.stringify(
    {
      upstreamCommit: report.upstreamCommit,
      browserOnlyRows: browserRows.length,
      excluded,
      publicSourceGroups: sourceGroups.length,
      publicRegistrations: registrations.length,
      publicParameterRows: parameterRows,
      byFamily,
      sourceGroups,
    },
    null,
    2,
  ) + "\n",
);
