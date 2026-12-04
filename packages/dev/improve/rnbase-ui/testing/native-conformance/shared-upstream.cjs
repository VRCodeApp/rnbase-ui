const { join } = require("node:path");
const React = require("react");
const { Dimensions, Image, Pressable, StyleSheet, Text, TextInput, View } = require("react-native");
const testing = require("@testing-library/react-native");
const { act, fireEvent, waitFor } = testing;
const ts = require("typescript-js");
const {
  flushMicrotasks,
  nativeAttribute,
  nativeAttributeValue,
  nativeText,
  queryNativeRole,
  renderFixture,
} = require("#fixture");
const {
  callName,
  findAll,
  isTest,
  readSource,
  suiteNames,
  testName,
  upstreamReact,
} = require("#upstream");
const {
  deliverAcceptedNativeFocus,
  deliverPressEvent,
  focusFixtureInput,
  nativeBubble,
  withNativeHostAncestors,
} = require("#overlay-fixture");
const { sharedCases } = require("#shared-selection");

// The test renderer exposes host props separately from the RN preset's public ref.
function hostInstance(node) {
  const instance = node?.unstable_fiber?.return?.stateNode;
  if (node && typeof instance?.focus !== "function") {
    throw new Error(`Could not locate the public ref of ${node.type}`);
  }
  return instance;
}

