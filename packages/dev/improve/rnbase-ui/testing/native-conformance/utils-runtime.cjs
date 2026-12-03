const { execFileSync } = require("node:child_process");
const { writeFileSync } = require("node:fs");
const { join, posix } = require("node:path");
const ts = require("typescript-js");
const { attachNativeResults } = require("#inventory");
const { arrayLiteralOf, callName, findAll, isTest, lineOf, repo, testName } = require("#upstream");
const { adaptSource } = require("#utils-runtime-adapters");
const { open, replay } = require("#utils-runtime-coverage");

const prefix = "packages/utils/src/";
const manifest = require("@rnbase-ui/utils/package.json");

function pinnedSources() {
  const indexed = execFileSync("git", ["ls-files", "--stage", "--", repo], { encoding: "utf8" });
  const pin = /^160000 ([0-9a-f]+) 0\t/.exec(indexed)?.[1];
  if (!pin) throw new Error("The Base UI gitlink is missing from the workspace index");
  const files = execFileSync("git", ["ls-tree", "-r", "--name-only", pin, "--", prefix], {
    cwd: repo,
    encoding: "utf8",
  }).split("\n");
  const sources = files
    .filter((file) => /\.test\.tsx?$/.test(file))
    .map((file) => {
      const raw = execFileSync("git", ["show", `${pin}:${file}`], { cwd: repo, encoding: "utf8" });
      return {
        file: file.slice(prefix.length),
        source: ts.createSourceFile(file, raw, ts.ScriptTarget.Latest, true),
      };
    });
  if (!sources.length) throw new Error(`No utility runtime tests at ${pin}`);
  return { pin, sources };
}

function titleValue(node) {
  if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node)) return node.text;
  throw new Error(`Unsupported utility title value ${node.getText()}`);
}

function expandLabel(label, row) {
  if (ts.isObjectLiteralExpression(row)) {
    return label.replace(/\$(\w+)/g, (_value, name) => {
      const field = row.properties.find(
        (entry) => ts.isPropertyAssignment(entry) && entry.name.getText() === name,
      );
      if (!field) throw new Error(`No ${name} for utility title ${label}`);
      return titleValue(field.initializer);
    });
  }
  const fields = ts.isArrayLiteralExpression(row) ? row.elements : [row];
  let index = 0;
  return label.replace(/%s/g, () => {
    if (!fields[index]) throw new Error(`Missing parameter for utility title ${label}`);
    return titleValue(fields[index++]);
  });
}

function exactTitles(node, source) {
  const parts = [];
  for (let parent = node; parent; parent = parent.parent) {
    if (!ts.isCallExpression(parent)) continue;
    const name = callName(parent.expression) ?? "";
    if (parent !== node && !/^describe(?:\.|$)/.test(name)) continue;
    const label = titleValue(parent.arguments[0]);
    if (/\.(?:each|for)$/.test(name) && ts.isCallExpression(parent.expression)) {
      const table = arrayLiteralOf(parent.expression.arguments[0], source);
      if (!table) throw new Error(`Unsupported table for utility title ${label}`);
      parts.unshift(table.elements.map((row) => expandLabel(label, row)));
    } else {
      parts.unshift([label]);
    }
  }
  return parts.reduce(
    (titles, labels) =>
      titles.flatMap((title) => labels.map((label) => (title ? `${title} › ${label}` : label))),
    [""],
  );
}

function utilitySpecifier(file, specifier) {
  if (specifier.startsWith("@base-ui/utils/")) {
    return specifier.replace("@base-ui/utils/", "@rnbase-ui/utils/");
  }
  if (!specifier.startsWith(".")) return undefined;
  const path = posix.normalize(posix.join(posix.dirname(file), specifier));
  return `@rnbase-ui/utils/${path.startsWith("store/") ? "store" : path}`;
}

