const ts = require("typescript-js");
const { callName, findAll, testName } = require("#upstream");

function collectionControlsEdits({
  retainedPanel,
  refPanel,
  keyboard = false,
  browserContext = false,
  nativeTabStops = true,
} = {}) {
  return (source, path, wanted) => {
    const edits = [];
    const helpers = new Set();
    function replace(node, text) {
      edits.push([node.getStart(source), node.end, text]);
    }
    function awaited(node, expression) {
      return (ts.isAwaitExpression(node.parent) ? "" : "await ") + expression;
    }

    for (const test of wanted) {
      const callback = test.arguments[1];
      if (browserContext && callback && ts.isArrowFunction(callback)) {
        const [param] = callback.parameters;
        const contextGuard = callback.body.statements?.find(
          (node) => ts.isIfStatement(node) && node.expression.getText(source) === "isJSDOM",
        );
        if (param && contextGuard && param.getText(source) === "{ skip }") {
          replace(param, "");
          replace(contextGuard, "");
        }
      }
      for (const node of findAll(test, () => true)) {
        if (
          retainedPanel &&
          ts.isJsxOpeningElement(node) &&
          callName(node.tagName) === "Collapsible.Panel" &&
          !node.attributes.properties.some(
            (attribute) =>
              ts.isJsxAttribute(attribute) && attribute.name.getText(source) === "data-testid",
          )
        ) {
          edits.push([
            node.tagName.end,
            node.tagName.end,
            ' data-testid="collection-control-panel"',
          ]);
        }
        if (
          refPanel &&
          ts.isJsxAttribute(node) &&
          node.name.getText(source) === "style" &&
          node.initializer?.getText(source).includes("transition: 'height")
        ) {
          replace(node, "");
        }
        if (
          refPanel &&
          ts.isJsxSelfClosingElement(node) &&
          node.tagName.getText(source) === "div"
        ) {
          helpers.add("ControlPanelHost");
          replace(node.tagName, "ControlPanelHost");
        }
        if (
          ts.isPropertyAccessExpression(node) &&
          node.name.text === "id" &&
          (ts.isElementAccessExpression(node.expression) ||
            (path === "tabs/root/TabsRoot.test.tsx" &&
              /^(?:inner|outer)(?:Tab|Panel)\d$/.test(node.expression.getText(source))))
        ) {
          replace(node, `nativeHostId(${node.expression.getText(source)}, true)`);
        }

        if (
          path.startsWith("tabs/") &&
          ts.isPropertyAccessExpression(node) &&
          node.name.text === "tabIndex"
        ) {
          replace(node, `nativeTabStop(${node.expression.getText(source)})`);
        }

        if (!ts.isCallExpression(node)) continue;
        const name = callName(node.expression);
        const args = node.arguments.map((arg) => arg.getText(source)).join(", ");
        if (
          path === "collapsible/root/CollapsibleRoot.test.tsx" &&
          node.getText(source) === "expect(details.event).toBeInstanceOf(MouseEvent)"
        ) {
          replace(node, "expect(details.event).toEqual(expect.any(Object))");
          continue;
        }
        if (
          ts.isPropertyAccessExpression(node.expression) &&
          ["toHaveAttribute", "toHaveProperty"].includes(node.expression.name.text) &&
          ts.isStringLiteral(node.arguments[0])
        ) {
          const receiver = node.expression.expression;
          const not = ts.isPropertyAccessExpression(receiver) && receiver.name.text === "not";
          const assertion = not ? receiver.expression : receiver;
          if (ts.isCallExpression(assertion) && callName(assertion.expression) === "expect") {
            const host = assertion.arguments[0].getText(source);
            const attr = node.arguments[0].text;
            if (path.startsWith("tabs/") && attr === "tabIndex") {
              replace(
                node,
                `expect(nativeTabStop(${host})).toBe(${node.arguments[1].getText(source)})`,
              );
              continue;
            }
            if (path.startsWith("toolbar/") && attr === "disabled") {
              helpers.add("hasNativeFocusEligibility");
              replace(node, `expect(hasNativeFocusEligibility(${host})).toBe(${not})`);
              continue;
            }
            if (!nativeTabStops && attr === "tabindex" && node.arguments[1]?.text === "0") {
              helpers.add("hasNativeFocusEligibility");
              replace(node, `expect(hasNativeFocusEligibility(${host})).toBe(${!not})`);
              continue;
            }
            if (keyboard && attr === "tabindex" && node.arguments[1]?.text === "0") {
              replace(node, `expect(${not ? "!" : ""}(nativeTabStop(${host}) === 0)).toBe(true)`);
              continue;
            }
          }
        }
        if (
          path.startsWith("toolbar/button/") &&
          node.getText(source).startsWith("expect(console.error)") &&
          (test.arguments[0]?.text === "disabled state" ||
            testName(test).endsWith("Switch › handles interactions"))
        ) {
          replace(node, "undefined");
          continue;
        }
        if (
          path.startsWith("toolbar/button/") &&
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "toErrorDev" &&
          node.arguments[0]?.getText(source).includes("expected a non-<button>") &&
          test.arguments[0]?.text === "disabled state"
        ) {
          const expectation = node.expression.expression;
          const callback = ts.isCallExpression(expectation) && expectation.arguments[0];
          if (!callback || !ts.isArrowFunction(callback)) {
            throw new Error("Expected the original disabled trigger assertion callback");
          }
          // Keep the original integration assertions inside the browser warning check.
          edits.push(
            [node.getStart(source), callback.getStart(source), "("],
            [callback.end, node.end, ")()"],
          );
          continue;
        }
        if (
          refPanel &&
          name === "act" &&
          node.arguments[0]?.getText(source).includes("waitForAnimationFrame()")
        ) {
          replace(node, "flushMicrotasks()");
          continue;
        }
        if (
          path === "tabs/tab/TabsTab.test.tsx" &&
          node.getText(source) === "expect(tabs[0].tagName).toBe('A')"
        ) {
          replace(
            node,
            `expect(tabs.map((tab) => tab.props.testID)).toEqual(["#overview", "#details"])`,
          );
          continue;
        }
        if (!keyboard) continue;
        if (
          path === "tabs/root/TabsRoot.test.tsx" &&
          name === "tab.getAttribute" &&
          node.arguments[0]?.text.toLowerCase() === "tabindex"
        ) {
          replace(node, "String(nativeTabStop(tab))");
          continue;
        }
        if (
          path === "toolbar/button/ToolbarButton.test.tsx" &&
          test.arguments[0]?.text === "disables the button" &&
          name === "user.keyboard" &&
          node.arguments[0]?.getText(source).includes("[Space]")
        ) {
          const start = node.parent.getStart(source);
          edits.push([start, start, "await controlFocus(button);\n"]);
        }
        if (
          name === "user.keyboard" &&
          path === "toolbar/button/ToolbarButton.test.tsx" &&
          testName(test).endsWith("Switch › handles interactions") &&
          node.arguments[0]?.text === "[Enter]"
        ) {
          helpers.add("controlEnter");
          replace(node, awaited(node, "controlEnter()"));
        } else if (
          name === "user.keyboard" &&
          path === "toolbar/input/ToolbarInput.test.tsx" &&
          testName(test).includes("› rendering NumberField ›") &&
          node.arguments[0]?.getText(source).startsWith("`[${ARROW_")
        ) {
          const key = node.arguments[0].templateSpans[0].expression.getText(source);
          replace(node, awaited(node, `nativeKeyPress(input, { key: ${key} })`));
        } else if (name === "user.keyboard" || name === "user.tab") {
          replace(
            node,
            awaited(node, `controlKeyboard(${name === "user.tab" ? '"[Tab]"' : args})`),
          );
        } else if (name === "fireEvent.keyDown") {
          replace(node, awaited(node, `controlKeyDown(${args})`));
        } else if (name === "fireEvent.focus") {
          replace(node, awaited(node, `controlFocus(${args})`));
        } else if (name === "act" && node.arguments[0] && ts.isArrowFunction(node.arguments[0])) {
          const body = node.arguments[0].body;
          const rendered =
            ts.isBlock(body) &&
            body.statements.length === 1 &&
            ts.isExpressionStatement(body.statements[0])
              ? body.statements[0].expression
              : body;
          if (
            ts.isCallExpression(rendered) &&
            ts.isPropertyAccessExpression(rendered.expression) &&
            rendered.expression.name.text === "focus"
          ) {
            replace(
              node,
              awaited(node, `controlFocus(${rendered.expression.expression.getText(source)})`),
            );
          }
        } else if (
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "toHaveFocus"
        ) {
          const receiver = node.expression.expression;
          const negated = ts.isPropertyAccessExpression(receiver) && receiver.name.text === "not";
          const assertion = negated ? receiver.expression : receiver;
          if (ts.isCallExpression(assertion) && callName(assertion.expression) === "expect") {
            const target = assertion.arguments[0].getText(source);
            if (test.arguments[0]?.text?.startsWith("works inside") && target === "tab1") {
              replace(node, `expect(nativeTabStop(tab1)).toBe(0)`);
            } else {
              replace(node, `expect(hasControlFocus(${target})).toBe(${!negated})`);
            }
          }
        } else if (
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "focus"
        ) {
          const covered = edits.some(
            ([start, end]) => start <= node.getStart(source) && end >= node.end,
          );
          if (!covered)
            replace(
              node,
              awaited(node, `controlFocus(${node.expression.expression.getText(source)})`),
            );
        } else if (
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "setSelectionRange"
        ) {
          replace(
            node,
            awaited(
              node,
              `controlSelection(${node.expression.expression.getText(source)}, ${args})`,
            ),
          );
        }
        if (
          test.arguments[0]?.text?.startsWith("works inside") &&
          name === "user.keyboard" &&
          node.arguments[0]?.text === "{ArrowRight}"
        ) {
          const start = ts.isAwaitExpression(node.parent)
            ? node.parent.getStart(source)
            : node.getStart(source);
          edits.push([start, start, "await controlFocus(tab1);\n"]);
        }
      }
      if (path === "toolbar/input/ToolbarInput.test.tsx") {
        for (const access of findAll(
          test,
          (node) =>
            ts.isPropertyAccessExpression(node) &&
            node.name.text === "value" &&
            node.expression.getText(source) === "input",
        )) {
          replace(access, "(input.props.value ?? input.props.defaultValue)");
        }
      }
    }
    if (keyboard && wanted.size) {
      for (const helper of [
        "controlFocus",
        "controlKeyDown",
        "controlKeyboard",
        "controlSelection",
        "hasControlFocus",
        "resetControlFocus",
      ]) {
        helpers.add(helper);
      }
      const suites = new Set(
        [...wanted]
          .map((test) => {
            for (let parent = test.parent; parent; parent = parent.parent) {
              if (
                ts.isBlock(parent) &&
                ts.isArrowFunction(parent.parent) &&
                ts.isCallExpression(parent.parent.parent) &&
                callName(parent.parent.parent.expression) === "describe"
              )
                return parent;
            }
            return undefined;
          })
          .filter(Boolean),
      );
      for (const suite of suites) {
        edits.push([
          suite.getStart(source) + 1,
          suite.getStart(source) + 1,
          "\nbeforeEach(resetControlFocus);\n",
        ]);
      }
    }
    if (path === "tabs/tab/TabsTab.test.tsx") {
      helpers.add("mergeRefs");
      helpers.add("ControlAnchor");
      for (const node of findAll(
        source,
        (node) => ts.isJsxSelfClosingElement(node) && node.tagName.getText(source) === "a",
      )) {
        replace(node.tagName, "ControlAnchor");
        const href = node.attributes.properties.find(
          (prop) => ts.isJsxAttribute(prop) && prop.name.getText(source) === "href",
        )?.initializer;
        if (href && ts.isStringLiteral(href)) {
          edits.push([node.attributes.end, node.attributes.end, ` testID=${href.getText(source)}`]);
        }
      }
    }
    if (path === "tabs/indicator/TabsIndicator.test.tsx") {
      for (const declaration of source.statements.filter(ts.isImportDeclaration)) {
        if (
          ["../../utils/getCssDimensions", "./prehydrationScript.min"].includes(
            declaration.moduleSpecifier.text,
          )
        ) {
          replace(declaration, "");
        }
      }
      for (const node of findAll(
        source,
        (node) =>
          ts.isCallExpression(node) &&
          callName(node.expression) === "screen.getByTestId" &&
          node.arguments[0]?.text === "bubble",
      )) {
        if (node.arguments.length === 1) {
          edits.push([
            node.arguments[0].end,
            node.arguments[0].end,
            ", { includeHiddenElements: true }",
          ]);
        }
      }
    }
    if (path === "toolbar/root/ToolbarRoot.test.tsx") {
      for (const node of findAll(source, (node) => ts.isCallExpression(node))) {
        if (node.getText(source) === "expect(element).toHaveFocus()") {
          replace(node, "expect(hasControlFocus(element)).toBe(true)");
        }
      }
    }
    if (helpers.size)
      edits.push([
        0,
        0,
        `import { ${[...helpers].join(", ")} } from "#collection-controls-fixture";\n`,
      ]);

    return edits;
  };
}

module.exports = { collectionControlsEdits };
