const ts = require("typescript-js");
const { callName, findAll, testName } = require("#upstream");

const root = "<Menu.Root /> › when using $name › ";
const keyboard = `${root}keyboard navigation › `;
const typeahead = `${keyboard}text navigation › `;
const focusManagement = `${root}focus management › `;
const menuKeyboardCases = [
  "<Menu.Root /> › opening › highlights the first item when the items render a microtask after a keyboard opening",
  `${keyboard}navigates across grouped items with arrow keys and text`,
  `${keyboard}changes the highlighted item using the Home and End keys`,
  `${typeahead}does not trigger the onClick event when Space is pressed during text navigation`,
  `${typeahead}does not open a submenu when pressing Space during a typeahead session`,
  `${typeahead}opens a focused submenu trigger with Space when not typing`,
  `${typeahead}matches "Item 2" after "Item " currently matches "Item 1"`,
  `${typeahead}matches a submenu trigger label after a space + numeric suffix`,
  `${root}nested menus › opens a nested menu of a $orientation $direction menu with $openKey key and closes it with $closeKey`,
  `${focusManagement}focuses the trigger after the menu is closed`,
  `${focusManagement}focuses the trigger after the menu is closed but not unmounted`,
  `${root}prop: actionsRef › unmounts the menu when the \`unmount\` method is called`,
  "<Menu.Root /> › prop: disabled › does not highlight items with text navigation when controlled open",
  "<Menu.Root /> › dynamic items › skips null items when navigating",
  "<Menu.Root /> › prop: onItemHighlighted › passes the keydown event for keyboard highlights",
  "<Menu.Root /> › prop: onItemHighlighted › passes the keydown event for typeahead highlights",
  "<Menu.Root /> › prop: onItemHighlighted › reporting after the callback or the list changes › reports highlights correctly after onItemHighlighted is removed and added back",
  "<Menu.Root /> › data-instant with a controlled `open` prop › keeps the instant type of a close request the parent accepts",
  "<Menu.Root /> › data-instant with a controlled `open` prop › drops the instant type of the open request when the prop closes the popup",
  "<Menu.Root /> › data-instant with a controlled `open` prop › drops the instant type of a dismissal when the prop reopens the popup",
  "<Menu.Root /> › open change requests › reports the committed active trigger for a close that carries no trigger",
];
const filter = "<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> › ";
const filtering = `${filter}filtering › `;
const filterNavigation = `${filter}keyboard navigation › `;
const filterQueryNavigation = `${filterNavigation}resets the highlight when the query changes and rebuilds it from the first match`;
const menuFilterKeyboardCases = [
  `${filtering}keeps Home and End as caret keys until an item is highlighted`,
  `${filtering}keeps the caret keys while a query is highlighted automatically`,
  `${filtering}keeps the caret keys after navigating to an item while the query is not empty`,
  `${filtering}cross-axis arrow keys with a query › opens the highlighted submenu with ArrowRight only from the end of the text`,
  `${filtering}cross-axis arrow keys with a query › closes the submenu with ArrowLeft only from the start of the text`,
  `${filtering}uses Home and End for list navigation after an item is highlighted`,
  `${filterNavigation}walks the list with the arrow keys and releases the highlight at the end`,
  `${filterNavigation}starts navigation from the top again after closing and reopening`,
  `${filterNavigation}keeps the highlight index in step with the highlighted item after the input is refocused`,
  filterQueryNavigation,
  `${filter}typeahead › does not move the highlight while typing into the input`,
];
const menuScopingKeyboardCases = [
  `${filter}filters a submenu that uses FilterSubmenuRoot`,
  `${filter}enters and leaves a plain submenu with the cross-axis keys from the input`,
  "independent menu focus inside a filterable menu › focus navigation › closes the popup with Escape and returns focus to the trigger",
  "independent menu focus inside a filterable menu › focus navigation › leaves a filterable submenu accessible inside its parent",
];
const submenu =
  "<Menu.FilterProvider><Menu.SubmenuRoot/></Menu.FilterProvider> › inside a plain parent menu › ";
const menuSubmenuKeyboardCases = [
  `${submenu}closes with Escape and returns focus to the highlighted trigger`,
  `${submenu}opens with the cross-axis key and focuses the submenu input`,
  `${submenu}closes with the cross-axis close key and returns focus to the trigger`,
  `${submenu}hands the cursor back to the submenu input when the open key repeats`,
  `${submenu}moves along the parent list with the main-axis keys`,
  `${submenu}leaves a key that is neither an axis nor an activation key to the parent`,
];
const menuItemKeyboardCases = [
  "<Menu.Item /> › preserves focus moved by onClick after $press activation",
  "<Menu.Item /> › disabled state › skips a natively disabled item during keyboard navigation",
];
const menuTriggerKeyboardCases = [
  "<Menu.Trigger /> › preventBaseUIHandler › prevents opening the menu with keyboard when `preventBaseUIHandler` is called in onClick",
];