function expectNoPopupScale() {
  const popup = nativeScreen.getByTestId("popup");
  const style = StyleSheet.flatten(popup.props.style) ?? {};
  const transform = style.transform ?? [];
  expect(style.scale).toBeUndefined();
  if (typeof transform === "string") {
    expect(transform).not.toMatch(/\bscale(?:X|Y|3d)?\s*\(/i);
  } else {
    const operations = transform.flatMap((entry) => Object.keys(entry));
    expect(operations.filter((name) => /^scale(?:X|Y)?$/.test(name))).toEqual([]);
  }
}

function measuredRef(host) {
  if (!host) return;
  const index = Number(host.props.testID?.match(/[-]?(\d+)$/)?.[1] ?? 1);
  const style = StyleSheet.flatten(host.props.style);
  const x = typeof style?.left === "number" ? style.left : 24 + 86 * index;
  const y = typeof style?.top === "number" ? style.top : 60;
  Object.defineProperty(host, "measureInWindow", {
    configurable: true,
    value: (receive) => receive(x, y, 56, 36),
  });
}

async function keyDown(target, key) {
  const host = hostInstance(target);
  const event = {
    key,
    type: "keydown",
    nativeEvent: { key, type: "keydown" },
    target: host,
    currentTarget: host,
    preventDefault() {},
    stopPropagation() {},
  };
  if (target.type === "TextInput" && target.props.onKeyPress) {
    await fireEvent(target, "keyPress", event);
  } else {
    await fireEvent(target, "keyDown", event);
  }
}

function focusedPopupListHost(listRefs, required = true) {
  const trigger = nativeScreen.queryByTestId("trigger");
  const candidates = [
    trigger,
    nativeScreen.queryByTestId("popup"),
    nativeScreen.queryByTestId("scroller"),
    nativeScreen.queryByTestId("before"),
    nativeScreen.queryByTestId("after"),
    ...nativeScreen.queryAllByRole("menuitem"),
    ...nativeScreen.queryAllByRole("option"),
  ];
  const focused = latestFocusedHost(
    candidates,
    (node) => listRefs.get(node.props.testID) ?? hostInstance(node),
    listRefs.focusCalls,
  );
  if (!focused && required) throw new Error("No native popup list host received focus");
  return focused;
}

function latestFocusedHost(
  candidates,
  resolveHost = hostInstance,
  focusCalls = (host) => host.focus.mock,
) {
  const input = TextInput.State.currentlyFocusedInput();
  let focused;
  let latest = -1;
  for (const node of candidates) {
    if (!node) continue;
    const host = resolveHost(node);
    if (input === host) return node;
    const calls = focusCalls(host);
    if (!calls) continue;
    const index = calls.contexts.lastIndexOf(host);
    if (index >= 0 && calls.invocationCallOrder[index] > latest) {
      latest = calls.invocationCallOrder[index];
      focused = node;
    }
  }
  return focused;
}

function popupFocusHosts() {
  return testing.screen.container.queryAll(
    (node) => typeof node.unstable_fiber?.return?.stateNode?.focus === "function",
    { includeHidden: true },
  );
}

function currentPopupFocus(lastPress) {
  const mounted = new Map(popupFocusHosts().map((node) => [hostInstance(node), node]));
  // A press may remove its control. Comparing its last request prevents an
  // older request on the still-mounted opener from appearing current again.
  const focused = latestFocusedHost([...mounted.keys(), lastPress.current], (host) => host);
  return mounted.get(focused);
}

async function focusPointerDown(node, { pointerType }, lastPress) {
  await deliverPressEvent(node, "PointerDown", {
    pointerId: 1,
    isPrimary: true,
    button: 0,
    buttons: 1,
    pointerType,
  });
  if (pointerType !== "mouse") return;
  let control = node;
  const roles = ["button", "combobox", "menuitem", "option"];
  while (control && !roles.includes(control.props.role ?? control.props.accessibilityRole))
    control = control.parent;
  if (!control) throw new Error("The popup focus fixture expected an actionable control");
  lastPress.current = hostInstance(control);
  await nativeFocusEvent(control, "focus");
}

async function pressPopupListKey(listRefs, key, pressEditorSpace) {
  const focused = focusedPopupListHost(listRefs);
  if (focused.type === "TextInput" && key === " " && pressEditorSpace)
    return pressEditorSpace(focused);
  if (focused.type === "TextInput" && key === "Enter") {
    await nativeBubble(focused, "onSubmitEditing", {
      nativeEvent: {
        text: focused.props.value ?? "",
        target: hostInstance(focused)._nativeTag,
      },
    });
  } else {
    await dispatchListNavigationKey(focused, { key });
    const releaseTarget = focusedPopupListHost(listRefs, false);
    if (releaseTarget && releaseTarget.type !== "TextInput") {
      await nativeBubble(releaseTarget, "onKeyUp", { key, type: "keyup", nativeEvent: { key } });
    }
  }
}

async function dispatchListNavigationKey(target, { key }) {
  const handler = target.type === "TextInput" ? "onKeyPress" : "onKeyDown";
  const event = await nativeBubble(target, handler, { key, type: "keydown", nativeEvent: { key } });
  return !event.defaultPrevented;
}

function containsNativeHost(parent, target) {
  for (let node = target; node; node = node.parent) {
    if (node === parent) return true;
  }
  return false;
}

async function leavePopupListHost(node, destination, fields) {
  const leave = () =>
    pointer(node, "pointerLeave", {
      ...fields,
      relatedTarget: destination && hostInstance(destination),
    });
  return destination ? withNativeHostAncestors(destination, leave) : leave();
}

async function pointer(target, event, details) {
  const host = hostInstance(target);
  const type = event.toLowerCase();
  await fireEvent(target, event, {
    type,
    nativeEvent: { type, pointerType: "mouse", ...details },
    target: host,
    currentTarget: host,
    preventDefault() {},
    stopPropagation() {},
  });
}

function queryRole(method, role, { hidden, ...options } = {}) {
  if (role === "button" || role === "menuitem" || role === "option") {
    return testing.screen[method](role, { ...options, includeHiddenElements: hidden });
  }
  if (role === "searchbox") {
    return queryNativeRole(method, "textbox", { ...options, includeHiddenElements: hidden });
  }
  return queryNativeRole(method, role === "listbox" ? "list" : role, {
    ...options,
    includeHiddenElements: hidden,
  });
}

const nativeScreen = {
  getByTestId: (id) => testing.screen.getByTestId(id, { includeHiddenElements: true }),
  findByTestId: (id) => testing.screen.findByTestId(id, { includeHiddenElements: true }),
  queryByTestId: (id) => testing.screen.queryByTestId(id, { includeHiddenElements: true }),
  getByText: (...args) => testing.screen.getByText(...args),
  queryByText: (...args) => testing.screen.queryByText(...args),
  findByText: (...args) => testing.screen.findByText(...args),
  getByRole: (...args) => queryRole("getByRole", ...args),
  queryByRole: (...args) => queryRole("queryByRole", ...args),
  findByRole: (...args) => queryRole("findByRole", ...args),
  getAllByRole: (...args) => queryRole("getAllByRole", ...args),
  queryAllByRole: (...args) => queryRole("queryAllByRole", ...args),
};

function attribute(node, name) {
  if (!node) throw new Error(`Missing native host for ${name}`);
  if (name === "role") return node.props.role ?? node.props.accessibilityRole;
  return nativeAttribute(node, name);
}

async function nativeFocusEvent(target, event) {
  const host = hostInstance(target);
  if (event === "focus") host.focus();
  else host.blur();
  await fireEvent(target, event, { nativeEvent: {}, target: host, currentTarget: host });
}

async function pressNativeTarget(
  target,
  eventName,
  nativeEvent = { type: eventName, pointerType: "touch" },
  type = eventName,
) {
  const host = hostInstance(target);
  await fireEvent(target, eventName, {
    type,
    nativeEvent,
    target: host,
    currentTarget: host,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {},
  });
}

function releasePopupFocusPress(node) {
  const touch = { identifier: 0, target: hostInstance(node)._nativeTag, timestamp: Date.now() };
  return pressNativeTarget(
    node,
    "press",
    { ...touch, touches: [], changedTouches: [touch] },
    "responderRelease",
  );
}

async function clickPopupListTrigger(node, pointerType = "mouse", contactSize = {}) {
  const host = hostInstance(node);
  const [x, y] = await new Promise((resolve) => {
    host.measureInWindow((left, top, width, height) =>
      resolve([left + width / 2, top + height / 2]),
    );
  });
  const point = { pageX: x, pageY: y, screenX: x, screenY: y, clientX: x, clientY: y };
  const contact = {
    ...point,
    ...contactSize,
    pointerType,
    pointerId: 1,
    isPrimary: true,
    button: 0,
  };
  await deliverPressEvent(node, "PointerDown", { ...contact, type: "pointerdown", buttons: 1 });
  if (node.type === "TextInput") {
    await pressNativeTarget(node, "pressIn");
    await nativeFocusEvent(node, "focus");
  }
  await deliverPressEvent(node, "PointerUp", {
    ...contact,
    type: "pointerup",
    buttons: 0,
    pressure: 0,
  });
  if (node.type === "TextInput") return pressNativeTarget(node, "pressOut");
  const touch = { ...point, identifier: 0, target: host._nativeTag, timestamp: Date.now() };
  // The responder release and pointer up share a position and retain the same public host.
  return pressNativeTarget(
    node,
    "press",
    { ...touch, touches: [], changedTouches: [touch] },
    "responderRelease",
  );
}

async function openFilterWithPointer(trigger, { pointerType, ...contact }, filterListFocus) {
  // Fabric initializes detail to zero for contact events and includes the dimensions and pressure.
  const size = pointerType === "touch" ? 8 : 1;
  await clickPopupListTrigger(trigger, pointerType, {
    detail: 0,
    width: size,
    height: size,
    pressure: 0.5,
    ...contact,
  });
  const input = await nativeScreen.findByRole("searchbox", { name: "Filter" });
  await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  // RNTL records the focus command without dispatching its native acknowledgement.
  if (latestFocusedHost(popupFocusHosts()) === input) {
    if (filterListFocus) filterListFocus.blur = await focusFixtureInput(input);
    await deliverAcceptedNativeFocus(input);
  }
}

async function render(
  element,
  {
    strict,
    selectFixture,
    listRefs,
    pressListTab,
    focusPropsFixture,
    pressEditorSpace,
    pressFilterKeys,
    filterListFocus,
    wrapList,
    filterableFixture,
  } = {},
) {
  function wrap(node) {
    const content = wrapList ? wrapList(node) : node;
    return strict ? React.createElement(React.StrictMode, null, content) : content;
  }
  // Bind screen to the native root before a mount-time Profiler callback can query it.
  const result = await renderFixture(React.createElement(View));
  await result.rerender(wrap(element));
  const user = result.user;
  let hoveredListHost;
  return {
    ...result,
    rerender: (node) => result.rerender(wrap(node)),
    setProps: (props) => result.rerender(wrap(React.cloneElement(element, props))),
    user: {
      async click(node) {
        if (filterListFocus && node.props.testID === "trigger") {
          return openFilterWithPointer(node, { pointerType: "mouse" }, filterListFocus);
        }
        if (focusPropsFixture) {
          const contact = { pointerType: "mouse", button: 0, pointerId: 1, isPrimary: true };
          await focusPointerDown(node, contact, focusPropsFixture);
          await deliverPressEvent(node, "PointerUp", { ...contact, buttons: 0 });
          return releasePopupFocusPress(node);
        }
        if ((listRefs || pressFilterKeys) && node.props.testID === "trigger")
          return clickPopupListTrigger(node);
        if (node.type === "TextInput") return pressNativeTarget(node, "pressIn");
        if (selectFixture && (node.props.role ?? node.props.accessibilityRole) === "combobox") {
          return pressNativeTarget(node, "press");
        }
        return user.press(node);
      },
      async hover(node) {
        if (!listRefs) return pointer(node, "pointerMove");
        if (
          hoveredListHost &&
          containsNativeHost(testing.screen.container, hoveredListHost) &&
          !containsNativeHost(hoveredListHost, node)
        ) {
          await leavePopupListHost(hoveredListHost, node);
        }
        hoveredListHost = node;
        const beforeFocus = focusedPopupListHost(listRefs, false);
        await nativeBubble(node, "onPointerMove", {
          type: "pointermove",
          nativeEvent: { pointerType: "mouse" },
        });
        if (beforeFocus !== node && focusedPopupListHost(listRefs, false) === node) {
          await deliverAcceptedNativeFocus(node);
        }
      },
      async pointer({ keys, target }) {
        if (!listRefs || keys !== "[MouseRight]")
          throw new Error(`Unsupported native pointer sequence ${keys}`);
        const mouse = { pointerType: "mouse", pointerId: 3, button: 2, isPrimary: true };
        await deliverPressEvent(target, "PointerDown", {
          ...mouse,
          type: "pointerdown",
          buttons: 2,
        });
        await deliverPressEvent(target, "PointerUp", { ...mouse, type: "pointerup", buttons: 0 });
        // Unmounting during pointerup removes this host as a click destination.
        let root = target;
        while (root.parent) root = root.parent;
        if (root !== testing.screen.container) return;
        // Android marks the pointer-backed compatibility click as non-primary.
        await deliverPressEvent(target, "Click", {
          ...mouse,
          type: "click",
          buttons: 0,
          isPrimary: false,
        });
      },
      async keyboard(sequence) {
        if (pressListTab && (sequence === "{Tab}" || sequence === "{Shift>}{Tab}{/Shift}"))
          return pressListTab(focusedPopupListHost(listRefs), sequence !== "{Tab}");
        if (pressFilterKeys) {
          const focused =
            filterListFocus &&
            latestFocusedHost(popupFocusHosts(), hostInstance, filterListFocus.focusCalls);
          return pressFilterKeys(sequence, focused);
        }
        if (listRefs && sequence && !/[{}\[\]]/.test(sequence)) {
          for (const key of sequence) await pressPopupListKey(listRefs, key, pressEditorSpace);
          return;
        }
        if (listRefs && /^(?:\{\w+\}|\[\w+\])+$/.test(sequence)) {
          for (const match of sequence.matchAll(/\{(\w+)\}|\[(\w+)\]/g)) {
            await pressPopupListKey(listRefs, match[1] ?? match[2]);
          }
          return;
        }
        const key = /^\{(\w+)\}$|^\[(\w+)\]$/.exec(sequence)?.slice(1).find(Boolean);
        if (focusPropsFixture && key) {
          const focused = currentPopupFocus(focusPropsFixture);
          if (!focused) throw new Error("No native popup focus target received the key");
          await nativeBubble(focused, "onKeyDown", { key, type: "keydown", nativeEvent: { key } });
          return;
        }
        const trigger =
          testing.screen.queryByTestId("trigger") ?? testing.screen.queryByTestId("trigger-1");
        const popup =
          testing.screen.queryByTestId("popup") ??
          queryRole("queryByRole", "dialog") ??
          queryRole("queryByRole", "alertdialog");
        const target = trigger?.type === "TextInput" ? trigger : (popup ?? trigger);
        if (!target || !key) throw new Error(`Unsupported native key sequence ${sequence}`);
        await keyDown(target, key);
        // user-event completes a task after releasing the key. A controlled popup
        // can discard an ignored open request before the next caller action.
        if (filterableFixture) await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
      },
    },
  };
}

// Reuse the original suites and callbacks. Lower only explicit host differences used by these tests.
function nativeSyntax(selected, helper) {
  return (context) => {
    const { factory } = context;
    const call = (name, args) =>
      factory.createCallExpression(factory.createIdentifier(name), undefined, args);
    function visit(node) {
      if (helper === "popupListConformanceTests") {
        if (
          ts.isArrowFunction(node) &&
          node.parameters[0]?.name.getText() === "{ onTestFinished }"
        ) {
          return call("withListPointer", [ts.visitEachChild(node, visit, context)]);
        }
        if (
          ts.isCallExpression(node) &&
          node.expression.kind === ts.SyntaxKind.ImportKeyword &&
          node.arguments[0]?.text === "vitest/browser"
        ) {
          return factory.createObjectLiteralExpression([
            factory.createPropertyAssignment("userEvent", factory.createIdentifier("listPointer")),
          ]);
        }

        if (
          ts.isBinaryExpression(node) &&
          node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
          ts.isPropertyAccessExpression(node.left) &&
          node.left.name.text === "scrollTop"
        ) {
          return call("setListScrollOffset", [
            ts.visitNode(node.left.expression, visit),
            ts.visitNode(node.right, visit),
          ]);
        }
        if (ts.isPropertyAccessExpression(node) && node.name.text === "scrollTop") {
          return call("listScrollOffset", [ts.visitNode(node.expression, visit)]);
        }
        if (
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "getBoundingClientRect"
        ) {
          return call("listWindowRect", [ts.visitNode(node.expression.expression, visit)]);
        }
      }
      if (helper === "filterablePopupConformanceTests" && ts.isCallExpression(node)) {
        if (callName(node.expression) === "slowExitAnimation") return call("holdFilterExit", []);
        if (callName(node.expression) === "openWithPointer") {
          return factory.createAwaitExpression(
            call("openFilterWithPointer", ts.visitNodes(node.arguments, visit)),
          );
        }
        if (
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "matches" &&
          ts.isStringLiteral(node.arguments[0]) &&
          node.arguments[0].text === ":focus"
        ) {
          return call("hasFilterInputFocus", [ts.visitNode(node.expression.expression, visit)]);
        }
      }
      if (helper === "popupListConformanceTests") {
        if (
          ts.isCallExpression(node) &&
          node.expression.getText() === "user.click" &&
          node.arguments[0]?.getText() === "document.body"
        ) {
          return call("pressListOutside", [factory.createIdentifier("modal")]);
        }
        if (ts.isPropertyAccessExpression(node) && node.getText() === "document.activeElement") {
          return call("focusedPopupListHost", [factory.createFalse()]);
        }
        if (
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "contains"
        ) {
          return call("containsNativeHost", [
            ts.visitNode(node.expression.expression, visit),
            ...node.arguments.map((arg) => ts.visitNode(arg, visit)),
          ]);
        }
        if (
          ts.isBinaryExpression(node) &&
          node.getText() === "document.activeElement ?? document.body"
        ) {
          return call("focusedPopupListHost", []);
        }
        if (ts.isCallExpression(node) && callName(node.expression) === "fireEvent.keyDown") {
          return factory.createAwaitExpression(
            call(
              "dispatchListNavigationKey",
              node.arguments.map((arg) => ts.visitNode(arg, visit)),
            ),
          );
        }
      }
      if (ts.isIfStatement(node)) {
        const tests = findAll(node, isTest);
        if (tests.length && !tests.some((child) => selected.has(testName(child)))) return undefined;
      }
      if (ts.isExpressionStatement(node) && ts.isCallExpression(node.expression)) {
        const expression = node.expression;
        const name = callName(expression.expression);
        if (/^(it|test)(?:\.|$)/.test(name ?? "") && !selected.has(testNameIfTest(expression)))
          return undefined;
        if (
          /^describe(?:\.|$)/.test(name ?? "") &&
          !findAll(expression, (child) => selected.has(testNameIfTest(child))).length
        ) {
          return undefined;
        }
        if (
          helper === "detachedTriggersConformanceTests" &&
          expression.getText() === "expect(screen.getByTestId('popup').style.scale).toBe('')"
        ) {
          return factory.createExpressionStatement(call("expectNoPopupScale", []));
        }
        if (name === "beforeEach" || name === "afterEach") return undefined;
        if (helper === "viewportConformanceTests" && name === "setup") return undefined;
        if (helper === "positionerConformanceTests" && ts.isCallExpression(expression)) {
          const assertion = expression.expression;
          const expected = expression.arguments[0];
          if (assertion.getText() === "expect(positioner.style.transform).toBe") {
            const positioner = factory.createIdentifier("positioner");
            if (ts.isStringLiteral(expected) && expected.text === "") {
              return factory.createExpressionStatement(
                call("expectViewportPositioning", [positioner]),
              );
            }
            if (
              ts.isTemplateExpression(expected) &&
              expected.head.text === "translate(" &&
              expected.templateSpans.length === 2 &&
              expected.templateSpans[0].literal.text === "px, " &&
              expected.templateSpans[1].literal.text === "px)"
            ) {
              return factory.createExpressionStatement(
                call("expectPositionWithoutViewport", [
                  positioner,
                  ...expected.templateSpans.map((span) => span.expression),
                ]),
              );
            }
          }
          for (const edge of ["left", "top"]) {
            if (
              assertion.getText() === `expect(positioner.style.${edge}).toBe` &&
              ts.isTemplateExpression(expected) &&
              expected.head.text === "" &&
              expected.templateSpans.length === 1 &&
              expected.templateSpans[0].literal.text === "px"
            ) {
              return factory.createExpressionStatement(
                call("expectPositionEdge", [
                  factory.createIdentifier("positioner"),
                  factory.createStringLiteral(edge),
                  expected.templateSpans[0].expression,
                ]),
              );
            }
          }
        }
      }
      if (
        helper === "positionerConformanceTests" &&
        ts.isJsxOpeningElement(node) &&
        node.tagName.getText().endsWith(".Viewport")
      ) {
        return factory.updateJsxOpeningElement(
          node,
          node.tagName,
          node.typeArguments,
          factory.createJsxAttributes([
            ...ts.visitNodes(node.attributes.properties, visit),
            factory.createJsxAttribute(
              factory.createIdentifier("testID"),
              factory.createStringLiteral("positioner-viewport"),
            ),
          ]),
        );
      }
      if (ts.isJsxAttribute(node) && node.name.getText() === "data-testid") {
        return factory.updateJsxAttribute(
          node,
          factory.createIdentifier("testID"),
          node.initializer,
        );
      }
      if (
        (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
        !node.attributes.properties.some(
          (prop) => ts.isJsxAttribute(prop) && prop.name.getText() === "ref",
        )
      ) {
        const tag = node.tagName.getText();
        let ref;
        if (/(?:^|\.)(?:Trigger|Positioner)$|^Combobox\.Input$/.test(tag)) {
          ref = factory.createIdentifier("measuredRef");
        } else if (helper === "popupListConformanceTests" && /\.(?:List|Popup)$/.test(tag)) {
          const id = node.attributes.properties.find(
            (prop) =>
              ts.isJsxAttribute(prop) &&
              prop.name.getText() === "data-testid" &&
              ts.isStringLiteral(prop.initializer),
          );
          if (id) ref = call("recordListRef", [id.initializer]);
        }
        if (ref) {
          const attributes = factory.createJsxAttributes([
            ...ts.visitNodes(node.attributes.properties, visit),
            factory.createJsxAttribute(
              factory.createIdentifier("ref"),
              factory.createJsxExpression(undefined, ref),
            ),
          ]);
          return ts.isJsxSelfClosingElement(node)
            ? factory.updateJsxSelfClosingElement(
                node,
                node.tagName,
                node.typeArguments,
                attributes,
              )
            : factory.updateJsxOpeningElement(node, node.tagName, node.typeArguments, attributes);
        }
      }
      if (helper === "popupListConformanceTests" && ts.isJsxElement(node)) {
        const start = node.openingElement;
        const tag = start.tagName.getText();
        const submit =
          tag === "button" &&
          start.attributes.properties.some(
            (prop) =>
              ts.isJsxAttribute(prop) &&
              prop.name.getText() === "type" &&
              prop.initializer?.text === "submit",
          );
        if (tag === "form" || submit) {
          const component = factory.createIdentifier(submit ? "Button" : "Form");
          return factory.createJsxElement(
            factory.createJsxOpeningElement(
              component,
              undefined,
              ts.visitNode(start.attributes, visit),
            ),
            ts.visitNodes(node.children, visit),
            factory.createJsxClosingElement(component),
          );
        }
      }
      if (
        helper === "popupListConformanceTests" &&
        ts.isExpressionStatement(node) &&
        ts.isCallExpression(node.expression) &&
        node.expression.getText() === "expect(onSubmit).not.toHaveBeenCalled()"
      ) {
        return [
          node,
          factory.createExpressionStatement(
            factory.createAwaitExpression(
              call("pressListSubmitControl", [factory.createIdentifier("onSubmit")]),
            ),
          ),
        ];
      }
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === "button") {
        const attributes = node.openingElement.attributes.properties.flatMap((prop) => {
          if (!ts.isJsxAttribute(prop)) return [prop];
          if (prop.name.getText() === "type") return [];
          if (prop.name.getText() === "onClick") {
            return [
              factory.updateJsxAttribute(
                prop,
                factory.createIdentifier("onPress"),
                prop.initializer,
              ),
            ];
          }
          return [ts.visitNode(prop, visit)];
        });
        const element = (tag, props, children) =>
          factory.createJsxElement(
            factory.createJsxOpeningElement(
              factory.createIdentifier(tag),
              undefined,
              factory.createJsxAttributes(props),
            ),
            children,
            factory.createJsxClosingElement(factory.createIdentifier(tag)),
          );
        return element(
          "Pressable",
          [
            factory.createJsxAttribute(
              factory.createIdentifier("accessibilityRole"),
              factory.createStringLiteral("button"),
            ),
            ...attributes,
          ],
          [element("Text", [], node.children)],
        );
      }
      if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === "div") {
        const children = ts.visitNodes(node.children, (child) => {
          if (!ts.isJsxText(child) || !child.text.trim()) return ts.visitNode(child, visit);
          const text = factory.createIdentifier("Text");
          return factory.createJsxElement(
            factory.createJsxOpeningElement(text, undefined, factory.createJsxAttributes([])),
            [child],
            factory.createJsxClosingElement(text),
          );
        });
        return factory.updateJsxElement(
          node,
          ts.visitNode(node.openingElement, visit),
          children,
          ts.visitNode(node.closingElement, visit),
        );
      }
      if (
        (ts.isJsxOpeningElement(node) ||
          ts.isJsxSelfClosingElement(node) ||
          ts.isJsxClosingElement(node)) &&
        ts.isIdentifier(node.tagName)
      ) {
        const mapped = { div: "View", span: "Text", input: "TextInput", img: "Image" }[
          node.tagName.text
        ];
        if (mapped) {
          const tag = factory.createIdentifier(mapped);
          if (ts.isJsxClosingElement(node)) return factory.updateJsxClosingElement(node, tag);
          const attributes = ts.visitNode(node.attributes, visit);
          return ts.isJsxSelfClosingElement(node)
            ? factory.updateJsxSelfClosingElement(node, tag, undefined, attributes)
            : factory.updateJsxOpeningElement(node, tag, undefined, attributes);
        }
      }
      if (ts.isPropertyAccessExpression(node)) {
        if (helper === "popupListConformanceTests" && node.name.text === "firstElementChild")
          return call("firstNativeChild", [ts.visitNode(node.expression, visit)]);
        if (
          helper === "popupListConformanceTests" &&
          node.name.text === "textContent" &&
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "currentTarget"
        ) {
          return call("popupListItemText", [ts.visitNode(node.expression, visit)]);
        }
        if (node.name.text === "textContent")
          return call("nativeText", [ts.visitNode(node.expression, visit)]);
        if (node.name.text === "id")
          return call("attribute", [
            ts.visitNode(node.expression, visit),
            factory.createStringLiteral("id"),
          ]);
      }
      if (
        ts.isShorthandPropertyAssignment(node) &&
        node.name.text === "trigger" &&
        ts.isCallExpression(node.parent.parent) &&
        callName(node.parent.parent.expression) === "expect.objectContaining"
      ) {
        return factory.createPropertyAssignment("trigger", call("hostInstance", [node.name]));
      }
      if (
        ts.isPropertyAssignment(node) &&
        node.name.getText() === "trigger" &&
        ts.isCallExpression(node.parent.parent) &&
        callName(node.parent.parent.expression) === "expect.objectContaining"
      ) {
        return factory.updatePropertyAssignment(
          node,
          node.name,
          call("hostInstance", [ts.visitNode(node.initializer, visit)]),
        );
      }
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const { expression: receiver, name } = node.expression;
        if (
          helper === "popupListConformanceTests" &&
          name.text === "toBeInstanceOf" &&
          node.arguments[0]?.getText() === "HTMLElement" &&
          ts.isCallExpression(receiver)
        ) {
          return call("expectNativeChild", [ts.visitNode(receiver.arguments[0], visit)]);
        }
        if (name.text === "skipIf") return ts.visitNode(receiver, visit);
        if (name.text === "getAttribute")
          return call("attribute", [ts.visitNode(receiver, visit), ...node.arguments]);
        if (name.text === "getBoundingClientRect" && helper === "positionerConformanceTests") {
          if (ts.isPropertyAccessExpression(node.parent) && node.parent.name.text === "top") {
            return call("nativePositionEdges", [ts.visitNode(receiver, visit)]);
          }
          return call("nativePosition", [ts.visitNode(receiver, visit)]);
        }
        if (
          name.text === "getBoundingClientRect" &&
          helper === "detachedTriggersConformanceTests"
        ) {
          return call("nativeMeasuredRect", [ts.visitNode(receiver, visit)]);
        }
        if (
          helper === "filterablePopupConformanceTests" &&
          name.text === "toHaveValue" &&
          ts.isCallExpression(receiver) &&
          receiver.expression.getText() === "expect"
        ) {
          return call("expectFilterEditorValue", [
            ts.visitNode(receiver.arguments[0], visit),
            ...ts.visitNodes(node.arguments, visit),
          ]);
        }
        if (name.text === "hasAttribute") {
          return factory.createBinaryExpression(
            call("attribute", [ts.visitNode(receiver, visit), ...node.arguments]),
            ts.SyntaxKind.ExclamationEqualsEqualsToken,
            factory.createIdentifier("undefined"),
          );
        }
        if (name.text === "closest" && node.arguments[0]?.getText().includes("[data-current]")) {
          return call("viewportCurrent", [ts.visitNode(receiver, visit)]);
        }
        if (
          name.text === "querySelector" &&
          receiver.getText() === "document" &&
          node.arguments[0]?.getText().includes("[data-previous]")
        ) {
          return call("viewportPrevious", []);
        }
        if (name.text === "toHaveAttribute") {
          const negated = ts.isPropertyAccessExpression(receiver) && receiver.name.text === "not";
          const expectation = negated ? receiver.expression : receiver;
          const [prop, expected] = node.arguments;
          const observed = call("attribute", [ts.visitNode(expectation.arguments[0], visit), prop]);
          const actual = call("expect", [observed]);
          const matcher = factory.createPropertyAccessExpression(
            expected && negated ? factory.createPropertyAccessExpression(actual, "not") : actual,
            expected ? "toBe" : negated ? "toBeUndefined" : "toBeDefined",
          );
          const value =
            expected && call("nativeAttributeValue", [prop, ts.visitNode(expected, visit)]);
          return factory.createCallExpression(matcher, undefined, expected ? [value] : []);
        }
        if (name.text === "toBeInaccessible") {
          return factory.createCallExpression(
            factory.createPropertyAccessExpression(
              call("expect", [
                call("isHiddenFromAccessibility", [ts.visitNode(receiver.arguments[0], visit)]),
              ]),
              "toBe",
            ),
            undefined,
            [factory.createTrue()],
          );
        }
        if (name.text === "toHaveFocus") {
          const negated = ts.isPropertyAccessExpression(receiver) && receiver.name.text === "not";
          const expectation = negated ? receiver.expression : receiver;
          if (
            helper === "popupFocusPropsTests" &&
            expectation.arguments[0]?.getText() === "document.body"
          )
            return call("expectRemovedControlFocus", []);
          return call("expectNativeFocus", [
            ts.visitNode(expectation.arguments[0], visit),
            negated ? factory.createFalse() : factory.createTrue(),
          ]);
        }
        if (
          (name.text === "focus" || name.text === "blur") &&
          !receiver.getText().includes(".current")
        ) {
          const event = call("nativeFocusEvent", [
            ts.visitNode(receiver, visit),
            factory.createStringLiteral(name.text),
          ]);
          return ts.isExpressionStatement(node.parent)
            ? factory.createAwaitExpression(event)
            : event;
        }
        if (ts.isIdentifier(receiver) && receiver.text === "fireEvent") {
          if (
            helper === "filterablePopupConformanceTests" &&
            ["pointerDown", "pointerUp"].includes(name.text)
          ) {
            return factory.createAwaitExpression(
              call("listPointerEvent", [
                ts.visitNode(node.arguments[0], visit),
                factory.createStringLiteral(name.text),
                node.arguments[1]
                  ? ts.visitNode(node.arguments[1], visit)
                  : factory.createObjectLiteralExpression([]),
              ]),
            );
          }
          if (
            helper === "popupListConformanceTests" &&
            ["pointerDown", "pointerCancel", "pointerLeave"].includes(name.text)
          ) {
            return factory.createAwaitExpression(
              call("listPointerEvent", [
                ts.visitNode(node.arguments[0], visit),
                factory.createStringLiteral(name.text),
                ts.visitNode(node.arguments[1], visit),
              ]),
            );
          }
          if (helper === "filterablePopupConformanceTests" && name.text === "pointerLeave") {
            return factory.createAwaitExpression(
              call("pointer", [
                ts.visitNode(node.arguments[0], visit),
                factory.createStringLiteral("pointerLeave"),
                ts.visitNode(node.arguments[1], visit),
              ]),
            );
          }
          if (helper === "popupFocusPropsTests" && name.text === "pointerDown") {
            return factory.createAwaitExpression(
              call("focusPointerDown", ts.visitNodes(node.arguments, visit)),
            );
          }
          if (helper === "popupFocusPropsTests" && name.text === "click") {
            return factory.createAwaitExpression(
              call("focusPointerRelease", [ts.visitNode(node.arguments[0], visit)]),
            );
          }
          if (
            name.text === "mouseEnter" ||
            name.text === "mouseLeave" ||
            name.text === "mouseMove"
          ) {
            return factory.createAwaitExpression(
              call("pointer", [
                ts.visitNode(node.arguments[0], visit),
                factory.createStringLiteral(name.text.replace("mouse", "pointer")),
              ]),
            );
          }
        }
      }
      if (ts.isCallExpression(node) && callName(node.expression) === "getComputedStyle") {
        return call("nativeStyles", ts.visitNodes(node.arguments, visit));
      }
      if (ts.isCallExpression(node) && callName(node.expression) === "enterWithMouse") {
        return factory.createAwaitExpression(
          call("enterWithMouse", ts.visitNodes(node.arguments, visit)),
        );
      }
      return ts.visitEachChild(node, visit, context);
    }
    return (source) => ts.visitNode(source, visit);
  };
}