function convertSource(file, source) {
  const edits = [];
  const specifiers = new Set();
  for (const node of source.statements) {
    if (!ts.isImportDeclaration(node) || node.importClause?.isTypeOnly) continue;
    const specifier = node.moduleSpecifier.text;
    if (specifier === "vitest") {
      const imports = node.importClause?.namedBindings;
      if (!imports || !ts.isNamedImports(imports))
        throw new Error(`Unexpected Vitest import in ${file}`);
      const names = imports.elements.map((entry) =>
        entry.name.text === "vi" ? "jest as vi" : entry.getText(source),
      );
      edits.push([
        node.getStart(source),
        node.end,
        `import { ${names.join(", ")} } from "@jest/globals";`,
      ]);
      continue;
    }
    const target = utilitySpecifier(file, specifier);
    if (!target) continue;
    const entry = manifest.exports[`./${target.slice("@rnbase-ui/utils/".length)}`];
    if (!entry?.["react-native"]?.default) {
      throw new Error(`No native export for ${specifier} in utility fixture ${file}`);
    }
    specifiers.add(target);
    edits.push([
      node.moduleSpecifier.getStart(source),
      node.moduleSpecifier.end,
      JSON.stringify(target),
    ]);
  }
  if (!specifiers.size) throw new Error(`No installed utility subject in ${file}`);
  let text = source.text;
  for (const [start, end, replacement] of edits.reverse()) {
    text = text.slice(0, start) + replacement + text.slice(end);
  }
  text = adaptSource(file, text);
  return `import { assertNativeExports } from "#utils-runtime-resolver";\n${text}\nassertNativeExports(${JSON.stringify([...specifiers])});\n`;
}

function plan(directory) {
  const { pin, sources } = pinnedSources();
  const cases = [];
  for (const { file, source } of sources) {
    const native = replay.includes(file);
    const reason = open[file];
    if (native === Boolean(reason)) throw new Error(`Expected one utility disposition for ${file}`);
    const nativeFile = `utils--${file.replaceAll("/", "--").replace(/\.test\.tsx?$/, "")}.native.test.tsx`;
    const tests = findAll(source, isTest);
    const declarations = findAll(
      source,
      (node) =>
        ts.isCallExpression(node) &&
        /^(?:it|test)(?:\.|$)/.test(callName(node.expression) ?? "") &&
        node.arguments.length >= 2,
    );
    if (!tests.length || tests.length !== declarations.length) {
      throw new Error(`Unrecognized runtime test declaration in ${file}`);
    }
    for (const test of tests) {
      const titles = exactTitles(test, source);
      cases.push({
        file: `${prefix}${file}`,
        line: lineOf(test, source),
        title: testName(test),
        parameterRows: titles.length,
        originalTitles: titles,
        status: native ? "native" : "open",
        ...(native
          ? { nativeFile, nativeTitleVariants: titles, exactNativeTitles: true }
          : { reason }),
      });
    }
    if (native && directory)
      writeFileSync(join(directory, nativeFile), convertSource(file, source));
  }
  for (const file of [...replay, ...Object.keys(open)]) {
    if (!sources.some((source) => source.file === file))
      throw new Error(`Stale utility disposition for ${file}`);
  }
  return { upstreamCommit: pin, files: sources.length, cases };
}

function audit(report, results) {
  attachNativeResults(report, results);
  const {
    mappedRuns,
    passed,
    failed,
    pending,
    mappingMismatches,
    duplicateMappings,
    unmatchedTests,
  } = report.jest;
  if (
    !mappedRuns ||
    failed ||
    pending ||
    mappingMismatches ||
    duplicateMappings ||
    unmatchedTests.length ||
    passed !== mappedRuns ||
    results.testResults.some((suite) => suite.status === "failed" || suite.message)
  ) {
    const missing = report.cases
      .filter((row) => row.runMismatch)
      .map((row) => `${row.file}:${row.line}`);
    throw new Error(
      `Native utility audit failed: ${JSON.stringify(report.jest)}. Missing or extra rows: ${missing.join(", ")}`,
    );
  }
  const accounted = report.cases.reduce((count, row) => count + row.parameterRows, 0);
  console.log(
    `Native utility coverage: ${passed} executed of ${accounted} original rows in ${report.files} runtime suites.`,
  );
}

module.exports = { audit, plan };