const menubar = "<Menubar /> › when using $name › ";
const menubarKeys = `${menubar}keyboard interactions › `;
const menubarKeyboardCases = [
  `${menubarKeys}should navigate between menubar items with arrow keys`,
  `${menubarKeys}moves focus to the first and last triggers with Home and End`,
  `${menubarKeys}should open the menu with Space key`,
  `${menubarKeys}should close the menu with Escape key`,
  `${menubarKeys}should navigate between menus using left/right arrow keys when menus are open`,
  `${menubar}prop: loopFocus › when loopFocus == true › should loop around to the first item after the last one`,
  `${menubar}prop: loopFocus › when loopFocus == true › should loop around to the last item after the first one`,
  `${menubar}prop: loopFocus › when loopFocus == false › should stay on the last item when navigating beyond it`,
  `${menubar}prop: loopFocus › when loopFocus == false › should stay on the first item when navigating before it`,
  `${menubar}role › moves between triggers with the main-axis arrow keys when vertical`,
  "filterable menubar menus › preserves %s trigger navigation",
];

const menuNativeKeyboardCases = new Set([
  ...menuKeyboardCases,
  ...menuFilterKeyboardCases,
  ...menuScopingKeyboardCases,
  ...menuSubmenuKeyboardCases,
  ...menuItemKeyboardCases,
  ...menuTriggerKeyboardCases,
  ...menubarKeyboardCases,
]);

const pointerPressCases = new Set([
  menuItemKeyboardCases[0],
  `${focusManagement}focuses the trigger after the menu is closed`,
  `${focusManagement}focuses the trigger after the menu is closed but not unmounted`,
]);

