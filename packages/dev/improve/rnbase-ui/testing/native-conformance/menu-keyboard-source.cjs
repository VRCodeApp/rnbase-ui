const ts = require("typescript-js");
const { callName, findAll, testName } = require("#upstream");

const root = "<Menu.Root /> › when using $name › ";
const keyboard = `${root}keyboard navigation › `;
const typeahead = `${keyboard}text navigation › `;
const focusManagement = `${root}focus management › `;
const closeParent = `${root}prop: closeParentOnEsc › `;
const collectionHighlightCase =
  "<Menu.Root /> › prop: onItemHighlighted › reporting after the callback or the list changes › does not report a stale highlight reason for a later list change";
const hoverRoot = `${root}prop: openOnHover › `;
const hoverHighlight = "<Menu.Root /> › prop: highlightItemOnHover › ";
const highlightOnMove = `${hoverHighlight}highlights an item on mouse move by default`;
const controlledHoverClose = `${root}controlled open interactions › closes after hovering out of a popup opened by its trigger`;
const openRequests = "<Menu.Root /> › open change requests › ";
const menuHoverCases = [
  `${root}hover close › does not close after hovering out of a popup opened without trigger hover`,
  `${root}controlled open interactions › does not close after hovering out of a popup opened externally`,
  controlledHoverClose,
  `${hoverRoot}opens when the trigger is hovered and closes when it is no longer hovered`,
  `${hoverRoot}cancels a pending hover open when the \`close\` action is called`,
  `${hoverRoot}opens the submenu on hover with zero delay`,
  highlightOnMove,
  `${hoverHighlight}does not highlight items from mouse movement when disabled`,
  `${openRequests}reports a close after the parent declined a hover open without canceling it`,
  `${openRequests}does not report a close after the parent canceled a hover open`,
];
const menuRovingCases = [
  `${typeahead}changes the highlighted item`,
  `${typeahead}skips natively disabled items in text navigation`,
  `${typeahead}changes the highlighted item using text navigation on label prop`,
  `${typeahead}skips the non-stringifiable items`,
  `${typeahead}navigate to options with diacritic characters`,
  `${typeahead}navigate to next options that begin with diacritic characters`,
  `${focusManagement}focuses the first item after the menu is opened by keyboard`,
  `${focusManagement}focuses the first item when down arrow key opens the menu`,
  `${focusManagement}focuses the last item when up arrow key opens the menu`,
];
const menuKeyboardCases = [
  ...menuRovingCases,
  ...menuHoverCases,
  "<Menu.Root /> › opening › highlights the first item when the items render a microtask after a keyboard opening",
  `${keyboard}changes the highlighted item using the arrow keys`,
  `${keyboard}includes disabled items during keyboard navigation`,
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
  `${closeParent}does not close the parent menu when the Escape key is pressed by default`,
  `${closeParent}closes the parent menu when the Escape key is pressed  if \`closeParentOnEsc=true\``,
  `${root}prop: actionsRef › unmounts the menu when the \`unmount\` method is called`,
  "<Menu.Root /> › prop: disabled › does not highlight items with text navigation when controlled open",
  "<Menu.Root /> › dynamic items › skips null items when navigating",
  "<Menu.Root /> › trigger render cost › does not re-render the trigger while navigating the list",
  "<Menu.Root /> › prop: onItemHighlighted › passes the keydown event for keyboard highlights",
  "<Menu.Root /> › prop: onItemHighlighted › passes the keydown event for typeahead highlights",
  collectionHighlightCase,
  "<Menu.Root /> › prop: onItemHighlighted › reporting after the callback or the list changes › reports highlights correctly after onItemHighlighted is removed and added back",
  "<Menu.Root /> › data-instant with a controlled `open` prop › keeps the instant type of a close request the parent accepts",
  "<Menu.Root /> › data-instant with a controlled `open` prop › drops the instant type of the open request when the prop closes the popup",
  "<Menu.Root /> › data-instant with a controlled `open` prop › drops the instant type of a dismissal when the prop reopens the popup",
  `${openRequests}reports the committed active trigger for a close that carries no trigger`,
  `${openRequests}reports two identical requests made in one tick twice`,
  `${openRequests}ignores a request made before the root has mounted`,
  `${openRequests}accepts a request made after the root has mounted in the same commit`,
  `${openRequests}ignores a request identical to the open state the root committed`,
  `${openRequests}ignores a close request while the menu is already closed`,
  `${openRequests}drops a request made after the root unmounts`,
  `${openRequests}resets allowMouseEnter once the menu unmounts after closing`,
  `${openRequests}marks a close without a reason as a dismissal`,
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
  `${filtering}leaves the uncontrolled query and visible items unchanged when a change is canceled`,
  `${filtering}clears a positional highlight when a controlled query replaces the visible item`,
  `${filtering}supports a detached trigger in a filterable menu`,
  `${filterNavigation}walks the list with the arrow keys and releases the highlight at the end`,
  `${filterNavigation}starts navigation from the top again after closing and reopening`,
  `${filterNavigation}keeps the highlight index in step with the highlighted item after the input is refocused`,
  filterQueryNavigation,
  `${filter}typeahead › does not move the highlight while typing into the input`,
  `${filter}keeps the query when the popup-close reset is canceled`,
  `${filter}does not set aria-selected on highlighted items outside WebKit`,
  `${filter}handle › opens from a trigger rendered outside the root`,
  `${filter}with a Viewport › keeps real focus on the input while the cursor moves through the list`,
];
const menuScopingKeyboardCases = [
  `${filter}filters a submenu that uses FilterSubmenuRoot`,
  `${filter}enters and leaves a plain submenu with the cross-axis keys from the input`,
  `${filter}prop: onItemHighlighted › keeps the highlight when an item is appended after reopening from a filtered session`,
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
  "<Menu.Item /> › disabled state › can be focused but not interacted with when disabled",
];
const checkbox = "<Menu.CheckboxItem /> › ";
const menuCheckboxKeyboardCases = [
  `${checkbox}state management › toggles the checked state when Space is pressed`,
  `${checkbox}state management › toggles with Space after closing during typeahead and reopening`,
  `${checkbox}state management › does not toggle when Space is pressed during an active typeahead session`,
  `${checkbox}state management › toggles the checked state when Enter is pressed`,
  `${checkbox}state management › keeps the state when closed and reopened`,
  `${checkbox}prop: focusableWhenDisabled › can be focused but not interacted with when disabled`,
];
const radio = "<Menu.RadioItem /> › ";
const menuRadioKeyboardCases = [
  `${radio}state management › selects the item when $key is pressed`,
  `${radio}state management › does not select when Space is pressed during an active typeahead session`,
  `${radio}prop: focusableWhenDisabled › can be focused but not interacted with when a radio group is disabled`,
  `${radio}can be focused but not interacted with when individual items are disabled`,
];
const menuTriggerKeyboardCases = [
  "<Menu.Trigger /> › preventBaseUIHandler › prevents opening the menu with keyboard when `preventBaseUIHandler` is called in onClick",
  "<Menu.Trigger /> › keyboard navigation › opens the menu when pressing $key on a $buttonType button",
];
const triggerPointerCancellation =
  "<Menu.Trigger /> › preventBaseUIHandler › prevents opening the menu with a mouse when `preventBaseUIHandler` is called in onMouseDown";
