const { join } = require("node:path");
const ts = require("typescript-js");
const { callName, findAll, isTest, readSource, testName, upstreamReact } = require("#upstream");

const file = "menu/popup/MenuPopupTransitionState.test.tsx";
const nativeFile = "menu-popup-transition-state.native.test.tsx";
const suite = "Menu popup transition state";
const caseTitle =
  "starts each opening once (controlled=$controlled, keepMounted=$keepMounted, defaultOpen=$defaultOpen, ancestorContainer=$ancestorContainer)";
const title = `${suite} › ${caseTitle}`;

function readTransitionRows(node) {
  const table = node.expression.arguments?.[0];
  const sourceRows = table?.expression?.expression;
  if (
    callName(node.expression) !== "it.each" ||
    !sourceRows ||
    !ts.isArrayLiteralExpression(sourceRows) ||
    table.expression.name?.text !== "flatMap" ||
    table.arguments.length !== 1 ||
    table.arguments[0].getText().replace(/\s/g, "") !==
      "(testCase)=>[{...testCase,ancestorContainer:false},{...testCase,ancestorContainer:true},]"
  ) {
    throw new Error(`Changed upstream Menu transition table: ${file}`);
  }

  return sourceRows.elements.flatMap((row) => {
    if (!ts.isObjectLiteralExpression(row)) throw new Error("Expected a Menu transition object");
    const properties = row.properties.map((property) => {
      if (!ts.isPropertyAssignment(property) || !ts.isIdentifier(property.name)) {
        throw new Error("Expected a Menu transition property assignment");
      }
      const value = property.initializer.kind;
      if (value !== ts.SyntaxKind.TrueKeyword && value !== ts.SyntaxKind.FalseKeyword) {
        throw new Error("Expected a Menu transition boolean");
      }
      return [property.name.text, value === ts.SyntaxKind.TrueKeyword];
    });
    if (properties.map(([key]) => key).join() !== "controlled,keepMounted,defaultOpen") {
      throw new Error("Changed Menu transition matrix axes");
    }
    const values = Object.fromEntries(properties);
    return [false, true].map((ancestorContainer) => ({ ...values, ancestorContainer }));
  });
}

function transitionRows() {
  const source = readSource(join(upstreamReact, "src", file));
  const matches = findAll(source, (node) => isTest(node) && testName(node) === title);
  if (matches.length !== 1) throw new Error(`Expected one Menu transition declaration: ${file}`);
  return readTransitionRows(matches[0]);
}

const dedicatedCases = {
  [file]: {
    [nativeFile]: [
      {
        title,
        parameterTitles(node) {
          return readTransitionRows(node).map(
            (row) => `${suite} › ${caseTitle.replace(/\$(\w+)/g, (_, key) => String(row[key]))}`,
          );
        },
      },
    ],
  },
};

const behaviorResiduals = [
  {
    file: `src/${file}`,
    title,
    remaining:
      "Native renderer coverage tracks committed state, measured positions, portal host placement, enter callbacks, and a close retained through the public unmount action. Browser CSS transitions, DOM animation completion and RAF paint timing remain browser-only. OS-composited animation and paint require device evidence.",
  },
];

module.exports = { behaviorResiduals, dedicatedCases, transitionRows };
