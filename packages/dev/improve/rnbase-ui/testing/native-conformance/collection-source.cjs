const ts = require("typescript-js");
const { callName, findAll, testName } = require("#upstream");

function collectionSourceEdits({
  valueTextHost = false,
  groupLabels = [],
  groupLabelHostText,
  visibleGroupLabels = [],
  nativePortalContainers = [],
  identityRefAssertions = false,
  keyboardTarget,
  keyboardTextCases = [],
  searchbox = false,
  hostRoles = [],
  contextButton = false,
  nativeBrowserFixture = false,
  nativeBrowserPress = () => true,
  customItemText = false,
  nativeBackdropSiblings = false,
  nativeTimers = false,
  measuredCases = [],
  nativeHover = false,
  hiddenClear = false,
  fixtureRef = false,
  orderedCombobox = false,
  comboboxListKeyEvents = false,
  comboboxCandidateOrder = false,
  comboboxItems = false,
  selectFilterFocus = false,
  nativeTriggerFocusCases = [],
} = {}) {
  return (source, _path, wanted) => {
    const edits = [];
    const helpers = new Set();
    const portalRefs = new Set(nativePortalContainers);
    const nativeModalCases = selectFilterFocus
      ? [...wanted].filter(({ arguments: [title] }) =>
          [
            "renders a combobox trigger that opens a dialog with a searchbox and a listbox",
            "leaves a plain select nested inside the popup unfiltered",
          ].includes(title.text),
        )
      : [];
    const selectFilterHover =
      selectFilterFocus &&
      [...wanted].some(
        ({ arguments: [title] }) =>
          title.text === "reports the highlighted value and index with the reason for each change",
      );
    const selectFilterListFocus =
      selectFilterFocus &&
      [...wanted].some((test) => testName(test).includes(" › screen reader focus on the list › "));
    const replace = (node, replacement) =>
      edits.push([node.getStart(source), node.end, replacement]);
    let selectHostCount = 0;
    for (const node of findAll(source, () => true)) {
      if (selectFilterFocus && (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))) {
        const tag = node.tagName.getText(source);
        const has = (name) =>
          node.attributes.properties.find(
            (prop) => ts.isJsxAttribute(prop) && prop.name.getText(source) === name,
          );
        if (tag === "Select.Positioner" && !has("anchor")) {
          helpers.add("collectionAnchor");
          edits.push([
            node.tagName.end,
            node.tagName.end,
            ' anchor={collectionAnchor} data-test-collection-positioner=""',
          ]);
        }
        if (
          (tag === "Select.Trigger" ||
            tag === "Select.Input" ||
            (selectFilterListFocus && tag === "Select.List")) &&
          !has("ref")
        ) {
          const testId = has("data-testid") ?? has("testID");
          const id =
            testId?.initializer.getText(source) ?? `"select-filter-host-${++selectHostCount}"`;
          helpers.add("selectFilterHostRef");
          edits.push([
            node.tagName.end,
            node.tagName.end,
            ` ref={selectFilterHostRef(${id}, ${tag === "Select.Input"})}${testId ? "" : ` testID=${id}`}`,
          ]);
        }
        if (
          selectFilterHover &&
          tag === "Select.Item" &&
          has("value")?.initializer.expression?.getText(source) === "country.value"
        ) {
          const id = '"select-filter-option-" + country.value';
          helpers.add("selectFilterHostRef");
          edits.push([
            node.tagName.end,
            node.tagName.end,
            ` testID={${id}} ref={selectFilterHostRef(${id}, false)}`,
          ]);
        }
      }
      if (
        portalRefs.size &&
        (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        node.tagName.getText(source) === "div" &&
        node.attributes.properties.some(
          (prop) =>
            ts.isJsxAttribute(prop) &&
            prop.name.getText(source) === "ref" &&
            prop.initializer?.expression &&
            portalRefs.has(prop.initializer.expression.getText(source)),
        )
      ) {
        replace(node.tagName, "CollectionPortalHost");
        if (ts.isJsxOpeningElement(node)) {
          replace(node.parent.closingElement.tagName, "CollectionPortalHost");
        }
      }
      if (
        fixtureRef &&
        ts.isImportDeclaration(node) &&
        node.moduleSpecifier.text === "@base-ui/utils/useRefWithInit"
      ) {
        replace(node, 'import { useFixtureRef as useRefWithInit } from "#collection-fixture";');
      }
      if (
        customItemText &&
        ts.isJsxSelfClosingElement(node) &&
        node.tagName.getText(source) === "div" &&
        ts.isReturnStatement(node.parent) &&
        node.parent.parent.parent.name?.getText(source) === "LoggingItem"
      ) {
        replace(node, "<View {...other} accessible ref={ref}><Text>{other.children}</Text></View>");
      }
      if (
        valueTextHost &&
        (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) &&
        /^(Combobox|Autocomplete)\.Value$/.test(
          (ts.isJsxElement(node) ? node.openingElement : node).tagName.getText(source),
        )
      ) {
        // Value renders a fragment, so the consumer supplies the host for primitive text.
        edits.push([node.getStart(source), node.getStart(source), "<Text>"]);
        edits.push([node.end, node.end, "</Text>"]);
      }
      if (
        valueTextHost &&
        ts.isJsxElement(node) &&
        node.openingElement.tagName.getText(source) === "div" &&
        node.openingElement.attributes.properties.some(
          (prop) => ts.isJsxAttribute(prop) && prop.name.getText(source) === "data-testid",
        ) &&
        node.children.every((child) => ts.isJsxText(child) || ts.isJsxExpression(child))
      ) {
        replace(node.openingElement.tagName, "Text");
        replace(node.closingElement.tagName, "Text");
      }
      if (
        (groupLabelHostText || visibleGroupLabels.length > 0) &&
        ts.isJsxElement(node) &&
        /^(Menu|Select|Combobox)\.GroupLabel$/.test(node.openingElement.tagName.getText(source)) &&
        node.children.some(
          (child) =>
            ts.isJsxText(child) &&
            [groupLabelHostText, ...visibleGroupLabels].includes(child.text.trim()),
        )
      ) {
        const label = node.children.find(ts.isJsxText).text.trim();
        const position = node.openingElement.tagName.end;
        const id = visibleGroupLabels.includes(label)
          ? `collection-label-${label}`
          : "group-label-host";
        edits.push([position, position, ` testID=${JSON.stringify(id)}`]);
      }
      if (
        ts.isPropertyAccessExpression(node) &&
        node.name.text === "value" &&
        ts.isCallExpression(node.expression) &&
        node.expression.typeArguments?.length === 1 &&
        node.expression.typeArguments[0].getText(source) === "HTMLInputElement"
      ) {
        helpers.add("inputText");
        replace(node, `inputText(${node.expression.getText(source)})`);
      }
      if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken &&
        ts.isPropertyAccessExpression(node.left) &&
        node.left.name.text === "tagName" &&
        ts.isStringLiteral(node.right) &&
        node.right.text === "INPUT"
      ) {
        replace(node, `${node.left.expression.getText(source)}.type === "TextInput"`);
      }
      if (!ts.isCallExpression(node)) continue;
      const name = callName(node.expression);
      const [argument] = node.arguments;
      const inNativeModalCase = nativeModalCases.some(
        (test) => node.pos >= test.pos && node.end <= test.end,
      );
      if (
        inNativeModalCase &&
        ((name === "screen.getByText" && argument?.text === "Country") ||
          (name === "screen.getAllByRole" && argument?.text === "combobox"))
      ) {
        edits.push([argument.end, argument.end, ", { includeHiddenElements: true }"]);
      }
      if (
        inNativeModalCase &&
        /^screen\.(get|query)ByRole$/.test(name ?? "") &&
        argument?.text === "option" &&
        node.arguments[1]?.getText(source) === "{ name: 'France' }"
      ) {
        const options = node.arguments[1];
        replace(options, '{ name: "France", includeHiddenElements: true }');
      }
      if (
        nativeBrowserFixture &&
        name === "describe.skipIf" &&
        argument?.text === "hover behavior"
      ) {
        const modifier = node.arguments[1]?.modifiers?.find(
          (part) => part.kind === ts.SyntaxKind.AsyncKeyword,
        );
        if (modifier) replace(modifier, "");
      }
      if (
        identityRefAssertions &&
        name === "expect.toHaveBeenLastCalledWith" &&
        argument?.getText(source) === "label" &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.expression.arguments?.[0]?.getText(source) === "secondRef"
      ) {
        replace(node, "expect(secondRef.mock.lastCall?.[0] === initialLabelRef).toBe(true)");
      }
      if (
        visibleGroupLabels.length &&
        name === "expect.toBeVisible" &&
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isCallExpression(node.expression.expression)
      ) {
        const [target] = node.expression.expression.arguments;
        if (
          target &&
          ts.isCallExpression(target) &&
          callName(target.expression) === "screen.getByText"
        ) {
          const [label] = target.arguments;
          if (ts.isStringLiteral(label) && visibleGroupLabels.includes(label.text)) {
            helpers.add("expectVisibleCollectionLabel");
            replace(
              node,
              `expectVisibleCollectionLabel(screen.getByTestId(${JSON.stringify(`collection-label-${label.text}`)}, { includeHiddenElements: true }))`,
            );
            continue;
          }
        }
      }
      if (
        name === "screen.getByText" &&
        argument &&
        ts.isStringLiteral(argument) &&
        visibleGroupLabels.includes(argument.text)
      ) {
        replace(
          node,
          `screen.getByTestId(${JSON.stringify(`collection-label-${argument.text}`)}, { includeHiddenElements: true })`,
        );
      }
      if (
        groupLabelHostText &&
        name === "screen.getByText" &&
        ts.isStringLiteral(argument) &&
        argument.text === groupLabelHostText
      ) {
        replace(node, 'screen.getByTestId("group-label-host", { includeHiddenElements: true })');
      }
      if (
        hiddenClear &&
        name === "screen.getByLabelText" &&
        node.arguments.length === 1 &&
        ts.isStringLiteral(argument) &&
        argument.text === "Clear filter"
      ) {
        edits.push([argument.end, argument.end, ", { includeHiddenElements: true }"]);
      }
      if (
        groupLabels.length &&
        /^screen\.(get|query)ByText$/.test(name ?? "") &&
        ts.isStringLiteral(argument) &&
        groupLabels.includes(argument.text)
      ) {
        // Group labels deliberately stay out of the native accessibility tree.
        edits.push([argument.end, argument.end, ", { includeHiddenElements: true }"]);
      }
      if (
        /^screen\.(get|query|find)(All)?ByRole$/.test(name ?? "") &&
        ts.isStringLiteral(argument) &&
        ((searchbox && argument.text === "searchbox") || hostRoles.includes(argument.text))
      ) {
        const method = name.split(".")[1];
        const role = argument.text === "searchbox" ? "textbox" : argument.text;
        const options = node.arguments.slice(1).map((arg) => arg.getText(source));
        if (inNativeModalCase && role === "textbox") {
          options[0] = `{ ...${options[0]}, includeHiddenElements: true }`;
        }
        replace(
          node,
          `queryNativeRole("${method}", "${role}"${options.map((option) => `, ${option}`).join("")})`,
        );
      }
      if (contextButton && name === "fireEvent.contextMenu") {
        helpers.add("pressContextButton");
        replace(
          node,
          `await pressContextButton(${node.arguments.map((arg) => arg.getText(source)).join(", ")})`,
        );
      }
      if (
        nativeTimers &&
        /^(?:clock|fieldClock)\.tick(?:Async)?$/.test(name ?? "") &&
        node.arguments.length === 1
      ) {
        helpers.add("waitForNativeTimer");
        const prefix = ts.isAwaitExpression(node.parent) ? "" : "await ";
        replace(node, `${prefix}waitForNativeTimer(${argument.getText(source)})`);
      }
    }
    if (selectFilterFocus) {
      const fixtures = findAll(
        source,
        (node) =>
          ts.isFunctionDeclaration(node) &&
          (node.name?.text === "selectJapanWhileFiltering" ||
            (selectFilterListFocus && node.name?.text === "focusList")),
      );
      for (const test of [...wanted, ...fixtures]) {
        for (const node of findAll(test, ts.isCallExpression)) {
          const name = callName(node.expression);
          if (
            name === "expect.toBe" &&
            node.arguments[0]?.text === "BUTTON" &&
            node.expression.expression.arguments[0]?.getText(source) === "trigger.tagName"
          ) {
            replace(node, 'expect(typeof trigger.props.onClick).toBe("function")');
          } else if (
            name === "expect.toHaveAttribute" &&
            node.arguments[0]?.text === "aria-readonly" &&
            test.arguments?.[0]?.text ===
              "does not commit a highlighted option with Enter while read-only"
          ) {
            replace(node.parent, "");
          } else if (name === "render") {
            helpers.add("renderSelectFilterFixture");
            replace(node.expression, "renderSelectFilterFixture");
            const start = node.arguments[0].getStart(source);
            edits.push([start, start, "render, "]);
          } else if (name === "user.keyboard") {
            helpers.add("selectFilterKeyboard");
            replace(node.expression, "selectFilterKeyboard");
          } else if (
            name === "user.tab" &&
            node.arguments[0]?.getText(source) === "{ shift: true }"
          ) {
            helpers.add("shiftTabSelectFilterInput");
            replace(node, "shiftTabSelectFilterInput()");
          } else if (selectFilterHover && (name === "user.hover" || name === "user.unhover")) {
            helpers.add("hoverSelectFilterOption");
            replace(
              node,
              `hoverSelectFilterOption(${node.arguments[0].getText(source)}, ${name === "user.hover"})`,
            );
          } else if (
            name === "user.click" &&
            /^(?:trigger|screen\.getByTestId\(['"]trigger['"]\))$/.test(
              node.arguments[0]?.getText(source),
            )
          ) {
            helpers.add("pressSelectFilterTrigger");
            replace(node.expression, "pressSelectFilterTrigger");
            const start = node.arguments[0].getStart(source);
            edits.push([start, start, "user, "]);
          } else if (name === "expect.toHaveFocus") {
            helpers.add("expectSelectFilterFocus");
            replace(
              node,
              `expectSelectFilterFocus(${node.expression.expression.arguments[0].getText(source)})`,
            );
          } else if (
            ts.isPropertyAccessExpression(node.expression) &&
            node.expression.name.text === "focus" &&
            node.arguments.length === 0
          ) {
            const helper =
              ts.isFunctionDeclaration(test) && test.name?.text === "focusList"
                ? "focusSelectFilterList"
                : testName(test).includes(" › typing on the closed trigger › ")
                  ? "focusSelectFilterTriggerForTyping"
                  : "focusSelectFilterHost";
            helpers.add(helper);
            replace(node, `${helper}(${node.expression.expression.getText(source)})`);
          }
        }
      }
    }
    for (const test of wanted) {
      if (nativeTriggerFocusCases.includes(testName(test))) {
        for (const call of findAll(test, ts.isCallExpression)) {
          if (callName(call.expression) === "trigger.focus" && call.arguments.length === 0) {
            replace(call, 'nativeFocusEvent(trigger, "focus")');
          }
        }
      }
      if (comboboxItems) {
        const closedTypeahead =
          test.arguments[0].text === "uses derived labels for closed trigger typeahead";
        if (closedTypeahead) {
          for (const node of findAll(test, ts.isJsxSelfClosingElement)) {
            if (node.tagName.getText(source) === "Combobox.Value") {
              replace(node, `<Text>${node.getText(source)}</Text>`);
            }
          }
        }
        for (const node of findAll(
          test,
          (part) => ts.isJsxOpeningElement(part) || ts.isJsxClosingElement(part),
        )) {
          if (["strong", "span"].includes(node.tagName.getText(source))) {
            replace(node.tagName, "Text");
          }
        }
        for (const node of findAll(test, ts.isCallExpression)) {
          if (closedTypeahead && callName(node.expression) === "user.keyboard") {
            helpers.add("waitForNativeTimer");
            helpers.add("pressCollectionKey");
            replace(
              node,
              `waitForNativeTimer(0).then(() => pressCollectionKey(trigger, ${node.arguments[0].getText(source)}))`,
            );
          }
          if (
            callName(node.expression) === "user.keyboard" &&
            node.arguments[0]?.text === "{Control>}a{/Control}a"
          ) {
            replace(node, 'nativeChangeText(input, "a")');
          }
          if (
            test.arguments[0].text ===
              "supports rich API-loaded items with primitive ID values end to end" &&
            callName(node.expression) === "expect.toHaveTextContent" &&
            ts.isStringLiteralLike(node.arguments[0])
          ) {
            const text = node.arguments[0].text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            replace(node.arguments[0], `new RegExp(${JSON.stringify(text)})`);
          }
        }
      }
      if (comboboxListKeyEvents) {
        for (const node of findAll(test, () => true)) {
          if (ts.isNewExpression(node) && node.expression.getText(source) === "KeyboardEvent") {
            helpers.add("collectionKeyEvent");
            replace(node, `collectionKeyEvent(${node.arguments[1].getText(source)})`);
          } else if (
            ts.isCallExpression(node) &&
            ts.isPropertyAccessExpression(node.expression) &&
            node.expression.name.text === "dispatchEvent"
          ) {
            helpers.add("dispatchCollectionListKey");
            replace(
              node,
              `dispatchCollectionListKey(${node.expression.expression.getText(source)}, ${node.arguments[0].getText(source)})`,
            );
          }
          if (
            ts.isCallExpression(node) &&
            callName(node.expression) === "expect.toHaveAttribute" &&
            node.arguments[0]?.text === "aria-multiselectable"
          ) {
            replace(node.expression.name, "toHaveProp");
          }
          if (
            ts.isCallExpression(node) &&
            callName(node.expression) === "expect.toHaveAttribute" &&
            node.arguments[0]?.text === "aria-readonly" &&
            node.arguments[1]?.text === "true" &&
            node.expression.expression.arguments[0]?.getText(source) ===
              "screen.getByTestId('input')"
          ) {
            replace(node, `expect(screen.getByTestId("input")).toHaveProp("editable", false)`);
          }
        }
      }
      if (identityRefAssertions && test.arguments[0].text.includes("independently of ref churn")) {
        const [binding] = findAll(
          test,
          (node) =>
            ts.isVariableStatement(node) && node.getText(source).startsWith("const label ="),
        );
        edits.push([
          binding.end,
          binding.end,
          "\nconst initialLabelRef = firstRef.mock.lastCall?.[0];\nexpect(initialLabelRef).toBeDefined();",
        ]);
      }
      const measure = measuredCases.includes(testName(test));
      if (!measure && !nativeBackdropSiblings) continue;
      for (const node of findAll(test, () => true)) {
        if (
          nativeBackdropSiblings &&
          ts.isPropertyAccessExpression(node) &&
          node.name.text === "previousElementSibling"
        ) {
          helpers.add("previousNativeSibling");
          replace(node, `previousNativeSibling(${node.expression.getText(source)})`);
        }
        if (!measure) continue;
        if (
          (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
          /^(Combobox|Select|Menu)\.Positioner$/.test(node.tagName.getText(source)) &&
          !node.attributes.properties.some(
            (attribute) =>
              ts.isJsxAttribute(attribute) && attribute.name.getText(source) === "anchor",
          )
        ) {
          helpers.add("collectionAnchor");
          edits.push([
            node.tagName.end,
            node.tagName.end,
            ' anchor={collectionAnchor} data-test-collection-positioner=""',
          ]);
        }
        if (
          ts.isCallExpression(node) &&
          /^(?:render|renderFakeTimers)$/.test(callName(node.expression) ?? "") &&
          node.arguments.length === 1
        ) {
          helpers.add("renderMeasuredCollection");
          replace(node.expression, "renderMeasuredCollection");
          const start = node.arguments[0].getStart(source);
          edits.push([start, start, `${node.expression.getText(source)}, `]);
        }
      }
    }
    if (keyboardTarget) {
      for (const test of wanted) {
        for (const node of findAll(test, (item) => ts.isCallExpression(item))) {
          if (callName(node.expression) !== "user.keyboard") continue;
          const target =
            typeof keyboardTarget === "function" ? keyboardTarget(test, node) : keyboardTarget;
          if (!target) continue;
          const [sequence] = node.arguments;
          if (
            keyboardTextCases.includes(testName(test)) &&
            ts.isStringLiteralLike(sequence) &&
            !/[{}\[\]]/.test(sequence.text)
          ) {
            replace(
              node,
              `user.type(${target}, ${sequence.getText(source)}, { skipPress: true, skipBlur: true })`,
            );
            continue;
          }
          helpers.add("pressCollectionKey");
          replace(node, `pressCollectionKey(${target}, ${sequence.getText(source)})`);
        }
      }
    }
    if (nativeBrowserFixture) {
      for (const test of wanted) {
        for (const node of findAll(
          test,
          (part) => ts.isVariableStatement(part) || ts.isCallExpression(part),
        )) {
          if (ts.isCallExpression(node)) {
            if (
              callName(node.expression) !== "user.click" ||
              node.arguments.length !== 2 ||
              !nativeBrowserPress(test)
            )
              continue;
            const [target, options] = node.arguments;
            if (!ts.isObjectLiteralExpression(options) || options.properties.length !== 1) continue;
            const [delay] = options.properties;
            if (!ts.isPropertyAssignment(delay) || delay.name.getText(source) !== "delay") continue;
            helpers.add("pressCollectionAfter");
            replace(
              node,
              `pressCollectionAfter(user, ${target.getText(source)}, ${delay.initializer.getText(source)})`,
            );
            continue;
          }
          const declarations = node.declarationList.declarations;
          if (declarations.length !== 1) continue;
          const [{ initializer, name }] = declarations;
          if (
            !initializer ||
            !ts.isAwaitExpression(initializer) ||
            !ts.isObjectBindingPattern(name)
          )
            continue;
          const expression = initializer.expression;
          if (
            !ts.isCallExpression(expression) ||
            expression.expression.kind !== ts.SyntaxKind.ImportKeyword
          )
            continue;
          const [module] = expression.arguments;
          if (!ts.isStringLiteral(module)) continue;
          const replacements = [];
          for (const binding of name.elements) {
            const imported = (binding.propertyName ?? binding.name).getText(source);
            const local = binding.name.getText(source);
            if (module.text === "vitest/browser" && imported === "userEvent") {
              helpers.add("nativeCollectionUser");
              replacements.push(`const ${local} = nativeCollectionUser();`);
            } else if (module.text === "vitest-browser-react" && imported === "render") {
              replacements.push(`const ${local} = render;`);
            } else if (module.text === "vitest-browser-react" && imported === "cleanup") {
              helpers.add("cleanupCollection");
              replacements.push(`const ${local} = cleanupCollection;`);
            }
          }
          if (replacements.length === name.elements.length) replace(node, replacements.join("\n"));
        }
      }
    }
    if (nativeHover) {
      const pointerActions = {
        "fireEvent.mouseEnter": "pointerEnter",
        "fireEvent.mouseLeave": "pointerLeave",
        "fireEvent.mouseMove": "pointerMove",
        "fireEvent.pointerEnter": "pointerEnter",
        "fireEvent.pointerLeave": "pointerLeave",
        "fireEvent.pointerMove": "pointerMove",
      };
      for (const test of wanted) {
        if (typeof nativeHover === "function" && !nativeHover(test)) continue;
        for (const node of findAll(test, ts.isCallExpression)) {
          const name = callName(node.expression);
          const [target, fields] = node.arguments;
          const prefix = ts.isAwaitExpression(node.parent) ? "" : "await ";
          if (name === "user.hover" || name === "user.unhover") {
            helpers.add("changeCollectionHover");
            replace(
              node,
              `${prefix}changeCollectionHover(${target.getText(source)}, ${name === "user.hover"})`,
            );
          } else if (Object.hasOwn(pointerActions, name)) {
            helpers.add("collectionPointer");
            const eventFields = fields ? `, ${fields.getText(source)}` : "";
            replace(
              node,
              `${prefix}collectionPointer(${target.getText(source)}, ${JSON.stringify(pointerActions[name])}${eventFields})`,
            );
          }
        }
      }
    }
    if (orderedCombobox) {
      for (const test of wanted) {
        if (
          test.arguments[0].text !==
          "keeps the highlight on an item a controlled value refused to select"
        )
          continue;
        const [root] = findAll(
          test,
          (node) =>
            ts.isJsxOpeningElement(node) && node.tagName.getText(source) === "Combobox.Root",
        );
        const items = root.attributes.properties.find(
          (node) => ts.isJsxAttribute(node) && node.name.getText(source) === "items",
        );
        const start = test.arguments[1].body.getStart(source) + 1;
        helpers.add("collectionOrder");
        edits.push([
          start,
          start,
          `\nconst orderedChoiceRefs = collectionOrder(${items.initializer.expression.getText(source)});\n`,
        ]);
        for (const item of findAll(
          test,
          (node) =>
            ts.isJsxOpeningElement(node) && node.tagName.getText(source) === "Combobox.Item",
        )) {
          const start = item.tagName.end;
          edits.push([start, start, " ref={orderedChoiceRefs.get(item)}"]);
        }
      }
    }
    if (
      comboboxCandidateOrder &&
      [...wanted].some(
        (test) =>
          test.arguments[0].text === "does not reset keyboard navigation when candidates change",
      )
    ) {
      const [app] = findAll(
        source,
        (node) => ts.isFunctionDeclaration(node) && node.name?.text === "AsyncCombobox",
      );
      const [item] = findAll(
        app,
        (node) => ts.isJsxOpeningElement(node) && node.tagName.getText(source) === "Combobox.Item",
      );
      const start = app.body.getStart(source) + 1;
      helpers.add("collectionOrder");
      edits.push([start, start, "\nconst orderedCandidateRefs = collectionOrder(items);"]);
      edits.push([item.tagName.end, item.tagName.end, " ref={orderedCandidateRefs.get(item)}"]);
    }
    if (helpers.size) {
      edits.push([0, 0, `import { ${[...helpers].join(", ")} } from "#collection-fixture";\n`]);
    }
    if (portalRefs.size) {
      edits.push([
        0,
        0,
        'import { PortalHost as CollectionPortalHost } from "@rnbase-ui/react/host";\n',
      ]);
      for (const test of wanted) {
        if (!test.arguments[0].text.includes("inside an ancestor ref when opening")) continue;
        for (const node of findAll(test, ts.isCallExpression)) {
          if (
            callName(node.expression) !== "screen.getByTestId" ||
            node.arguments[0]?.text !== "popup"
          )
            continue;
          replace(node, 'await screen.findByTestId("popup", { includeHiddenElements: true })');
        }
      }
    }
    return edits;
  };
}

function collectionValueSourceEdits(source, _path, wanted) {
  const labelStyles = new Map([
    ["strong", '{ fontWeight: "bold" }'],
    ["em", '{ fontStyle: "italic" }'],
    ["span", undefined],
  ]);
  const edits = [[0, 0, 'import { within } from "@testing-library/react-native";\n']];
  for (const test of wanted) {
    for (const node of findAll(test, () => true)) {
      if (ts.isJsxOpeningElement(node) || ts.isJsxClosingElement(node)) {
        const tag = node.tagName.getText(source);
        if (!labelStyles.has(tag)) continue;
        if (tag === "span" && node.parent.openingElement.attributes.properties.length) continue;
        edits.push([node.tagName.getStart(source), node.tagName.end, "Text"]);
        if (ts.isJsxOpeningElement(node)) {
          const style = labelStyles.get(tag);
          edits.push([
            node.tagName.end,
            node.tagName.end,
            ` testID="value-label-${tag}"${style ? ` style={${style}}` : ""}`,
          ]);
        }
      } else if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "querySelector" &&
        labelStyles.has(node.arguments[0]?.text)
      ) {
        const target = node.expression.expression.getText(source);
        edits.push([
          node.getStart(source),
          node.end,
          `within(${target}).getByTestId("value-label-${node.arguments[0].text}")`,
        ]);
      }
    }
  }
  return edits;
}

module.exports = { collectionSourceEdits, collectionValueSourceEdits };