const disabledTrigger = "<Menu.Trigger /> › prop: disabled › should render a disabled button";

const initialHighlight = "filterable menu initial highlight › ";
const menuInitialHighlightCases = [
  `${initialHighlight}highlights the $position enabled action when $key opens the menu`,
  `${initialHighlight}clears the initial highlight when typing and permits an empty result`,
  `${initialHighlight}does not focus the input when opened on hover`,
  `${initialHighlight}highlights the first action again when reopening`,
];

const menuList = "<Menu.List /> › ";
const focusedList = `${menuList}keys on a focused list › `;
const listSemantics = "filterable menu list semantics › ";
const horizontalList = `${listSemantics}horizontal list without autoHighlight › `;
const menuListKeyboardCases = [
  `${menuList}replays keys from an item that holds real focus and activates on Enter`,
  `${menuList}keeps the highlight when focus returns to the input with autoHighlight="always"`,
  `${menuList}keeps virtual focus on the input without making the list tabbable`,
  `${focusedList}replays navigation keys on the input instead of scrolling`,
  `${focusedList}commits the highlighted item when Enter lands on the list`,
  `${focusedList}still closes the menu with Escape`,
  `${focusedList}hands typing keys back to the input`,
  `${listSemantics}reads an item id when navigating to it`,
  `${listSemantics}exposes horizontal navigation on the menu instead of the dialog`,
  `${horizontalList}enters the results with the vertical arrows after typing`,
  `${horizontalList}enters the results from the end with ArrowUp`,
  `${horizontalList}highlights the first item when opened from the trigger with ArrowDown`,
  "<Menu.List /> in a plain menu › navigates the items with the keyboard",
];
const positioner = "<Menu.Positioner /> › ";
const menuPositionerCases = [
  `${positioner}closes an open submenu with a sibling reason when its controlled parent closes`,
  `${positioner}closes an open submenu with imperativeAction when the parent closes through actionsRef`,
  `${positioner}prop: keepMounted › when keepMounted=true, should keep the content mounted when closed`,
  `${positioner}prop: keepMounted › when keepMounted=false, should unmount the content when closed`,
];

