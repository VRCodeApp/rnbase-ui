const { join } = require("node:path");
const ts = require("typescript-js");
const { callName, findAll, readSource, upstreamReact } = require("#upstream");

const rootPath = "slider/root/SliderRoot.test.tsx";
const indicatorPath = "slider/indicator/SliderIndicator.test.tsx";
const compositePath = "internals/composite/composite.ts";

function variable(file, name) {
  const source = readSource(join(upstreamReact, "src", file));
  const declarations = findAll(
    source,
    (node) =>
      ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === name,
  );
  if (declarations.length !== 1) throw new Error(`Expected one ${name} table in ${file}`);
  return declarations[0].initializer;
}

function array(node, readValue) {
  if (!node || !ts.isArrayLiteralExpression(node)) throw new Error("Expected a Slider table array");
  return node.elements.map(readValue);
}

function string(node) {
  if (!ts.isStringLiteral(node)) throw new Error("Expected a Slider table string");
  return node.text;
}

function arrow(node) {
  const key = node.getText();
  if (!/^ARROW_(LEFT|RIGHT|UP|DOWN)$/.test(key)) throw new Error(`Unexpected Slider arrow ${key}`);
  return string(variable(compositePath, key));
}

const keyboardCases = array(variable(rootPath, "keyboardCases"), (row) => {
  if (!ts.isObjectLiteralExpression(row)) throw new Error("Expected a Slider keyboard row");
  const properties = Object.fromEntries(
    row.properties.map((property) => [property.name.getText(), property.initializer]),
  );
  return {
    direction: string(properties.direction),
    orientation: string(properties.orientation),
    decrementKeys: array(properties.decrementKeys, arrow),
    incrementKeys: array(properties.incrementKeys, arrow),
  };
});

function expansion(node, method, expectedBinding) {
  if (
    !ts.isCallExpression(node) ||
    !ts.isPropertyAccessExpression(node.expression) ||
    node.expression.name.text !== method ||
    node.arguments.length !== 1 ||
    !ts.isArrowFunction(node.arguments[0]) ||
    node.arguments[0].parameters[0]?.name.getText() !== expectedBinding
  ) {
    throw new Error(`Expected Slider indicator ${method} table for ${expectedBinding}`);
  }
  return { values: array(node.expression.expression, string), body: node.arguments[0].body };
}

const axes = expansion(variable(indicatorPath, "parityCases"), "flatMap", "axis");
const alignments = expansion(axes.body, "flatMap", "alignment");
const valueShapes = expansion(alignments.body, "map", "valueShape");
if (valueShapes.body.getText().replace(/\s/g, "") !== "({axis,alignment,valueShape})") {
  throw new Error("Expected Slider indicator table to retain all three axes");
}
const parityCases = axes.values.flatMap((axis) =>
  alignments.values.flatMap((alignment) =>
    valueShapes.values.map((valueShape) => ({ axis, alignment, valueShape })),
  ),
);

function assertParameterSources(node, expected) {
  const actual = [];
  for (let ancestor = node; ancestor; ancestor = ancestor.parent) {
    if (
      ts.isCallExpression(ancestor) &&
      callName(ancestor.expression)?.endsWith(".each") &&
      ts.isCallExpression(ancestor.expression)
    ) {
      actual.unshift(ancestor.expression.arguments[0]?.getText().replace(/\s/g, ""));
    }
  }
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `Changed upstream parameter sources for ${node.arguments[0].getText()}: ${actual.join(", ")}`,
    );
  }
}

module.exports = { assertParameterSources, indicatorPath, keyboardCases, parityCases, rootPath };
