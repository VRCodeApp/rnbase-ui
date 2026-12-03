const ts = require("typescript-js");
const { callName, findAll, testName } = require("#upstream");

const trackedHosts = new Set([
  "Select.Trigger",
  "Select.Item",
  "Select.List",
  "Select.Popup",
  "button",
]);

function selectKeyboardSource(source, _filename, wanted) {
  const edits = [];
  const helpers = new Set();
  const replace = (node, value) => edits.push([node.getStart(source), node.end, value]);
  for (const test of wanted) {
    const title = testName(test);
    const mousePress =
      /should (highlight a hovered item and commit it|select an unhighlighted item) with (a mouse click|the mouse)$/.test(
        title,
      );
    const activateTrigger =
      /navigating with keyboard should focus item|should focus the selected item upon opening the popup/.test(
        title,
      );
    for (const node of findAll(test, () => true)) {
      if (
        ts.isJsxElement(node) &&
        (node.openingElement.tagName.getText(source) === "output" ||
          (node.openingElement.tagName.getText(source) === "div" &&
            node.openingElement.attributes.properties.some(
              (prop) =>
                ts.isJsxAttribute(prop) &&
                prop.name.getText(source) === "data-testid" &&
                prop.initializer?.text === "value",
            ))) &&
        node.children.every((child) => ts.isJsxExpression(child) || ts.isJsxText(child))
      ) {
        replace(node.openingElement.tagName, "Text");
        replace(node.closingElement.tagName, "Text");
      }
      if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
        if (!trackedHosts.has(node.tagName.getText(source))) continue;
        const attr = (name) =>
          node.attributes.properties.find(
            (prop) => ts.isJsxAttribute(prop) && prop.name.getText(source) === name,
          );
        if (attr("ref")) continue;
        const testId = attr("data-testid") ?? attr("testID");
        const key = attr("key")?.initializer?.expression;
        const prefix = JSON.stringify(`select-host-${node.tagName.getStart(source)}`);
        const id =
          testId?.initializer.expression?.getText(source) ??
          testId?.initializer.getText(source) ??
          (key ? `${prefix} + ":" + String(${key.getText(source)})` : prefix);
        helpers.add("selectKeyboardRef");
        edits.push([
          node.tagName.end,
          node.tagName.end,
          ` ref={selectKeyboardRef(${id})}${testId ? "" : ` testID={${id}}`}`,
        ]);
      }
      if (!ts.isCallExpression(node)) continue;
      const name = callName(node.expression);
      if (mousePress && (name === "fireEvent.mouseDown" || name === "fireEvent.mouseUp")) {
        replace(node.parent, "");
      } else if (
        mousePress &&
        ["fireEvent.pointerDown", "fireEvent.pointerUp", "fireEvent.pointerEnter"].includes(name)
      ) {
        helpers.add("selectKeyboardPointer");
        replace(
          node,
          `await selectKeyboardPointer(${node.arguments[0].getText(source)}, ${JSON.stringify(name.split(".")[1])})`,
        );
      } else if (name === "fireEvent.click" && (mousePress || activateTrigger)) {
        const helper = activateTrigger ? "activateSelectKeyboardHost" : "pressSelectKeyboardHost";
        helpers.add(helper);
        replace(node, `await ${helper}(${node.arguments[0].getText(source)})`);
      } else if (
        (name === "render" || name === "renderFakeTimers") &&
        node.arguments.length === 1
      ) {
        helpers.add("renderSelectKeyboardFixture");
        replace(node.expression, "renderSelectKeyboardFixture");
        const start = node.arguments[0].getStart(source);
        edits.push([start, start, "render, "]);
      } else if (name === "user.keyboard") {
        helpers.add("selectKeyboard");
        replace(
          node,
          `selectKeyboard(${node.arguments[0].getText(source)}, () => queryNativeRole("queryByRole", "list") ?? screen.getByRole("combobox"))`,
        );
      } else if (name === "screen.getByText" && node.arguments[0]?.text === "Toggle") {
        replace(node, 'screen.getByRole("combobox", { name: "Toggle" })');
      } else if (name === "expect.toHaveFocus" || name === "expect.not.toHaveFocus") {
        const expectation = node.expression.expression;
        const matcher = name.includes(".not.") ? expectation.expression : expectation;
        helpers.add("expectSelectKeyboardFocus");
        replace(
          node,
          `expectSelectKeyboardFocus(${matcher.arguments[0].getText(source)}, ${!name.includes(".not.")})`,
        );
      } else if (
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "focus" &&
        !node.arguments.length
      ) {
        helpers.add("focusSelectKeyboardHost");
        const prefix = ts.isExpressionStatement(node.parent) ? "await " : "";
        replace(
          node,
          `${prefix}focusSelectKeyboardHost(${node.expression.expression.getText(source)})`,
        );
      } else if (
        [
          "user.hover",
          "user.unhover",
          "fireEvent.mouseMove",
          "fireEvent.mouseLeave",
          "fireEvent.pointerMove",
          "fireEvent.pointerLeave",
        ].includes(name)
      ) {
        helpers.add("selectKeyboardPointer");
        const action = /Leave|unhover/.test(name) ? "pointerLeave" : "pointerMove";
        const prefix = ts.isAwaitExpression(node.parent) ? "" : "await ";
        replace(
          node,
          `${prefix}selectKeyboardPointer(${node.arguments[0].getText(source)}, ${JSON.stringify(action)})`,
        );
      }
    }
  }
  if (helpers.size) {
    edits.push([0, 0, `import { ${[...helpers].join(", ")} } from "#select-keyboard-fixture";\n`]);
  }
  return edits;
}

module.exports = { selectKeyboardSource };