const menubar = "<Menubar /> › when using $name › ";
const menubarKeys = `${menubar}keyboard interactions › `;
const menubarDelayedTouchCases = [
  "<Menubar /> › ignores a delayed touch click immediately after focus opens another menu",
  "<Menubar /> › keeps a controlled menu open on a delayed touch click it ignores, until the cooldown ends",
  "<Menubar /> › closes on a touch item click immediately after focus opens another menu",
];
const menubarNestedPointerCases = [
  `${menubar}hover behavior › should open nested submenus on hover when parent menu is open`,
  `${menubar}hover behavior › should open another menu on hover when a nested submenu is open`,
  `${menubar}closeOnClick on nested items behavior › should respect closeOnClick on nested items when the menu was opened on click`,
  `${menubar}closeOnClick on nested items behavior › should respect closeOnClick on nested items when the menu was opened on hover`,
];
const menubarMixedInputCases = [
  `${menubar}mixed mouse and keyboard interactions › should allow keyboard navigation after opening a menu with mouse click`,
  `${menubar}mixed mouse and keyboard interactions › should allow clicking a menu trigger then navigating to another menu with keyboard`,
];
const menubarOutsideTouch = `${menubar}touch interactions › closes the entire tree on a single outside press after opening a submenu`;
const menubarKeyboardCases = [
  ...menubarDelayedTouchCases,
  ...menubarNestedPointerCases,
  ...menubarMixedInputCases,
  menubarOutsideTouch,
  `${menubarKeys}should navigate between menubar items with arrow keys`,
  `${menubarKeys}moves focus to the first and last triggers with Home and End`,
  `${menubarKeys}should open the menu with Space key`,
  `${menubarKeys}should navigate within the menu using arrow keys`,
  `${menubarKeys}should open the submenu with right arrow key`,
  `${menubarKeys}should close the menu with Escape key`,
  `${menubarKeys}should close submenu with left arrow key and return focus to submenu trigger`,
  `${menubarKeys}closes open submenus when navigating to the next menubar item with ArrowRight`,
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
  ...menuCheckboxKeyboardCases,
  ...menuRadioKeyboardCases,
  ...menuTriggerKeyboardCases,
  triggerPointerCancellation,
  disabledTrigger,
  ...menuInitialHighlightCases,
  ...menuListKeyboardCases,
  ...menuPositionerCases,
  ...menubarKeyboardCases,
]);

const pointerPressCases = new Set([
  triggerPointerCancellation,
  ...menubarMixedInputCases,
  ...menubarNestedPointerCases,
  menuItemKeyboardCases[0],
  `${typeahead}changes the highlighted item using text navigation on label prop`,
  `${focusManagement}focuses the trigger after the menu is closed`,
  `${focusManagement}focuses the trigger after the menu is closed but not unmounted`,
  "<Menu.Root /> › trigger render cost › does not re-render the trigger while navigating the list",
  `${filtering}supports a detached trigger in a filterable menu`,
  `${filter}handle › opens from a trigger rendered outside the root`,
]);

