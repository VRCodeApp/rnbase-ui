const ts = require("typescript-js");
const { callName, findAll, testName } = require("#upstream");
const { collectionSourceEdits } = require("#collection-source");

const focusHosts = new Set([
  "Autocomplete.Input",
  "Autocomplete.Clear",
  "Autocomplete.Item",
  "Autocomplete.Trigger",
  "Autocomplete.Popup",
  "Combobox.Input",
  "Combobox.Trigger",
  "Combobox.Chip",
  "Combobox.ChipRemove",
  "Combobox.Clear",
  "Combobox.Chips",
  "Combobox.InputGroup",
  "Combobox.Popup",
  "Combobox.Item",
  "button",
]);

function focusTarget(call) {
  if (
    ts.isCallExpression(call) &&
    ts.isPropertyAccessExpression(call.expression) &&
    call.expression.name.text === "focus" &&
    call.arguments.length === 0
  ) {
    return call.expression.expression;
  }
}

function actFocusTarget(call) {
  if (callName(call.expression) !== "act" || !ts.isArrowFunction(call.arguments[0])) return;
  const body = call.arguments[0].body;
  if (!ts.isBlock(body)) return focusTarget(body);
  if (body.statements.length === 1 && ts.isExpressionStatement(body.statements[0])) {
    return focusTarget(body.statements[0].expression);
  }
}

