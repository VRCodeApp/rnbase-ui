const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const ts = require("typescript-js");
const {
  callName,
  findAll,
  generatedName,
  isTest,
  lineOf,
  readSource,
  suiteNames,
  testName,
  upstreamReact,
} = require("#upstream");

const helperDirectory = "test/describeGregorianAdapter";
const templates = ["testComputations", "testLocalization", "testFormats"];
const adapters = [
  { id: "date-fns", name: "TemporalAdapterDateFns", defaultTimezone: false },
  { id: "luxon", name: "TemporalAdapterLuxon", defaultTimezone: true },
].map((adapter) => ({
  ...adapter,
  entry: `internals/temporal-adapter-${adapter.id}`,
  path: `internals/temporal-adapter-${adapter.id}/${adapter.name}.test.ts`,
}));

function systemTimezoneEdits(source) {
  const env = findAll(
    source,
    (node) => ts.isPropertyAccessExpression(node) && callName(node) === "process.env.TZ",
  );
  if (env.length !== 5) throw new Error(`Review the timezone setup in ${source.fileName}`);
  // Jest copies process.env. Changing TZ must reach Node so Date and Intl observe it.
  return [
    [0, 0, 'const hostProcess = process.getBuiltinModule("node:process");\n'],
    ...env.map((node) => [node.getStart(source), node.end, "hostProcess.env.TZ"]),
  ];
}

const temporalBehaviorCases = Object.fromEntries(
  adapters.map(({ id, path, entry, name }) => [
    path,
    {
      importReplacements: {
        [`./${name}`]: `@rnbase-ui/react/${entry}`,
        "#test-utils": "./temporal-describeGregorianAdapter.jsx",
        vitest: "./temporal-jest.jsx",
        "../../../test/describeGregorianAdapter/describeGregorianAdapter.utils":
          "./temporal-describeGregorianAdapter.utils.jsx",
      },
      ...(id === "date-fns" ? { sourceEdits: systemTimezoneEdits } : {}),
    },
  ]),
);

function inapplicable(node, adapter) {
  const callee = node.expression;
  if (!ts.isCallExpression(callee) || !callName(callee.expression)?.endsWith(".skipIf")) return;
  const [condition] = callee.arguments;
  const not = (operand, name) =>
    ts.isPrefixUnaryExpression(operand) &&
    operand.operator === ts.SyntaxKind.ExclamationToken &&
    callName(operand.operand) === name;
  if (not(condition, "adapter.isTimezoneCompatible")) return;
  if (not(condition, "hasIntlWeekInfo")) {
    return "getWeekInfo" in Intl.Locale.prototype || "weekInfo" in Intl.Locale.prototype
      ? undefined
      : "The selected Node engine has no Intl.Locale week-info API.";
  }
  if (ts.isBinaryExpression(condition)) {
    const { left, operatorToken, right } = condition;
    if (
      operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken &&
      callName(left) === "adapterTZ.lib" &&
      ts.isStringLiteral(right) &&
      right.text === "dayjs"
    ) {
      return "Upstream runs this system-timezone case only for Day.js.";
    }
    if (
      operatorToken.kind === ts.SyntaxKind.BarBarToken &&
      not(left, "adapter.isTimezoneCompatible") &&
      ts.isBinaryExpression(right) &&
      callName(right.left) === "setDefaultTimezone" &&
      right.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken &&
      right.right.kind === ts.SyntaxKind.NullKeyword
    ) {
      return adapter.defaultTimezone
        ? undefined
        : "This upstream adapter has no default-zone setter.";
    }
  }
  throw new Error(`Review the upstream Gregorian test guard: ${callee.getText()}`);
}

function helperCases(source) {
  const cases = findAll(source, (node) => {
    if (!isTest(node)) return false;
    const callback = node.arguments[1];
    return ts.isArrowFunction(callback) || ts.isFunctionExpression(callback);
  });
  return cases.map((node) => {
    if (/(?:^|\.)(each|for)$/.test(callName(node.expression) ?? "")) {
      throw new Error(`Review a newly parameterized Gregorian case in ${source.fileName}`);
    }
    const title = testName(node);
    const line = lineOf(node, source);
    // The weeks and days suites have the same upstream heading and case names.
    // Include the source line in those Jest names to keep both identities auditable.
    const suffix =
      cases.filter((test) => testName(test) === title).length > 1 ? ` [upstream line ${line}]` : "";
    return { node, title, line, suffix };
  });
}