function menuKeyboardEdits(source, _path, wanted) {
  const tests = [...wanted].filter((node) => menuNativeKeyboardCases.has(testName(node)));
  if (!tests.length) return [];
  const edits = [
    [
      0,
      0,
      'import { observeMenuHost, renderMenuKeyboard, expectMenuFocus, focusMenuHost, requestMenuHostFocus, blurMenuHost, pressMenuKeys, pressMenuPointer, releaseMenuTouch, pressOutsideMenu, hoverMenuPointer, moveMenuPointer, sendMenuPointer, menuCaret, selectMenuCaret, expectMenuKeyboardPayload, expectMenuCallbackHost, menuCallbackHost, dispatchMenuHostKey, menuRovingPosition, waitMenuFrame } from "#menu-keyboard-fixture";\nimport { isHiddenFromAccessibility } from "@testing-library/react-native";\n',
    ],
  ];
  if (tests.some((test) => menubarNestedPointerCases.includes(testName(test)))) {
    edits.push([0, 0, 'import { waitForNativeTimer } from "#collection-fixture";\n']);
  }
  const replace = (node, replacement) => edits.push([node.getStart(source), node.end, replacement]);
  const text = (node) => node.getText(source);
  const changeDetails = source.statements.find(
    (node) => node.moduleSpecifier?.text === "../../internals/createBaseUIEventDetails",
  );
  if (changeDetails) {
    replace(changeDetails.moduleSpecifier, '"@rnbase-ui/react/internals/createBaseUIEventDetails"');
  }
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
      ["openWithKeyboard", "renderControlled", "focusList"].includes(node.name?.text),
  );
  for (const test of [...tests, ...keyboardHelpers]) {
    const title = ts.isCallExpression(test) ? testName(test) : undefined;
    const focusList = ts.isFunctionDeclaration(test) && test.name?.text === "focusList";
    if (focusList) {
      const start = test.getStart(source);
      edits.push([start, start, "async "]);
    }
    if (pointerPressCases.has(title)) {
      for (const node of findAll(test, ts.isJsxSelfClosingElement)) {
        if (text(node.tagName) === "input") replace(node, "<TextInput />");
      }
    }
    if (title === triggerPointerCancellation) {
      for (const node of findAll(test, ts.isJsxAttribute)) {
        if (text(node.name) === "onMouseDown") replace(node.name, "onPointerDown");
      }
    }
    if (title === menuTriggerKeyboardCases[1]) {
      const span = findAll(test, ts.isJsxSelfClosingElement).find(
        (node) => text(node.tagName) === "span",
      );
      replace(span, '<Text testID="custom-trigger-host" />');
    }
    if (title === menuCheckboxKeyboardCases[3]) {
      const callback = test.arguments[1];
      const gate = callback.body.statements[0];
      if (!ts.isIfStatement(gate) || text(gate.expression) !== "isJSDOM") {
        throw new Error("Expected the browser-only skip in Menu.CheckboxItem Enter coverage");
      }
      replace(callback.parameters[0], "");
      replace(gate, "");
    }
    for (const node of findAll(test, ts.isPropertyAccessExpression)) {
      if (node.name.text === "selectionStart" || node.name.text === "selectionEnd") {
        replace(
          node,
          `menuCaret(${text(node.expression)}, "${node.name.text === "selectionStart" ? "start" : "end"}")`,
        );
      } else if (node.name.text === "value" && text(node.expression) === "input") {
        replace(node, "input.props.value");
      } else if (node.name.text === "tabIndex" && menuRovingCases.includes(title)) {
        replace(node, `menuRovingPosition(${text(node.expression)})`);
      } else if (
        node.name.text === "testid" &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === "dataset"
      ) {
        replace(node, `${text(node.expression.expression)}.props.testID`);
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
      if (
        ["render", "renderFakeTimers", "vbrRender"].includes(name) &&
        call.arguments.length === 1
      ) {
        replace(call.expression, "renderMenuKeyboard");
        edits.push([arg.getStart(source), arg.getStart(source), `${name}, `]);
        if (title === collectionHighlightCase) {
          edits.push([arg.end, arg.end, ", { observeOrder: true }"]);
        }
      } else if (name === "ReactDOM.flushSync" && call.arguments.length === 1) {
        replace(call, `(${text(arg)})()`);
      } else if (name === "waitSingleFrame") {
        replace(call.expression, "waitMenuFrame");
      } else if (name === "wait" && menubarNestedPointerCases.includes(title)) {
        replace(call.expression, "waitForNativeTimer");
      } else if (name === "user.hover" && menubarNestedPointerCases.includes(title)) {
        replace(call.expression, "hoverMenuPointer");
      } else if (name === "pressWithTouch" && title === menubarOutsideTouch) {
        const press = text(arg) === "outside" ? "pressOutsideMenu" : "releaseMenuTouch";
        replace(call, `await ${press}(${text(arg)})`);
      } else if (menuHoverCases.includes(title) && name === "wait") {
        // The browser wait is already inside act. Keep that scope around the timer.
        replace(call, `new Promise((resolve) => setTimeout(resolve, ${text(arg)}))`);
      } else if (
        menuHoverCases.includes(title) &&
        (name === "enterWithMouse" || name === "userEvent.hover")
      ) {
        const prefix = ts.isAwaitExpression(call.parent) ? "" : "await ";
        replace(call, `${prefix}hoverMenuPointer(${text(arg)})`);
      } else if (menuHoverCases.includes(title) && name === "moveMouse") {
        replace(call, `await sendMenuPointer(${text(arg)}, "pointerLeave")`);
      } else if (menuHoverCases.includes(title) && name === "fireEvent.mouseMove") {
        replace(
          call,
          `${title === highlightOnMove ? "const hoverPayload = " : ""}await moveMenuPointer(${text(arg)})`,
        );
      } else if (
        menuHoverCases.includes(title) &&
        (name === "fireEvent.mouseEnter" || name === "fireEvent.mouseLeave")
      ) {
        const target = text(arg) === "positioner" ? 'screen.getByRole("menu")' : text(arg);
        const phase = name === "fireEvent.mouseEnter" ? "pointerEnter" : "pointerLeave";
        const settle = title === controlledHoverClose && phase === "pointerLeave";
        replace(
          call,
          `await sendMenuPointer(${target}, "${phase}")${settle ? "; await waitMenuFrame()" : ""}`,
        );
      } else if (title === highlightOnMove && name === "expect.any" && text(arg) === "Event") {
        replace(call, "hoverPayload");
      } else if (name === "user.keyboard" || name === "userEvent.keyboard") {
        replace(call.expression, "pressMenuKeys");
        if (call === afterQuery) {
          edits.push([arg.end, arg.end, ", { requireEditorBinding: true }"]);
        }
      } else if (name === "user.click" && pointerPressCases.has(title)) {
        replace(call.expression, "pressMenuPointer");
        if (menubarMixedInputCases.includes(title)) edits.push([arg.end, arg.end, ", true"]);
      } else if (
        name === "expect.toHaveProperty" &&
        title === disabledTrigger &&
        arg.text === "disabled"
      ) {
        replace(call, `expect(${text(call.expression.expression.arguments[0])}).toBeDisabled()`);
      } else if (name === "fireEvent" && menubarDelayedTouchCases.includes(title)) {
        const payload = call.arguments[1];
        if (
          !ts.isNewExpression(payload) ||
          text(payload.expression) !== "PointerEvent" ||
          payload.arguments[0]?.text !== "click"
        ) {
          throw new Error("Expected a delayed Menubar touch click");
        }
        replace(call, `await releaseMenuTouch(${text(arg)})`);
      } else if (name === "fireEvent.keyDown" || name === "fireEvent.keyUp") {
        const phase = name === "fireEvent.keyDown" ? "keyDown" : "keyUp";
        const awaitEvent = ts.isAwaitExpression(call.parent) ? "" : "await ";
        replace(
          call,
          `${awaitEvent}dispatchMenuHostKey(${call.arguments.map(text).join(", ")}, "${phase}")`,
        );
      } else if (
        menuRovingCases.includes(title) &&
        name === "expect.toHaveAttribute" &&
        arg?.text === "tabindex"
      ) {
        replace(
          call,
          `expect(menuRovingPosition(${text(call.expression.expression.arguments[0])})).toBe(${Number(call.arguments[1].text)})`,
        );
      } else if (
        title === `${menuList}keeps virtual focus on the input without making the list tabbable` &&
        name === "expect.toHaveAttribute" &&
        arg?.text === "tabindex"
      ) {
        replace(
          call,
          `expect(${text(call.expression.expression.arguments[0])}).toHaveProp("focusable", false)`,
        );
      } else if (
        name === "expect.toBe" &&
        title === menuTriggerKeyboardCases[1] &&
        text(call.expression.expression.arguments[0]) === "button.tagName"
      ) {
        replace(
          call,
          'expect(button.props.testID).toBe(buttonType === "native" ? undefined : "custom-trigger-host")',
        );
      } else if (
        name === "expect.toHaveBeenLastCalledWith" &&
        text(call.expression.expression.arguments[0]) === "onItemHighlighted" &&
        (text(arg) === "one" || title === highlightOnMove)
      ) {
        replace(arg, `menuCallbackHost(${text(arg)})`);
      } else if (name === "isHiddenFromAssistiveTechnology") {
        replace(call.expression, "isHiddenFromAccessibility");
      } else if (
        ts.isPropertyAccessExpression(call.expression) &&
        call.expression.name.text === "toBeInaccessible"
      ) {
        const receiver = call.expression.expression;
        const negated = ts.isPropertyAccessExpression(receiver) && receiver.name.text === "not";
        const assertion = negated ? receiver.expression : receiver;
        replace(
          call,
          `expect(isHiddenFromAccessibility(${text(assertion.arguments[0])})).toBe(${!negated})`,
        );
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
          const asynchronous =
            (focusList && owner === test) ||
            owner?.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword);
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
  menuCheckboxKeyboardCases,
  menuRadioKeyboardCases,
  menuTriggerKeyboardCases,
  triggerPointerCancellation,
  menuInitialHighlightCases,
  menuRovingCases,
  menuListKeyboardCases,
  menuPositionerCases,
  menubarKeyboardCases,
  menubarNestedPointerCases,
  menuNativeKeyboardCases,
  menuKeyboardEdits,
};
