const { readFileSync, readdirSync } = require("node:fs");
const { join, relative } = require("node:path");
const ts = require("typescript-js");

const repo = join(__dirname, "../../../../../../repos/com/github/mui/base-ui");
const upstreamReact = join(repo, "packages/react");
const sharedHelpers = [
  "detachedTriggersConformanceTests",
  "dialogRootSharedTests",
  "filterablePopupConformanceTests",
  "hiddenInputSizeTests",
  "hiddenInputTypeTests",
  "popupConformanceTests",
  "popupFocusPropsTests",
  "popupListConformanceTests",
  "positionerConformanceTests",
  "viewportConformanceTests",
];

function readSource(file) {
  return ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
}

function testFiles(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.test\.[jt]sx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
}

function findAll(node, predicate) {
  const matches = [];
  function visit(child) {
    if (predicate(child)) {
      matches.push(child);
    }
    child.forEachChild(visit);
  }
  visit(node);
  return matches;
}

function callName(expression) {
  if (ts.isCallExpression(expression)) {
    return callName(expression.expression);
  }
  if (ts.isPropertyAccessExpression(expression)) {
    return `${callName(expression.expression)}.${expression.name.text}`;
  }
  return ts.isIdentifier(expression) ? expression.text : undefined;
}

function caseTitle(node) {
  const title = node.arguments[0];
  if (ts.isStringLiteralLike(title)) return title.text;
  if (!ts.isTemplateExpression(title)) return undefined;
  const parameters = new Set();
  let sharedHelper = false;
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isFunctionDeclaration(parent) && sharedHelpers.includes(parent.name?.text)) {
      sharedHelper = true;
    }
    if (
      !ts.isCallExpression(parent) ||
      !/^describe\.(each|for)$/.test(callName(parent.expression) ?? "")
    )
      continue;
    const callback = parent.arguments[1];
    if (!callback || !ts.isFunctionLike(callback)) continue;
    for (const { name } of callback.parameters) {
      if (!ts.isObjectBindingPattern(name)) continue;
      for (const field of name.elements) {
        if (ts.isIdentifier(field.name)) parameters.add(field.name.text);
      }
    }
  }
  let text = title.head.text;
  for (const span of title.templateSpans) {
    if (sharedHelper && ts.isConditionalExpression(span.expression)) {
      const { condition, whenTrue, whenFalse } = span.expression;
      if (
        !ts.isIdentifier(condition) ||
        !ts.isStringLiteralLike(whenTrue) ||
        !ts.isStringLiteralLike(whenFalse)
      )
        return undefined;
      text += `$${condition.text}${span.literal.text}`;
      continue;
    }
    if (
      !ts.isIdentifier(span.expression) ||
      (!sharedHelper && !parameters.has(span.expression.text))
    )
      return undefined;
    text += `$${span.expression.text}${span.literal.text}`;
  }
  return text;
}

function isTest(node) {
  return (
    ts.isCallExpression(node) &&
    /^(?:it|test)(?:\.|$)/.test(callName(node.expression) ?? "") &&
    node.arguments.length >= 2 &&
    caseTitle(node) !== undefined
  );
}

function isWebEnvironmentGuard(expression) {
  if (!expression) return false;
  if (ts.isIdentifier(expression)) return expression.text === "isJSDOM";
  return (
    ts.isPrefixUnaryExpression(expression) &&
    expression.operator === ts.SyntaxKind.ExclamationToken &&
    ts.isIdentifier(expression.operand) &&
    expression.operand.text === "isJSDOM"
  );
}

function nativeConditionalBranch(node) {
  if (!ts.isConditionalExpression(node) || !isWebEnvironmentGuard(node.condition)) return undefined;
  return ts.isIdentifier(node.condition) ? node.whenFalse : node.whenTrue;
}

function arrayLiteralOf(value, source, options = {}, seen = new Set()) {
  if (!value) return undefined;
  if (ts.isArrayLiteralExpression(value)) return value;
  const branch = options.lowerBrowserGuards ? nativeConditionalBranch(value) : undefined;
  if (branch) return arrayLiteralOf(branch, source, options, seen);
  if (
    ts.isAsExpression(value) ||
    ts.isSatisfiesExpression(value) ||
    ts.isParenthesizedExpression(value)
  )
    return arrayLiteralOf(value.expression, source, options, seen);
  if (
    options.allowMapped &&
    ts.isCallExpression(value) &&
    ts.isPropertyAccessExpression(value.expression) &&
    value.expression.name.text === "map" &&
    value.arguments.length === 1 &&
    ts.isFunctionLike(value.arguments[0])
  ) {
    return arrayLiteralOf(value.expression.expression, source, options, seen);
  }
  if (!ts.isIdentifier(value) || seen.has(value.text)) return undefined;
  seen.add(value.text);
  const declarations = findAll(
    source,
    (node) =>
      ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === value.text,
  );
  if (declarations.length === 1)
    return arrayLiteralOf(declarations[0].initializer, source, options, seen);
  return undefined;
}

