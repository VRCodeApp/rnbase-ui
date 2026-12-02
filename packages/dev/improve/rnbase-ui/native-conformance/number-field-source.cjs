const ts = require("typescript-js");
const { callName, findAll } = require("#upstream");

function replace(node, text) {
  return [node.getStart(), node.getEnd(), text];
}

function previousStatement(statement) {
  const statements = statement.parent.statements;
  return statements?.[statements.indexOf(statement) - 1];
}

function isCall(node, name) {
  return node && ts.isCallExpression(node) && callName(node.expression) === name;
}

function editExpressions(test) {
  const edits = [];
  const handled = new Set();

  for (const node of findAll(test, ts.isCallExpression)) {
    if (
      !isCall(node, "user.keyboard") ||
      node.arguments.length !== 1 ||
      !ts.isAwaitExpression(node.parent)
    )
      continue;
    const [keys] = node.arguments;
    const preceding = previousStatement(node.parent.parent);
    const selection = preceding && ts.isExpressionStatement(preceding) && preceding.expression;
    if (isCall(selection, "input.setSelectionRange")) {
      const [start, end] = selection.arguments;
      edits.push(
        replace(preceding, ""),
        replace(
          node,
          `editNativeNumberFieldText(input, ${start.getText()}, ${end.getText()}, ${keys.getText()})`,
        ),
      );
      handled.add(node);
    } else if (ts.isStringLiteral(keys) && keys.text === "{ArrowUp}") {
      edits.push(replace(node, 'nativeKeyPress(input, { key: "ArrowUp" })'));
      handled.add(node);
    }
  }

  return { edits, handled };
}

function formValueEdits(test) {
  const edits = [];
  for (const node of findAll(test, ts.isCallExpression)) {
    if (!isCall(node, "expect") || !isCall(node.arguments[0], "document.querySelector")) continue;
    const [selector] = node.arguments[0].arguments;
    const name =
      ts.isStringLiteral(selector) && /^input\[name="([^"]+)"\]$/.exec(selector.text)?.[1];
    const assertion = node.parent.parent;
    if (!name || !isCall(assertion, "expect.toHaveValue")) continue;
    edits.push(
      replace(
        assertion,
        `expect(await numberFieldForm.value(${JSON.stringify(name)})).toBe(${assertion.arguments[0].getText()})`,
      ),
    );
  }
  if (!edits.length) return edits;
  const render = findAll(test, ts.isCallExpression).find((node) => isCall(node, "render"));
  if (!render || render.arguments.length !== 1)
    throw new Error(`Expected a NumberField render in ${test.getText()}`);
  const setup = test.arguments[1].body.getStart() + 1;
  const [element] = render.arguments;
  return [
    [setup, setup, "\nconst numberFieldForm = createNumberFieldForm();"],
    [element.getStart(), element.getStart(), "numberFieldForm.wrap("],
    [element.getEnd(), element.getEnd(), ")"],
    ...edits,
  ];
}

function numberFieldSelectionEdits(source, cases) {
  const edits = [];
  const handled = new Set();
  for (const test of cases) {
    const selection = editExpressions(test);
    if (!selection.handled.size) continue;
    selection.handled.forEach((node) => handled.add(node));
    edits.push(...selection.edits, ...formValueEdits(test));
  }
  if (edits.length) {
    const start = source.statements[0].getStart();
    edits.push([
      start,
      start,
      'import { createNumberFieldForm, editNativeNumberFieldText } from "../number-field-fixture.jsx";\n',
    ]);
  }
  return { edits, handled };
}

module.exports = { numberFieldSelectionEdits };