function menuKeyboardEdits(source, _path, wanted) {
  const tests = [...wanted].filter((node) => menuNativeKeyboardCases.has(testName(node)));
  if (!tests.length) return [];
  const edits = [
    [
      0,
      0,
      'import { observeMenuHost, renderMenuKeyboard, expectMenuFocus, focusMenuHost, requestMenuHostFocus, blurMenuHost, pressMenuKeys, pressMenuPointer, menuCaret, selectMenuCaret, expectMenuKeyboardPayload, expectMenuCallbackHost, menuCallbackHost } from "#menu-keyboard-fixture";\nimport { isHiddenFromAccessibility } from "@testing-library/react-native";\n',
    ],
  ];
  const replace = (node, replacement) => edits.push([node.getStart(source), node.end, replacement]);
  const text = (node) => node.getText(source);
  const menuHosts = new Set([
    "Menu.Trigger",
    "Menu.Item",
    "Menu.CheckboxItem",
    "Menu.RadioItem",
    "Menu.SubmenuTrigger",
    "Menu.Popup",
    "Menu.List",
    "Menu.Input",
    "textarea",
  ]);

  for (const node of findAll(
    source,
    (item) => ts.isJsxOpeningElement(item) || ts.isJsxSelfClosingElement(item),
  )) {
    const tag = text(node.tagName);
    if (tag === "Menu.Positioner") {
      edits.push([node.tagName.end, node.tagName.end, ' data-test-collection-positioner=""']);
    } else if (menuHosts.has(tag)) {
      const attribute = (name) =>
        node.attributes.properties.find(
          (prop) => ts.isJsxAttribute(prop) && text(prop.name) === name,
        );
      if (attribute("ref")) continue;
      const key = (attribute("data-testid") ?? attribute("key"))?.initializer;
      const id = `"menu-host-${node.getStart(source)}"${
        key && ts.isJsxExpression(key) ? ` + ":" + (${text(key.expression)})` : ""
      }`;
      if (tag === "textarea") {
        replace(node.tagName, "TextInput");
        if (ts.isJsxOpeningElement(node)) replace(node.parent.closingElement.tagName, "TextInput");
      }
      edits.push([
        node.tagName.end,
        node.tagName.end,
        ` data-test-menu-host={${id}} ref={observeMenuHost(${id}, ${tag === "Menu.Input" || tag === "textarea"})}`,
      ]);
    }
  }

  const keyboardHelpers = findAll(
    source,
    (node) =>
      ts.isFunctionDeclaration(node) &&
      ["openWithKeyboard", "renderControlled"].includes(node.name?.text),
  );
  for (const test of [...tests, ...keyboardHelpers]) {
    const title = ts.isCallExpression(test) ? testName(test) : undefined;
    if (pointerPressCases.has(title)) {
      for (const node of findAll(test, ts.isJsxSelfClosingElement)) {
        if (text(node.tagName) === "input") replace(node, "<TextInput />");
      }
    }
    for (const node of findAll(test, ts.isPropertyAccessExpression)) {
      if (node.name.text === "selectionStart" || node.name.text === "selectionEnd") {
        replace(
          node,
          `menuCaret(${text(node.expression)}, "${node.name.text === "selectionStart" ? "start" : "end"}")`,
        );
      } else if (node.name.text === "value" && text(node.expression) === "input") {
        replace(node, "input.props.value");
      } else if (
        node.name.text === "id" &&
        ts.isElementAccessExpression(node.expression) &&
        text(node.expression.expression) === "items"
      ) {
        replace(node, `nativeHostId(${text(node.expression)})`);
      }
    }
    const calls = findAll(test, ts.isCallExpression);
    // The post-query ArrowDown must have a real editor binding on Android.
    const afterQuery =
      title === filterQueryNavigation
        ? calls.findLast((call) => callName(call.expression) === "user.keyboard")
        : undefined;
    for (const call of calls) {
      const name = callName(call.expression);
      const [arg] = call.arguments;
      if (["render", "renderFakeTimers"].includes(name) && call.arguments.length === 1) {
        replace(call.expression, "renderMenuKeyboard");
        edits.push([arg.getStart(source), arg.getStart(source), `${name}, `]);
      } else if (name === "ReactDOM.flushSync" && call.arguments.length === 1) {
        replace(call, `(${text(arg)})()`);
      } else if (name === "user.keyboard" || name === "userEvent.keyboard") {
        replace(call.expression, "pressMenuKeys");
        if (call === afterQuery) {
          edits.push([arg.end, arg.end, ", { requireEditorBinding: true }"]);
        }
      } else if (name === "user.click" && pointerPressCases.has(title)) {
        replace(call.expression, "pressMenuPointer");
      } else if (
        name === "expect.toHaveBeenLastCalledWith" &&
        text(call.expression.expression.arguments[0]) === "onItemHighlighted" &&
        text(arg) === "one"
      ) {
        replace(arg, "menuCallbackHost(one)");
      } else if (name === "isHiddenFromAssistiveTechnology") {
        replace(call.expression, "isHiddenFromAccessibility");
      } else if (name?.endsWith(".setSelectionRange")) {
        replace(
          call,
          `${ts.isAwaitExpression(call.parent) ? "" : "await "}selectMenuCaret(${text(call.expression.expression)}, ${call.arguments.map(text).join(", ")})`,
        );
      } else if (name?.endsWith(".toBeInstanceOf") && arg?.getText(source) === "KeyboardEvent") {
        replace(
          call,
          `expectMenuKeyboardPayload(${text(call.expression.expression.arguments[0])})`,
        );
      } else if (
        ts.isPropertyAccessExpression(call.expression) &&
        call.expression.name.text === "toBe" &&
        ts.isCallExpression(call.expression.expression) &&
        text(call.expression.expression.arguments[0]).endsWith(".trigger") &&
        arg
      ) {
        replace(
          call,
          `expectMenuCallbackHost(${text(call.expression.expression.arguments[0])}, ${text(arg)})`,
        );
      } else if (ts.isPropertyAccessExpression(call.expression) && call.arguments.length === 0) {
        const { expression: target, name: operation } = call.expression;
        if (operation.text === "focus") {
          let owner = call.parent;
          while (owner && !ts.isFunctionLike(owner)) owner = owner.parent;
          const asynchronous = owner?.modifiers?.some(
            (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
          );
          const handler = asynchronous ? "focusMenuHost" : "requestMenuHostFocus";
          replace(
            call,
            `${asynchronous && !ts.isAwaitExpression(call.parent) ? "await " : ""}${handler}(${text(target)})`,
          );
        } else if (operation.text === "blur") {
          replace(
            call,
            `${ts.isAwaitExpression(call.parent) ? "" : "await "}blurMenuHost(${text(target)})`,
          );
        } else if (operation.text === "toHaveFocus") {
          const negated = ts.isPropertyAccessExpression(target) && target.name.text === "not";
          const expectCall = negated ? target.expression : target;
          if (ts.isCallExpression(expectCall) && callName(expectCall.expression) === "expect") {
            replace(call, `expectMenuFocus(${text(expectCall.arguments[0])}, ${negated})`);
          }
        }
      }
    }
  }
  return edits;
}

module.exports = {
  menuKeyboardCases,
  menuFilterKeyboardCases,
  menuScopingKeyboardCases,
  menuSubmenuKeyboardCases,
  menuItemKeyboardCases,
  menuTriggerKeyboardCases,
  menubarKeyboardCases,
  menuNativeKeyboardCases,
  menuKeyboardEdits,
};