function suiteNames(node) {
  const names = [];
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (
      !ts.isCallExpression(parent) ||
      !/^describe(?:\.|$)/.test(callName(parent.expression) ?? "")
    )
      continue;
    const title = parent.arguments.length ? caseTitle(parent) : undefined;
    if (title !== undefined) names.unshift(title);
  }
  return names;
}

function testName(node) {
  return [...suiteNames(node), caseTitle(node)].join(" › ");
}

function fixtureName(node, source) {
  const element = node.arguments[0];
  if (ts.isJsxSelfClosingElement(element)) {
    return element.tagName.getText(source);
  }
  if (ts.isJsxElement(element)) {
    return element.openingElement.tagName.getText(source);
  }
  return element.getText(source);
}

function conformanceCalls(source) {
  return findAll(source, (node) => {
    if (!ts.isCallExpression(node)) return false;
    const name = callName(node.expression);
    if (name === "describeConformance") return true;
    return (
      name === "describeConformance.skip" &&
      source.fileName.endsWith("/navigation-menu/content/NavigationMenuContent.test.tsx") &&
      fixtureName(node, source) === "NavigationMenu.Content"
    );
  });
}

function conformanceOptions(node) {
  const callback = node.arguments[1];
  if (!callback || !ts.isArrowFunction(callback)) {
    throw new Error(`Unrecognized conformance options: ${node.getText()}`);
  }
  const body = ts.isParenthesizedExpression(callback.body)
    ? callback.body.expression
    : callback.body;
  if (!ts.isObjectLiteralExpression(body)) {
    throw new Error(`Unrecognized conformance options: ${node.getText()}`);
  }
  const options = Object.fromEntries(body.properties.map((prop) => [prop.name.getText(), prop]));
  return {
    render: options.render,
    refKind: options.refInstanceof?.initializer?.getText().split(".").at(-1),
    button: options.button?.initializer?.kind === ts.SyntaxKind.TrueKeyword,
    renderTag: options.testRenderPropWith?.initializer?.text ?? "div",
    wrappingAllowed: options.wrappingAllowed?.initializer?.kind !== ts.SyntaxKind.FalseKeyword,
  };
}

function literalLabel(node) {
  if (node && ts.isStringLiteralLike(node)) return node.text;
  if (node && ts.isArrayLiteralExpression(node) && node.elements.every(ts.isStringLiteralLike)) {
    return `[${node.elements.map((value) => JSON.stringify(value.text)).join(", ")}]`;
  }
  const text = node?.getText();
  if (text && /^(null|undefined|-?\d+(\.\d+)?)$/.test(text)) return text;
  throw new Error(`Review the native conformance parameter label ${text}`);
}

// Derive each expected Jest label from the pinned literal table. A renamed, repeated, or
// missing row must be visible to the inventory audit even when the run count is unchanged.
function exactParameterTitles(node, title, source) {
  if (callName(node.expression) !== "it.each") return undefined;
  const table = arrayLiteralOf(node.expression.arguments[0], source);
  if (!table) throw new Error(`Review the native conformance parameter table for ${title}`);
  return table.elements.map((row) => {
    if (ts.isArrayLiteralExpression(row)) {
      return title.replace("%s", () => literalLabel(row.elements[0]));
    }
    return title.replace(/\$([\w.]+)/g, (_placeholder, key) => {
      const value = key.split(".").reduce((object, property) => {
        if (!object || !ts.isObjectLiteralExpression(object)) return undefined;
        return object.properties.find((entry) => entry.name?.getText() === property)?.initializer;
      }, row);
      return literalLabel(value);
    });
  });
}

function lineOf(node, source) {
  return source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
}

function upstreamPath(file) {
  return relative(upstreamReact, file);
}

function generatedName(path, kind) {
  return `${kind}--${path.replaceAll("/", "--").replace(/\.test\.[jt]sx?$/, "")}.native.test.jsx`;
}

module.exports = {
  arrayLiteralOf,
  callName,
  conformanceCalls,
  conformanceOptions,
  exactParameterTitles,
  findAll,
  fixtureName,
  generatedName,
  isTest,
  isWebEnvironmentGuard,
  lineOf,
  nativeConditionalBranch,
  readSource,
  repo,
  sharedHelpers,
  suiteNames,
  testFiles,
  testName,
  upstreamPath,
  upstreamReact,
};