function testNameIfTest(node) {
  return isTest(node) ? testName(node) : undefined;
}

function loadSource(file, build, bindings, selected = new Set(), helper) {
  const source = readSource(join(upstreamReact, file));
  const input = build(source);
  const parsed = ts.createSourceFile(file, input, ts.ScriptTarget.ES2022, true);
  const lowered = ts.transform(parsed, [nativeSyntax(selected, helper)]);
  const nativeInput = ts.createPrinter().printFile(lowered.transformed[0]);
  lowered.dispose();
  const { outputText, diagnostics } = ts.transpileModule(nativeInput, {
    fileName: file,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.None,
    },
    reportDiagnostics: true,
  });
  if (diagnostics.length)
    throw new Error(
      ts.formatDiagnosticsWithColorAndContext(diagnostics, {
        getCanonicalFileName: (name) => name,
        getCurrentDirectory: () => upstreamReact,
        getNewLine: () => "\n",
      }),
    );
  // Evaluate only the pinned upstream source after lowering it in this Jest environment.
  // oxlint-disable-next-line typescript/no-implied-eval
  return new Function(...Object.keys(bindings), `${outputText}\n//# sourceURL=${file}`)(
    ...Object.values(bindings),
  );
}

function withoutExport(node, source) {
  const modifier = ts
    .getModifiers(node)
    ?.find((token) => token.kind === ts.SyntaxKind.ExportKeyword);
  if (!modifier) return node.getText(source);
  return (
    source.text.slice(node.getStart(source), modifier.getStart(source)) +
    source.text.slice(modifier.getEnd(), node.getEnd())
  );
}