function comboboxPortableSource(path) {
  const adaptCollection = collectionSourceEdits({
    valueTextHost: /\/(trigger|chip|clear|value)\//.test(path),
    nativeTimers: true,
    hostRoles: ["grid", "row", "rowgroup", "presentation", "dialog"],
    groupLabels: path === "combobox/root/ComboboxRoot.test.tsx" ? ["fruit", "vegetables"] : [],
  });
  return (source, filename, wanted) => {
    const edits = adaptCollection(source, filename, wanted);
    const helpers = new Set();
    const replace = (node, value) => edits.push([node.getStart(source), node.end, value]);
    const editTests = [...wanted];
    if (
      editTests.some((test) =>
        /Autocomplete.Root.*input inside popup composition/.test(testName(test)),
      )
    ) {
      const mounting = findAll(source, ts.isVariableDeclaration).find(
        (node) => node.name.getText(source) === "keepPopupMounted",
      );
      if (!mounting?.initializer)
        throw new Error("Expected the Autocomplete popup mounting fixture");
      replace(mounting.initializer, "false");
    }
    const fixtureNames = new Set();
    if (editTests.some((test) => testName(test).includes("prop: onItemHighlighted"))) {
      fixtureNames.add("HighlightCombobox");
      fixtureNames.add("highlightFirstWithKeyboard");
    }
    if (editTests.some((test) => /<MultiplePopupCombobox\b/.test(test.getText(source)))) {
      fixtureNames.add("MultiplePopupCombobox");
    }
    const functions = findAll(
      source,
      (node) => ts.isFunctionDeclaration(node) && fixtureNames.has(node.name?.text),
    );

    for (const fixture of [...editTests, ...functions]) {
      const handledFocus = new Set();
      const title = ts.isCallExpression(fixture) ? testName(fixture) : "";
      const pressDetails =
        /on mouse click|item click event on pointer selection|clear button clears the highlight/.test(
          title,
        );
      const bubbles = /propagate|propagation|bubbles Escape/.test(title);
      const mouseTrigger =
        /does not dismiss a popup input when the clear button|clears selection without closing and restores popup input focus|does not focus input when closing via trigger click/.test(
          title,
        );
      const mouseTriggerFocus =
        /Autocomplete.Root.*input inside popup composition|continues arrow navigation from the anchor|keeps the toggled item highlighted when selecting with the keyboard while filtering|still clears the kept filter text|keeps a popup input focused when removing a chip rendered outside the popup|cycles to the next matching item when typing after open\/close|cycles from the selected item after reordering items while closed|only matches mounted indexed item labels/.test(
          title,
        );
      const clearVisibility = title.endsWith(
        "clears selection without closing and restores popup input focus",
      );
      const disabledTrigger = title.endsWith(
        "ignores native keydown events on a disabled non-native trigger",
      );
      const popupRelation = / › aria attributes › .*aria-controls.*popup/.test(title);
      const togglesInlineItem = title.endsWith(
        "highlights the first selected item on mount and keeps the highlight when toggling in a multiple inline list (items prop)",
      );
      const touchPopup = title.endsWith(
        "focuses the popup instead of its input when opened by touch",
      );
      const leavesSuggestionList = title.includes(" › prop: keepHighlight › ");
      if (leavesSuggestionList) {
        const [outside] = findAll(
          fixture,
          (node) =>
            ts.isVariableStatement(node) &&
            node.getText(source).startsWith("const outside = document.createElement"),
        );
        replace(outside, "");
      }
      const bodyPress = findAll(
        fixture,
        (node) =>
          ts.isPropertyAccessExpression(node) &&
          node.getText(source) === "document.body" &&
          ts.isCallExpression(node.parent) &&
          callName(node.parent.expression) === "user.click",
      );
      if (bodyPress.length > 0) {
        for (const node of bodyPress) {
          replace(node, 'screen.getByTestId("combobox-dismiss-surface")');
        }
        const positioner = findAll(
          fixture,
          (node) =>
            ts.isJsxOpeningElement(node) && node.tagName.getText(source) === "Combobox.Positioner",
        )[0];
        if (positioner) {
          const start = positioner.getStart(source);
          edits.push([start, start, '<Combobox.Backdrop testID="combobox-dismiss-surface" />']);
        }
      }
      for (const node of findAll(fixture, ts.isBinaryExpression)) {
        if (
          node.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword &&
          node.right.getText(source) === "KeyboardEvent"
        ) {
          const value = node.left.getText(source);
          replace(node, `(${value}?.type === "keydown" && typeof ${value}?.key === "string")`);
        } else if (
          pressDetails &&
          node.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword &&
          node.right.getText(source) === "MouseEvent"
        ) {
          replace(node, `(${node.left.getText(source)}?.type === "press")`);
        }
      }
      for (const node of findAll(fixture, ts.isPropertyAccessExpression)) {
        if (["selectionStart", "selectionEnd"].includes(node.name.text)) {
          helpers.add("comboboxSelection");
          const field = node.name.text === "selectionStart" ? "start" : "end";
          replace(node, `comboboxSelection(${node.expression.getText(source)}).${field}`);
        } else if (
          node.name.text === "id" &&
          ((ts.isElementAccessExpression(node.expression) &&
            node.expression.expression.getText(source) === "options") ||
            (popupRelation && node.expression.getText(source) === "popup") ||
            /^(?:apple|banana|cherry)Item$/.test(node.expression.getText(source)))
        ) {
          replace(node, `nativeHostId(${node.expression.getText(source)})`);
        }
      }
      for (const node of findAll(
        fixture,
        (node) => ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node),
      )) {
        const tag = node.tagName.getText(source);
        if (tag === "ActiveIndexProbe" && fixture.name?.text === "MultiplePopupCombobox") {
          replace(node, "");
          continue;
        }
        if (disabledTrigger && tag === "div" && ts.isJsxSelfClosingElement(node)) {
          replace(node.tagName, "View");
          continue;
        }
        if (tag === "textarea" && ts.isJsxSelfClosingElement(node)) {
          replace(node.tagName, "TextInput");
          edits.push([node.tagName.end, node.tagName.end, " multiline"]);
          continue;
        }
        if (!focusHosts.has(tag)) continue;
        const prop = (name) =>
          node.attributes.properties.find(
            (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(source) === name,
          );
        if (clearVisibility && tag === "Combobox.Clear") {
          const className = prop("className");
          replace(className, "style={(state) => ({ opacity: state.visible ? 1 : 0 })}");
        }
        if (prop("ref")) continue;
        const testId = prop("testID") ?? prop("data-testid");
        const key = prop("key")?.initializer?.expression;
        const fallback = JSON.stringify(`combobox-host-${node.getStart(source)}`);
        const id =
          testId?.initializer?.expression?.getText(source) ??
          testId?.initializer?.getText(source) ??
          (key ? `${fallback} + ":" + String(${key.getText(source)})` : fallback);
        helpers.add("comboboxEditingRef");
        edits.push([
          node.tagName.end,
          node.tagName.end,
          ` ref={comboboxEditingRef(${id}, ${tag.endsWith(".Input")})}${testId ? "" : ` testID={${id}}`}`,
        ]);
      }
      for (const call of findAll(fixture, ts.isCallExpression)) {
        const name = callName(call.expression);
        if (name === "screen.getAllByRole" && call.arguments[0]?.text === "gridcell") {
          replace(call, 'queryNativeRole("getAllByRole", "cell")');
        } else if (
          togglesInlineItem &&
          name === "user.click" &&
          call.arguments[0]?.getText(source) === "date"
        ) {
          helpers.add("comboboxPointer");
          edits.push([
            call.parent.getStart(source),
            call.parent.getStart(source),
            "await comboboxPointer(date);\n",
          ]);
        } else if (
          popupRelation &&
          name === "screen.getAllByRole.find" &&
          call.expression.expression.arguments[0]?.text === "combobox"
        ) {
          const query = ts.isNonNullExpression(call.parent) ? call.parent : call;
          replace(query, 'screen.getByRole("combobox", { name: "trigger" })');
        } else if (leavesSuggestionList && name === "fireEvent.pointerLeave") {
          helpers.add("comboboxPointer");
          replace(
            call,
            `await comboboxPointer(${call.arguments[0].getText(source)}, "pointerLeave", input)`,
          );
        } else if (
          leavesSuggestionList &&
          ["document.body.appendChild", "outside.remove"].includes(name)
        ) {
          replace(call.parent, "");
        } else if (name === "render" || name === "renderFakeTimers") {
          helpers.add("renderComboboxEditing");
          replace(call.expression, "renderComboboxEditing");
          const start = call.arguments[0].getStart(source);
          edits.push([start, start, "render, "]);
          if (touchPopup) edits.push([call.arguments[0].end, call.arguments[0].end, ", true"]);
        } else if (
          name === "user.keyboard" &&
          call.arguments[0]?.text === "{Tab}" &&
          title.endsWith("anchors to the first selected item when opened with the keyboard")
        ) {
          helpers.add("focusComboboxHost");
          replace(call, "focusComboboxHost(trigger)");
        } else if (name === "user.keyboard") {
          helpers.add("comboboxKeyboard");
          replace(call.expression, "comboboxKeyboard");
          if (bubbles) edits.push([call.arguments[0].end, call.arguments[0].end, ", true"]);
        } else if (name === "document.getElementById") {
          helpers.add("comboboxNativeId");
          replace(call.expression, "comboboxNativeId");
        } else if (
          name === "user.clear" &&
          /restores the first highlight after an always-highlighted query becomes empty|returns the highlight to the selected item/.test(
            title,
          )
        ) {
          helpers.add("comboboxClear");
          replace(call.expression, "comboboxClear");
        } else if (
          (mouseTrigger || mouseTriggerFocus) &&
          name === "user.click" &&
          /^(?:trigger|screen\.getBy(?:TestId\(['"]trigger['"]\)|Role\(['"]combobox['"]\)))$/.test(
            call.arguments[0]?.getText(source),
          )
        ) {
          helpers.add("comboboxMousePress");
          replace(call.expression, "comboboxMousePress");
          if (mouseTriggerFocus)
            edits.push([call.arguments[0].end, call.arguments[0].end, ", true"]);
        } else if (touchPopup && name === "fireEvent.pointerDown") {
          helpers.add("comboboxPointerDown");
          const [target, details] = call.arguments;
          replace(
            call,
            `await comboboxPointerDown(${target.getText(source)}, (${details.getText(source)}).pointerType)`,
          );
        } else if (touchPopup && name === "fireEvent.mouseDown") {
          helpers.add("comboboxPress");
          replace(call, `await comboboxPress(${call.arguments[0].getText(source)})`);
        } else if (touchPopup && name === "expect.toHaveFocus") {
          helpers.add("expectComboboxAccessibilityFocus");
          const target = call.expression.expression.arguments[0];
          replace(call, `expectComboboxAccessibilityFocus(${target.getText(source)})`);
        } else if (clearVisibility && name === "expect.toHaveClass") {
          const opacity = call.arguments[0].text === "visible" ? 1 : 0;
          const receiver = call.expression.expression.getText(source);
          replace(call, `${receiver}.toHaveStyle({ opacity: ${opacity} })`);
        } else if (disabledTrigger && name === "trigger.dispatchEvent") {
          helpers.add("comboboxRawKeyDown");
          const fields = call.arguments[0].arguments[1].getText(source);
          replace(call, `comboboxRawKeyDown(trigger, ${fields})`);
        } else if (
          ts.isPropertyAccessExpression(call.expression) &&
          call.expression.name.text === "setSelectionRange" &&
          call.arguments.length === 2
        ) {
          helpers.add("setComboboxSelection");
          const args = [call.expression.expression, ...call.arguments];
          replace(
            call,
            `${ts.isAwaitExpression(call.parent) ? "" : "await "}setComboboxSelection(${args.map((arg) => arg.getText(source)).join(", ")})`,
          );
        } else if (name === "fireEvent.keyDown" && call.arguments.length === 2) {
          helpers.add("comboboxKeyDown");
          replace(
            call,
            `${ts.isAwaitExpression(call.parent) ? "" : "await "}comboboxKeyDown(${call.arguments.map((argument) => argument.getText(source)).join(", ")}${bubbles ? ", true" : ""})`,
          );
        } else if (
          (pressDetails &&
            name === "user.click" &&
            /option|clear/.test(call.arguments[0]?.getText(source))) ||
          (name === "fireEvent.mouseDown" && /\/(input-group|chips)\//.test(path))
        ) {
          helpers.add("comboboxPress");
          replace(
            call,
            `${ts.isAwaitExpression(call.parent) ? "" : "await "}comboboxPress(${call.arguments[0].getText(source)})`,
          );
        } else if (pressDetails && name === "expect.toBe" && call.arguments[0]?.text === "click") {
          replace(call.arguments[0], '"press"');
        } else if (
          name === "expect.toBe" &&
          call.expression.expression.arguments[0]?.getText(source) === "document.activeElement"
        ) {
          helpers.add("expectComboboxHostFocus");
          replace(call, `expectComboboxHostFocus(${call.arguments[0].getText(source)}, true)`);
        } else if (name === "expect.toBe" && call.arguments[0]?.text === "TEXTAREA") {
          const property = call.expression.expression.arguments[0];
          if (ts.isPropertyAccessExpression(property) && property.name.text === "tagName") {
            replace(
              call,
              `expect(${property.expression.getText(source)}).toHaveProp("multiline", true)`,
            );
          }
        } else if (["user.hover", "user.unhover", "fireEvent.mouseMove"].includes(name)) {
          helpers.add("comboboxPointer");
          const action = name === "user.unhover" ? "pointerLeave" : "pointerMove";
          replace(
            call,
            `${ts.isAwaitExpression(call.parent) ? "" : "await "}comboboxPointer(${call.arguments[0].getText(source)}, ${JSON.stringify(action)})`,
          );
        } else if (
          name === "expect.toHaveAttribute" &&
          ["readonly", "aria-readonly"].includes(call.arguments[0]?.text)
        ) {
          const target = call.expression.expression.arguments[0];
          if (target && /(?:\binput\b|['"]combobox['"])/.test(target.getText(source))) {
            replace(call, `expect(${target.getText(source)}).toHaveProp("editable", false)`);
          }
        } else if (
          name === "expect.toBeInstanceOf" &&
          call.arguments[0]?.getText(source) === "KeyboardEvent"
        ) {
          const event = call.expression.expression.arguments[0].getText(source);
          replace(
            call,
            `expect(${event}).toEqual(expect.objectContaining({ type: "keydown", key: expect.any(String) }))`,
          );
        } else {
          const target = actFocusTarget(call);
          if (target) {
            helpers.add("focusComboboxHost");
            handledFocus.add(target.parent.parent);
            replace(
              call,
              `${ts.isAwaitExpression(call.parent) ? "" : "await "}focusComboboxHost(${target.getText(source)})`,
            );
          } else if (focusTarget(call) && !handledFocus.has(call)) {
            helpers.add("focusComboboxHost");
            replace(call, `await focusComboboxHost(${focusTarget(call).getText(source)})`);
          } else if (name === "expect.toHaveFocus" || name === "expect.not.toHaveFocus") {
            helpers.add("expectComboboxHostFocus");
            const receiver = call.expression.expression;
            const expectation = name.includes(".not.") ? receiver.expression : receiver;
            replace(
              call,
              `expectComboboxHostFocus(${expectation.arguments[0].getText(source)}, ${!name.includes(".not.")})`,
            );
          }
        }
      }
    }
    if (helpers.size)
      edits.push([
        0,
        0,
        `import { ${[...helpers].join(", ")} } from "#combobox-editing-fixture";\n`,
      ]);
    return edits;
  };
}

module.exports = { comboboxPortableSource };
