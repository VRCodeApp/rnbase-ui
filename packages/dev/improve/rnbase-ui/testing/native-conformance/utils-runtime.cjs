const { execFileSync } = require("node:child_process");
const { writeFileSync } = require("node:fs");
const { join, posix } = require("node:path");
const ts = require("typescript-js");
const { attachNativeResults } = require("#inventory");
const { arrayLiteralOf, callName, findAll, isTest, lineOf, repo, testName } = require("#upstream");
const { adaptSource } = require("#utils-runtime-adapters");
const { exceptions, open, replay } = require("#utils-runtime-coverage");

const prefix = "packages/utils/src/";
const manifest = require("@rnbase-ui/utils/package.json");

function pinnedSources() {
  const indexed = execFileSync("git", ["ls-files", "--stage", "--", repo], {
    cwd: __dirname,
    encoding: "utf8",
  });
  const pin = /^160000 ([0-9a-f]+) 0\t/.exec(indexed)?.[1];
  if (!pin) throw new Error("The Base UI gitlink is missing from the workspace index");
  const files = execFileSync("git", ["ls-tree", "-r", "--name-only", pin, "--", prefix], {
    cwd: repo,
    encoding: "utf8",
  })
    .split("\n")
    .filter((file) => /\.test\.tsx?$/.test(file));
  if (!files.length) throw new Error(`No utility runtime tests at ${pin}`);

  const blobs = execFileSync("git", ["cat-file", "--batch"], {
    cwd: repo,
    input: files.map((file) => `${pin}:${file}\n`).join(""),
  });
  let offset = 0;
  const sources = files.map((file) => {
    const newline = blobs.indexOf(10, offset);
    const header = /^\w+ blob (\d+)$/.exec(blobs.toString("ascii", offset, newline));
    if (!header) throw new Error(`Cannot read pinned utility source ${pin}:${file}`);
    const start = newline + 1;
    offset = start + Number(header[1]);
    if (blobs[offset] !== 10) throw new Error(`Incomplete source for ${pin}:${file}`);
    const raw = blobs.toString("utf8", start, offset);
    offset += 1;
    return {
      file: file.slice(prefix.length),
      source: ts.createSourceFile(file, raw, ts.ScriptTarget.Latest, true),
    };
  });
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

function convertSource(file, source, omittedTests) {
  const edits = omittedTests.map((node) => [node.getStart(source), node.end, ""]);
  const specifiers = new Set();
  function nativeSpecifier(specifier) {
    const target = utilitySpecifier(file, specifier);
    if (!target) return undefined;
    const entry = manifest.exports[`./${target.slice("@rnbase-ui/utils/".length)}`];
    if (!entry?.["react-native"]?.default) {
      throw new Error(`No native export for ${specifier} in utility fixture ${file}`);
    }
    specifiers.add(target);
    return target;
  }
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
    if (
      specifier === "./testUtils" &&
      ["hydration.test.tsx", "visuallyHidden.test.tsx"].includes(file)
    ) {
      edits.push([node.getStart(source), node.end, ""]);
      continue;
    }
    const target = nativeSpecifier(specifier);
    if (!target) continue;
    edits.push([
      node.moduleSpecifier.getStart(source),
      node.moduleSpecifier.end,
      JSON.stringify(target),
    ]);
  }
  for (const node of findAll(source, ts.isCallExpression)) {
    if (omittedTests.some((test) => test.pos <= node.pos && test.end >= node.end)) continue;
    if (
      node.expression.kind !== ts.SyntaxKind.ImportKeyword &&
      !["vi.mock", "vi.doMock", "vi.doUnmock"].includes(callName(node.expression))
    )
      continue;
    const argument = node.arguments[0];
    if (!argument || !ts.isStringLiteralLike(argument)) continue;
    const target = nativeSpecifier(argument.text);
    if (target) edits.push([argument.getStart(source), argument.end, JSON.stringify(target)]);
  }
  if (!specifiers.size) throw new Error(`No installed utility subject in ${file}`);
  let text = source.text;
  for (const [start, end, replacement] of edits.sort(([left], [right]) => right - left)) {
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
    const fileExceptions = new Map(Object.entries(exceptions[file] ?? {}));
    const omittedTests = [];
    for (const test of tests) {
      const titles = exactTitles(test, source);
      if (!titles.length) throw new Error(`No title rows for ${file}:${lineOf(test, source)}`);
      const dispositions = titles.map((title) => {
        const exception = fileExceptions.get(title);
        fileExceptions.delete(title);
        const openReason = reason ?? exception?.open;
        return {
          status: openReason ? "open" : exception?.partial ? "partial" : "native",
          reason: openReason ?? exception?.partial,
          platformEvidence: exception?.platformEvidence,
        };
      });
      const [disposition] = dispositions;
      const mismatchedRow = dispositions.findIndex(
        (row) =>
          row.status !== disposition.status ||
          row.reason !== disposition.reason ||
          row.platformEvidence !== disposition.platformEvidence,
      );
      if (mismatchedRow !== -1) {
        throw new Error(
          `Different utility dispositions in one declaration in ${file}: ${titles[0]} and ${titles[mismatchedRow]}`,
        );
      }
      const { status, reason: caseReason } = disposition;
      if (status === "open") omittedTests.push(test);
      cases.push({
        file: `${prefix}${file}`,
        line: lineOf(test, source),
        title: testName(test),
        parameterRows: titles.length,
        originalTitles: titles,
        status,
        ...(status !== "open" && {
          nativeFile,
          nativeTitleVariants: titles,
          exactNativeTitles: true,
        }),
        ...(caseReason && { reason: caseReason }),
        ...(disposition.platformEvidence && { platformEvidence: disposition.platformEvidence }),
      });
    }
    if (fileExceptions.size) {
      throw new Error(
        `Stale original utility titles in ${file}: ${[...fileExceptions.keys()].join(", ")}`,
      );
    }
    if (native && directory)
      writeFileSync(join(directory, nativeFile), convertSource(file, source, omittedTests));
  }
  for (const file of [...replay, ...Object.keys(open), ...Object.keys(exceptions)]) {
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
  const partial = report.cases
    .filter((row) => row.status === "partial")
    .reduce((count, row) => count + row.parameterRows, 0);
  console.log(
    `Native utility coverage: ${passed} executed of ${accounted} original rows in ${report.files} runtime suites (${partial} partial, ${accounted - passed} open).`,
  );
}

module.exports = { audit, plan };