const REASONS = loadSource(
  "src/internals/reason-parts.ts",
  (source) => {
    const names = source.statements.flatMap((statement) => {
      if (
        !ts.isVariableStatement(statement) ||
        !(statement.declarationList.flags & ts.NodeFlags.Const)
      ) {
        throw new Error(`Expected an upstream reason constant: ${statement.getText(source)}`);
      }
      return statement.declarationList.declarations.map(({ name }) => {
        if (!ts.isIdentifier(name))
          throw new Error(`Unexpected upstream reason name: ${name.getText(source)}`);
        return name.text;
      });
    });
    return `${source.statements.map((node) => withoutExport(node, source)).join("\n")}\nreturn { ${names.join(", ")} };`;
  },
  {},
);

function nativePosition(node) {
  const { left: x, top: y } = StyleSheet.flatten(node.props.style);
  return { x, y };
}

function nativeMeasuredRect(node) {
  if (node.props.testID === "positioner") return { left: nativePosition(node).x };
  let left;
  hostInstance(node).measureInWindow((x) => {
    left = x;
  });
  if (left === undefined) throw new Error("Expected a measured native trigger");
  return { left };
}

// The shared fixture positions its wrapper relative to the window. Resolve its
// percentage anchor and viewport-height popup in the same coordinate space.
function windowHeightValue(value, unit) {
  if (typeof value !== "string" || !value.endsWith(unit)) return value;
  return (Dimensions.get("window").height * Number(value.slice(0, -unit.length))) / 100;
}