function temporalRows() {
  return adapters.flatMap((adapter) => {
    const file = `src/${adapter.path}`;
    const source = readSource(join(upstreamReact, file));
    const calls = findAll(
      source,
      (node) =>
        ts.isCallExpression(node) && callName(node.expression) === "describeGregorianAdapter",
    );
    if (calls.length !== 1)
      throw new Error(`Expected one Gregorian adapter registration in ${file}`);
    const [registration] = calls;
    return templates.flatMap((template) => {
      const helper = `${helperDirectory}/${template}.ts`;
      const definition = readSource(join(upstreamReact, helper));
      return helperCases(definition).map(({ node, title: helperTitle, line, suffix }) => {
        const title = [
          ...suiteNames(registration),
          "Gregorian adapter methods",
          adapter.id,
          helperTitle,
        ].join(" › ");
        const reason = inapplicable(node, adapter);
        return {
          file,
          line: lineOf(registration, source),
          title,
          family: adapter.entry,
          publicEntry: `@rnbase-ui/react/${adapter.entry}`,
          helper,
          helperLine: line,
          parameterRows: 1,
          ...(reason
            ? { status: "upstream-inapplicable", reason }
            : {
                status: "generated-behavior",
                nativeTitle: title + suffix,
                nativeFile: generatedName(adapter.path, "behavior"),
              }),
        };
      });
    });
  });
}

const helperImports = new Map([
  ["vitest", "./temporal-jest.jsx"],
  ["@mui/internal-test-utils/createDescribe", "./temporal-jest.jsx"],
  ...[...templates, "describeGregorianAdapter.utils"].map((name) => [
    `./${name}`,
    `./temporal-${name}.jsx`,
  ]),
]);

function rewriteTemporalHelper(source, isTemplate) {
  const edits = source.statements.filter(ts.isImportDeclaration).flatMap(({ moduleSpecifier }) => {
    const replacement = helperImports.get(moduleSpecifier.text);
    return replacement ? [[moduleSpecifier, JSON.stringify(replacement)]] : [];
  });
  if (isTemplate) {
    for (const { node, suffix } of helperCases(source)) {
      if (suffix) edits.push([node.arguments[0], JSON.stringify(node.arguments[0].text + suffix)]);
    }
  }
  let input = source.text;
  for (const [node, replacement] of edits.sort(([a], [b]) => b.pos - a.pos)) {
    input = input.slice(0, node.getStart(source)) + replacement + input.slice(node.end);
  }
  return input;
}

function generateTemporalSupport(directory, matchesFile) {
  if (!adapters.some(({ path }) => matchesFile(generatedName(path, "behavior")))) return;
  for (const name of [
    ...templates,
    "describeGregorianAdapter",
    "describeGregorianAdapter.utils",
    "addVitestMatchers",
  ]) {
    const path = name === "addVitestMatchers" ? "test" : helperDirectory;
    const source = readSource(join(upstreamReact, path, `${name}.ts`));
    const rewritten = rewriteTemporalHelper(source, templates.includes(name));
    const { outputText } = ts.transpileModule(rewritten, {
      fileName: source.fileName,
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    const prefixes = {
      describeGregorianAdapter: 'import "./temporal-addVitestMatchers.jsx";\n',
      testComputations: 'import { describe, it, test } from "./temporal-jest.jsx";\n',
    };
    writeFileSync(join(directory, `temporal-${name}.jsx`), (prefixes[name] ?? "") + outputText);
  }
  const shim = readSource(join(__dirname, "temporal-jest.jsx"));
  writeFileSync(join(directory, "temporal-jest.jsx"), shim.text);
}

module.exports = {
  generateTemporalSupport,
  inapplicable,
  rewriteTemporalHelper,
  temporalBehaviorCases,
  temporalRows,
};