function AvailableHeightPopup({ style, ...props }) {
  const { host, useNativePopupAvailableSize } = require("@rnbase-ui/react/host");
  const available = useNativePopupAvailableSize?.();
  return React.createElement(host("div"), {
    ...props,
    testID: "available-height-popup",
    style: [style, { maxHeight: available?.height }],
  });
}

// Deliver the intrinsic measurement, then the size Yoga would report for the actual
// maxHeight rendered by the consumer. The anchor, padding and expected edge do not
// participate in this measurement.
async function actWithPopupLayout(callback) {
  await act(callback);
  const popup = nativeScreen.queryByTestId("available-height-popup");
  if (!popup) return;
  const positioner = nativeScreen.getByTestId("positioner");
  const { width, height } = StyleSheet.flatten(popup.props.style);
  await fireEvent.layout(positioner, { x: 0, y: 0, width, height });
  await act(async () => new Promise((resolve) => requestAnimationFrame(resolve)));
  const { maxHeight } = StyleSheet.flatten(popup.props.style);
  await fireEvent.layout(positioner, {
    x: 0,
    y: 0,
    width,
    height: Math.min(height, maxHeight ?? height),
  });
}

// Feed window coordinates through the public anchor and local size through the RN layout event.
function positionerConfig(config) {
  let origin = { x: 0, y: 0 };
  let size;
  let anchorHeight;
  let constrained;
  return {
    ...config,
    createComponent(options) {
      const { width, height } = options.trigger.style;
      anchorHeight = height;
      constrained = options.popup.style.maxHeight === "var(--available-height)";
      size = {
        width: options.popup.style.width,
        height: windowHeightValue(options.popup.style.height, "vh"),
      };
      return config.createComponent({
        ...options,
        trigger: constrained ? { ...options.trigger, testID: "collision-anchor" } : options.trigger,
        popup: {
          ...options.popup,
          style: { ...options.popup.style, ...size, ...(constrained && { maxHeight: undefined }) },
          ...(constrained && { render: React.createElement(AvailableHeightPopup) }),
        },
        positioner: {
          ...options.positioner,
          disableAnchorTracking: true,
          anchor: { measureInWindow: (measure) => measure(origin.x, origin.y, width, height) },
        },
      });
    },
    async render(element) {
      const style = element.type === View ? element.props.style : undefined;
      origin = {
        x: style?.left ?? 0,
        y: windowHeightValue(style?.top ?? 0, "%"),
      };
      const result = await render(element);
      if (constrained) {
        // The preset window is 1,334 points tall. Use a phone-sized window in which
        // the pinned 1,000-point popup must actually collide.
        const dimensions = Dimensions.get("window");
        jest.spyOn(Dimensions, "get").mockReturnValue({ ...dimensions, width: 390, height: 844 });
        let wrapper = nativeScreen.getByTestId("collision-anchor");
        while (wrapper && typeof StyleSheet.flatten(wrapper.props.style)?.bottom !== "number") {
          wrapper = wrapper.parent;
        }
        if (!wrapper) throw new Error("Expected the bottom-pinned anchor wrapper");
        const { bottom, left } = StyleSheet.flatten(wrapper.props.style);
        origin = { x: left, y: Dimensions.get("window").height - bottom - anchorHeight };
        return result;
      }
      await fireEvent.layout(nativeScreen.getByTestId("positioner"), { x: 0, y: 0, ...size });
      await act(async () => new Promise((resolve) => requestAnimationFrame(resolve)));
      await waitFor(() =>
        expect(nativeScreen.getByTestId("positioner")).not.toHaveStyle({ opacity: 0 }),
      );
      return result;
    },
  };
}

// Preserve the original 50 ms and 100 ms waits. The two Escape events should both reach
// the still-open popup before the consumer's first asynchronous close is allowed to finish.
function retainedCloseClock(helper) {
  if (helper !== "popupConformanceTests") {
    return { act, it };
  }

  let active = false;
  const title =
    "keeps a controlled popup from finishing its close when it prevents unmounting after an await, with $name";
  return {
    act: (callback) => {
      if (!active) return act(callback);
      return act(async () => {
        const result = callback();
        await jest.runOnlyPendingTimersAsync();
        return result;
      });
    },
    it: new Proxy(it, {
      get(target, property) {
        if (property !== "each") return Reflect.get(target, property);
        return (rows) => (name, check, timeout) => {
          if (name !== title) return target.each(rows)(name, check, timeout);
          return target.each(rows)(
            name,
            async (row) => {
              jest.useFakeTimers();
              active = true;
              try {
                // Explicit waitFor polling and the final timed act advance the virtual clock.
                await check(row);
              } finally {
                active = false;
                jest.useRealTimers();
              }
            },
            timeout,
          );
        };
      },
    }),
  };
}

function registerSharedHelper(file, helper, components, overrides = {}) {
  const {
    fixtureTitle,
    nativeFile,
    registerNative,
    nativeOnly = false,
    ...configOverrides
  } = overrides;
  const mappings = sharedCases.filter(
    (row) =>
      row.file === file &&
      row.helper === helper &&
      (nativeFile === undefined || nativeFile === row.nativeFile) &&
      (row.implementation === "native") === nativeOnly &&
      (fixtureTitle === undefined || fixtureTitle === row.fixtureTitle),
  );
  if (!mappings.length) return;
  const selected = new Set(mappings.map(({ helperTitle }) => helperTitle));
  const clock = retainedCloseClock(helper);
  const listRefs = helper === "popupListConformanceTests" ? new Map() : undefined;
  if (listRefs) listRefs.focusCalls = components.listFocusCalls;
  const focusPropsFixture = helper === "popupFocusPropsTests" ? { current: null } : undefined;
  const bindings = {
    resetBrowserPointer: () => {},
    withListPointer(callback) {
      return async () => {
        const cleanup = [];
        try {
          await callback({ onTestFinished: (fn) => cleanup.push(fn) });
          components.verifyListPointer?.();
        } finally {
          for (const fn of cleanup) fn();
        }
      };
    },
    React,
    View,
    Text,
    TextInput,
    Image,
    Pressable,
    act: helper === "positionerConformanceTests" ? actWithPopupLayout : clock.act,
    fireEvent,
    screen:
      helper === "popupFocusPropsTests"
        ? {
            ...nativeScreen,
            getByText: (text) => testing.screen.getByText(text, { includeHiddenElements: true }),
          }
        : nativeScreen,
    waitFor,
    flushMicrotasks,
    nativePosition,
    nativePositionEdges(node) {
      return { top: nativePosition(node).y };
    },
    expectPositionWithoutViewport(node, x, y) {
      expect(nativeScreen.queryByTestId("positioner-viewport")).toBeNull();
      expect(nativePosition(node)).toEqual({ x, y });
    },
    expectViewportPositioning(node) {
      expect(nativeScreen.getByTestId("positioner-viewport")).toBeOnTheScreen();
      const style = StyleSheet.flatten(node.props.style);
      expect(style.position).toBe("absolute");
      expect(style.transform ?? []).toEqual([]);
    },
    expectPositionEdge(node, edge, value) {
      expect(StyleSheet.flatten(node.props.style)[edge]).toBe(value);
    },
    waitForPositioned(node) {
      return waitFor(() => {
        expect(node).not.toHaveStyle({ opacity: 0 });
        expect(node).toBeVisible();
      });
    },
    nativeMeasuredRect,
    expectNoPopupScale,
    measuredRef,
    expect,
    vi: jest,
    describe,
    it: clock.it,
    render: (element, options) => {
      if (focusPropsFixture) focusPropsFixture.current = null;
      return render(element, {
        wrapList: components.wrapList,
        filterableFixture: helper === "filterablePopupConformanceTests",
        filterListFocus: components.filterListFocus,
        ...options,
        selectFixture: file.startsWith("src/select/"),
        pressEditorSpace: components.pressEditorSpace,
        pressFilterKeys: components.pressFilterKeys,
        focusPropsFixture,
        listRefs,
        pressListTab: components.pressListTab,
      });
    },
    REASONS,
    attribute,
    hostInstance,
    nativeAttributeValue: (name, value) =>
      name === "role" && value === "listbox" ? "list" : nativeAttributeValue(name, value),
    isHiddenFromAccessibility: testing.isHiddenFromAccessibility,
    nativeText,
    expectFilterEditorValue(editor, value) {
      // Preserve the exact whitespace checked by the upstream input-value assertion.
      expect(editor).toHaveDisplayValue(value, { normalizer: (text) => text });
    },
    openFilterWithPointer,
    hasFilterInputFocus(input) {
      return latestFocusedHost(popupFocusHosts()) === input;
    },
    popupListItemText(host) {
      const items = [
        ...nativeScreen.queryAllByRole("menuitem"),
        ...nativeScreen.queryAllByRole("option"),
      ];
      const item = items.find((node) => hostInstance(node) === host);
      if (!item) throw new Error("Item callback did not identify a mounted native item");
      return nativeText(item);
    },
    pointer,
    firstNativeChild(node) {
      return node.children.find((child) => typeof child === "object") ?? null;
    },
    expectNativeChild(node) {
      expect(node).toBeOnTheScreen();
      expect(hostInstance(node)).toHaveProperty("focus", expect.any(Function));
    },
    async listPointerEvent(node, type, { relatedTarget, ...fields }) {
      if (type === "pointerLeave") return leavePopupListHost(node, relatedTarget, fields);
      return deliverPressEvent(node, type[0].toUpperCase() + type.slice(1), {
        pointerType: "mouse",
        ...fields,
        isPrimary: true,
        pointerId: 2,
        button: 0,
        buttons: type === "pointerDown" ? 1 : 0,
      });
    },
    recordListRef: (id) => (node) => {
      if (node) listRefs.set(id, node);
      else listRefs.delete(id);
    },
    focusedPopupListHost: (required) => focusedPopupListHost(listRefs, required),
    containsNativeHost,
    dispatchListNavigationKey,
    async pressListSubmitControl(onSubmit) {
      await testing.userEvent.setup().press(nativeScreen.getByRole("button", { name: "Submit" }));
      expect(onSubmit).toHaveBeenCalledTimes(1);
    },
    expectNativeFocus: (node, expected) => {
      if (components.filterListFocus) {
        expect(
          latestFocusedHost(
            popupFocusHosts(),
            hostInstance,
            components.filterListFocus.focusCalls,
          ) === node,
        ).toBe(expected);
        return;
      }
      if (listRefs) {
        expect(hostInstance(focusedPopupListHost(listRefs)) === hostInstance(node)).toBe(expected);
        return;
      }
      if (focusPropsFixture) {
        expect(hostInstance(currentPopupFocus(focusPropsFixture)) === hostInstance(node)).toBe(
          expected,
        );
        return;
      }
      const host = hostInstance(node);
      expect(
        TextInput.State.currentlyFocusedInput() === host ||
          host.focus.mock.contexts.at(-1) === host,
      ).toBe(expected);
    },
    nativeStyles(node) {
      for (let parent = node; parent; parent = parent.parent) {
        if (parent.props.pointerEvents === "none") return { pointerEvents: "none" };
      }
      return { pointerEvents: "auto" };
    },
    nativeFocusEvent: components.filterListFocus
      ? async (node, type) => {
          const host = hostInstance(node);
          if (components.filterListFocus.blur) {
            await components.filterListFocus.blur();
            components.filterListFocus.blur = null;
          }
          if (type === "blur") {
            await nativeFocusEvent(node, "blur");
          } else {
            host.focus();
            await deliverAcceptedNativeFocus(node);
          }
        }
      : nativeFocusEvent,
    expectRemovedControlFocus() {
      const removed = focusPropsFixture.current;
      expect(removed).toBeTruthy();
      expect(removed.focus.mock.contexts).toContain(removed);
      expect(popupFocusHosts().some((node) => hostInstance(node) === removed)).toBe(false);
      expect(TextInput.State.currentlyFocusedInput()).toBeNull();
      expect(currentPopupFocus(focusPropsFixture)).toBeUndefined();
    },
    focusPointerDown: (node, contact) => focusPointerDown(node, contact, focusPropsFixture),
    focusPointerRelease: releasePopupFocusPress,
    enterWithMouse: (target) => pointer(target, "pointerEnter"),
    wait: (delay) => new Promise((resolve) => setTimeout(resolve, delay)),
    waitSingleFrame: () => new Promise((resolve) => requestAnimationFrame(resolve)),
    viewportCurrent(node) {
      let parent = node.parent;
      while (parent && parent.props["data-current"] === undefined) parent = parent.parent;
      return parent;
    },
    viewportPrevious: () =>
      testing.screen.container.queryAll((node) => node.props["data-previous"] !== undefined, {
        includeHidden: true,
      })[0] ?? null,
    ...components,
  };
  const config = loadSource(
    file,
    (source) => {
      const calls = findAll(
        source,
        (node) =>
          ts.isCallExpression(node) &&
          callName(node.expression) === helper &&
          suiteNames(node).join(" › ") === mappings[0].fixtureTitle,
      );
      if (calls.length !== 1) throw new Error(`Expected one ${helper} invocation in ${file}`);
      return `return (${calls[0].arguments[0].getText(source)});`;
    },
    bindings,
    new Set(),
    helper,
  );
  const helperFile = `test/${helper}.tsx`;
  function validateCases(source) {
    const known = new Set(findAll(source, isTest).map(testName));
    for (const title of selected)
      if (!known.has(title)) throw new Error(`Missing upstream helper case ${title}`);
  }
  let run;
  if (nativeOnly) {
    validateCases(readSource(join(upstreamReact, helperFile)));
  } else {
    run = loadSource(
      helperFile,
      (source) => {
        validateCases(source);
        const declarations = source.statements.filter(
          (statement) => ts.isFunctionDeclaration(statement) || ts.isVariableStatement(statement),
        );
        return `${declarations.map((node) => withoutExport(node, source)).join("\n")}\nreturn ${helper};`;
      },
      bindings,
      selected,
      helper,
    );
  }
  const fixtureConfig = components.filterExit
    ? {
        ...config,
        createComponent: (props) => config.createComponent(components.filterExit(props)),
      }
    : helper === "positionerConformanceTests"
      ? positionerConfig(config)
      : config;
  describe(`${file} › ${mappings[0].fixtureTitle}`, () => {
    beforeEach(() => expect.hasAssertions());
    run?.({ ...fixtureConfig, ...configOverrides });
    registerNative?.(fixtureConfig, selected);
  });
}

module.exports = { registerSharedHelper };
