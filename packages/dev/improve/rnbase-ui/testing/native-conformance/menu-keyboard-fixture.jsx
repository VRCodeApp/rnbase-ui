import * as React from "react";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { findNodeHandle, StyleSheet, TextInput } from "react-native";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  collectionAnchor,
  collectionKeyEvent,
  renderMeasuredCollection,
  waitForNativeTimer,
} from "#collection-fixture";

// Supply the Android view manager boundary. The packed package still binds its real
// hardware scopes, receives the native event and issues its normal focus command.
jest.mock("react-native", () => {
  const native = jest.requireActual("react-native");
  const react = jest.requireActual("react");
  const tags = new WeakMap();
  const hosts = new Map();
  const triggerTags = new WeakMap();
  let nextTag = 0;
  const scopeName = "RnbaseHardwareKeyScope";
  function Scope({ ref, ...props }) {
    const host = react.useRef(null);
    react.useImperativeHandle(ref, () => host.current, []);
    react.useLayoutEffect(() => {
      const view = host.current;
      if (view && props.menuTrigger && props.inputTag) {
        triggerTags.set(view, props.inputTag);
        return () => triggerTags.delete(view);
      }
    }, [props.menuTrigger, props.inputTag]);
    return react.createElement(native.View, {
      ...props,
      ref: host,
      "data-test-menu-key-scope": "",
    });
  }
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "android" };
      if (property === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name) =>
            name === scopeName || native.UIManager.hasViewManagerConfig(name),
          getViewManagerConfig: (name) =>
            name === scopeName
              ? {
                  NativeProps: {
                    menuBindings: "Array",
                    filterTrigger: "boolean",
                    comboboxTabBindings: "Array",
                    menuTabAnchor: "Map",
                    dialogKeyboardMode: "String",
                    popoverTabBindings: "Array",
                    popupTabBindings: "Array",
                    ...(process.env.RNBASE_POPUP_TAB_MANAGER !== "popup" && {
                      controlledPopupTabBindings: "Array",
                      skipKeyboardTab: "boolean",
                    }),
                  },
                }
              : native.UIManager.getViewManagerConfig(name),
        };
      }
      if (property === "requireNativeComponent") {
        return (name) => (name === scopeName ? Scope : native.requireNativeComponent(name));
      }
      if (property === "findNodeHandle") {
        return (host) => {
          if (!host) return null;
          if (!tags.has(host)) {
            const tag = ++nextTag;
            tags.set(host, tag);
            hosts.set(tag, new WeakRef(host));
            mockHostFocus.set(host, host.focus);
          }
          return tags.get(host);
        };
      }
      if (property === "codegenNativeCommands") {
        return (options) => {
          function focus(tag) {
            const host = hosts.get(tag)?.deref();
            if (host) mockHostFocus.get(host)?.call(host);
          }
          if (options.supportedCommands.includes("commitFilterKey")) {
            return { commitFilterKey: (...args) => mockCommitFilterKey(...args) };
          }
          if (options.supportedCommands.includes("focusMenuTarget")) {
            return { focusMenuTarget: (_scope, tag) => focus(tag) };
          }
          if (options.supportedCommands.includes("focusMenuTargetFrom")) {
            return {
              focusMenuTargetFrom(_scope, source, tag) {
                if (hosts.get(source)?.deref()?.isFocused()) focus(tag);
              },
            };
          }
          if (options.supportedCommands.includes("focusMenuTabTarget")) {
            return {
              focusMenuTabTarget(scope, source, target) {
                if (mockListTabCommand.getMockImplementation()) {
                  mockListTabCommand(triggerTags.get(scope), source, target);
                  return;
                }
                if (mockRecordTabCommand("focusMenuTabTarget", [source, target])) return;
                if (hosts.get(source)?.deref()?.isFocused())
                  focus(target || triggerTags.get(scope));
              },
            };
          }
          if (options.supportedCommands.includes("focusControlledPopupTabTarget")) {
            return {
              focusControlledPopupTabTarget(_scope, ...args) {
                mockRecordTabCommand("focusControlledPopupTabTarget", args);
              },
            };
          }
          return native.codegenNativeCommands(options);
        };
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

let current;
const mockHostFocus = new WeakMap();
export const mockCommitFilterKey = jest.fn();
export const mockListTabCommand = jest.fn();
export function acceptListTabFocus(host) {
  mockHostFocus.get(host).call(host);
}
export function filterFocusCalls(host) {
  return (mockHostFocus.get(host) ?? host.focus).mock;
}
const refs = new Map();

function mockRecordTabCommand(name, args) {
  if (!current?.captureTabCommands) return false;
  const { hosts, excluded } = readMenuTabCommit();
  current.tabCommands.push({ name, args, commit: { hosts, excluded } });
  return true;
}

afterEach(() => {
  current = undefined;
  refs.clear();
  mockListTabCommand.mockReset();
});

function renderedText(node) {
  if (typeof node === "string") return node;
  if (typeof node.text === "string") return node.text;
  return node.children.map(renderedText).join("");
}

function rendererHost(host) {
  return host?._reactInternals?.child?.stateNode ?? host;
}

export function expectMenuContainsHost(parent, child) {
  expect(containsRendererHost(hostOf(parent), child)).toBe(true);
}

function containsRendererHost(host, descendant) {
  const ancestor = rendererHost(host);
  for (let node = rendererHost(descendant); node; node = node.parent) {
    if (node === ancestor) return true;
  }
  return false;
}

export function observeMenuHost(id, input) {
  if (!refs.has(id)) {
    refs.set(id, (host) => {
      if (!host) {
        current?.hosts.delete(id);
        return;
      }
      const state = current;
      if (!state || state.hosts.get(id)?.host === host) return;
      state.hosts.set(id, { host, input });
      // RN preset mocks these methods with function objects shared by distinct hosts.
      Object.defineProperties(host, {
        focus: { configurable: true, value: () => (state.focused = id) },
        isFocused: { configurable: true, value: () => state.focused === id },
        measureInWindow: {
          configurable: true,
          value: (receive) => collectionAnchor.measureInWindow(receive),
        },
      });
      if (state.observeText) {
        // The RN preset gives refs a mock class around a single renderer host. Read its committed
        // children to model Fabric textContent, including text emitted by opaque components.
        Object.defineProperty(host, "textContent", {
          configurable: true,
          get: () => renderedText(rendererHost(host)),
        });
      }
      if (state.observeContainment) {
        Object.defineProperties(host, {
          contains: {
            configurable: true,
            value: (descendant) => containsRendererHost(host, descendant),
          },
          isConnected: {
            configurable: true,
            get: () => state.hosts.get(id)?.host === host,
          },
        });
      }
      if (state.observeOrder) {
        // Fabric compares connected native hosts by tree order. The preset's refs have no
        // traversal API, so read renderer order at comparison time, including after insertion.
        Object.defineProperty(host, "compareDocumentPosition", {
          configurable: true,
          value(other) {
            if (screen.isDetached || host === other) return 0;
            const nodes = screen.container.queryAll((node) => state.hosts.has(idOf(node)), {
              includeHidden: true,
              deep: true,
            });
            const orderedHosts = nodes.map((node) => state.hosts.get(idOf(node)).host);
            const from = orderedHosts.indexOf(host);
            const to = orderedHosts.indexOf(other);
            if (from < 0 || to < 0) return 0;
            return from < to ? 4 : 2;
          },
        });
      }
    });
  }
  return refs.get(id);
}

function MenuFixture({ element, ...props }) {
  return <PortalHost>{React.cloneElement(element, props)}</PortalHost>;
}

export async function renderMenuKeyboard(
  render,
  element,
  {
    observeOrder = false,
    observeText = false,
    observeContainment = false,
    deliverFocusTransitions = false,
    wrapPortalHost = true,
    captureTabCommands = false,
  } = {},
) {
  current = {
    hosts: new Map(),
    selections: new Map(),
    focused: undefined,
    delivered: undefined,
    lastKeyPayload: undefined,
    layout: undefined,
    observeOrder,
    observeText,
    observeContainment,
    deliverFocusTransitions,
    captureTabCommands,
    tabCommands: [],
  };
  jest.spyOn(TextInput.State, "currentlyFocusedInput").mockImplementation(() => {
    const target = current.hosts.get(current.focused);
    return target?.input ? target.host : undefined;
  });
  const wrap = (fixture) => (wrapPortalHost ? <MenuFixture element={fixture} /> : fixture);
  const result = await renderMeasuredCollection(render, wrap(element));
  current.layout = result.layoutNewPositioners;
  return {
    ...result,
    async rerender(updated) {
      await result.rerender(wrap(updated));
      await current.layout();
    },
    user: {
      ...result.user,
      async press(target, ...args) {
        if (target.type === "TextInput") await focusMenuHost(target);
        return result.user.press(target, ...args);
      },
    },
  };
}

function idOf(element) {
  return element.props["data-test-menu-host"];
}

function observedElement(element) {
  let node = element;
  while (node && idOf(node) === undefined && node.type === "Text") node = node.parent;
  if (!node || !current.hosts.has(idOf(node))) {
    throw new Error(`Menu test did not observe the public host for ${element.type}`);
  }
  return node;
}

function hostOf(element) {
  return current.hosts.get(idOf(observedElement(element))).host;
}

export function readMenuTabCommit() {
  const all = (predicate) => screen.container.queryAll(predicate, { includeHidden: true });
  const hosts = all((node) => current.hosts.has(idOf(node))).map((node) => ({
    id: idOf(node),
    tag: findNodeHandle(hostOf(node)),
    accessible: node.props.accessible,
    focusable: node.props.focusable,
    tabIndex: node.props.tabIndex,
    disabled: node.props.accessibilityState?.disabled,
    display: StyleSheet.flatten(node.props.style)?.display,
  }));
  const scopes = all((node) => node.props["data-test-menu-key-scope"] === "");
  return {
    hosts,
    menu: scopes.find((scope) => scope.props.menuTabAnchor)?.props.menuTabAnchor,
    menuBindings: scopes.find((scope) => scope.props.menuTabAnchor)?.props.menuBindings,
    triggerScope: scopes.find((scope) => scope.props.menuTrigger)?.props.inputTag,
    popover: scopes.flatMap((scope) => scope.props.popoverTabBindings ?? []),
    popup: scopes.flatMap((scope) => scope.props.popupTabBindings ?? []),
    controlled: scopes.flatMap((scope) => scope.props.controlledPopupTabBindings ?? []),
    excluded: scopes
      .filter((scope) => scope.props.skipKeyboardTab)
      .map((scope) => scope.props.inputTag),
    commands: current.tabCommands.slice(),
  };
}

export async function deliverCapturedMenuTab(payload) {
  await deliverFocus();
  const scopes = screen.container.queryAll(
    (node) => node.props["data-test-menu-key-scope"] === "",
    { includeHidden: true },
  );
  const source = current.hosts.get(current.focused)?.host;
  expect(findNodeHandle(source)).toBe(payload.focusedTag);
  const scope = scopes.find((node) =>
    payload.popoverTabBinding === undefined
      ? node.props.menuTabAnchor && bindingsFor(node, payload.focusedTag, "Tab")
      : node.props.controlledPopupTabBindings?.some(
          (entry) => entry.id === payload.popoverTabBinding,
        ),
  );
  expect(scope).toBeDefined();
  await fireEvent(scope, "hardwareKey", collectionKeyEvent({ ...payload, target: source }));
}

export function expectMenuFocus(element, negated) {
  const expected = idOf(observedElement(element));
  if (negated) expect(current.focused).not.toBe(expected);
  else expect(current.focused).toBe(expected);
}

export async function focusFirstNativeMenubarTrigger() {
  const target = screen
    .queryAllByRole("menuitem")
    .find((trigger) => trigger.props.focusable === true);
  if (target) await focusMenuHost(target);
}

export function expectNoMenuFocus() {
  expect(current.focused).toBeUndefined();
}

export function isMenuHostHighlighted(element) {
  return observedElement(element).props["data-highlighted"] !== undefined;
}

export function expectMenuKeyboardPayload(event) {
  expect(event === current.lastKeyPayload).toBe(true);
}

export function expectMenuCallbackHost(host, element) {
  expect(host === hostOf(element)).toBe(true);
}

export function menuCallbackHost(element) {
  return hostOf(element);
}

export function menuEventHostId(host) {
  if (!host) return undefined;
  const node = screen.container.queryAll(
    (element) => current.hosts.get(idOf(element))?.host === host,
    { includeHidden: true },
  )[0];
  return node?.props.nativeID;
}

export function isMenuHostConnected(host) {
  return Array.from(current.hosts.values()).some((entry) => entry.host === host);
}

async function deliverFocus() {
  if (current.delivered === current.focused) return;
  if (current.deliverFocusTransitions && current.hosts.has(current.delivered)) {
    const previous = screen.container.queryAll((node) => idOf(node) === current.delivered, {
      includeHidden: true,
    })[0];
    current.delivered = undefined;
    if (previous) {
      await dispatchMenuHostEvent(previous, "blur", menuFocusEvent(hostOf(previous), "blur"));
    }
  }
  const element = screen.container.queryAll(
    (node) => idOf(node) !== undefined && idOf(node) === current.focused,
    { includeHidden: true },
  )[0];
  if (element) {
    current.delivered = current.focused;
    const host = hostOf(element);
    await dispatchMenuHostEvent(element, "focus", menuFocusEvent(host, "focus"));
  }
}

export async function focusMenuHost(element) {
  await deliverFocus();
  requestMenuHostFocus(element);
  await deliverFocus();
}

export function requestMenuHostFocus(element) {
  hostOf(element).focus();
}

export async function pressMenuPointer(element, settleFocus = false) {
  element = observedElement(element);
  const host = hostOf(element);
  const target = findNodeHandle(host);
  const timeStamp = Date.now();
  const event = collectionKeyEvent({ target: host, currentTarget: host });
  await fireEvent(element, "pointerDown", {
    ...event,
    type: "pointerdown",
    nativeEvent: { pointerType: "mouse", detail: 1, button: 0, buttons: 1, target, timeStamp },
  });
  await releaseMenuPress(element, host, target, timeStamp);
  if (settleFocus) await waitMenuFrame();
}

export async function pressMenuPointerType(element, pointerType, holdMs) {
  const host = hostOf(element);
  const tag = findNodeHandle(host);
  const timeStamp = Date.now();
  await sendMenuPointer(element, "pointerDown", {
    pointerType,
    button: 0,
    buttons: 1,
    width: 10,
    height: 10,
    pressure: 0.5,
    timeStamp,
  });
  if (holdMs === undefined) {
    await waitMenuFrame();
  } else {
    await waitForNativeTimer(holdMs);
  }
  const releaseTime = holdMs === undefined ? timeStamp + 10 : Date.now();
  await sendMenuPointer(element, "pointerUp", {
    pointerType,
    button: 0,
    buttons: 0,
    timeStamp: releaseTime,
  });
  await releaseMenuPress(element, host, tag, releaseTime);
}

export async function releaseMenuTouch(element) {
  element = observedElement(element);
  const host = hostOf(element);
  await releaseMenuPress(element, host, findNodeHandle(host), Date.now());
}

export async function activateMenuAccessibility(element, settle = true) {
  const owner = observedElement(element);
  const host = hostOf(owner);
  const target = element === owner ? host : element;
  const event = collectionKeyEvent({ target, currentTarget: host, actionName: "activate" });
  expect(owner.props.accessibilityActions).toContainEqual({ name: "activate" });
  await fireEvent(owner, "accessibilityAction", {
    ...event,
    type: "accessibilityAction",
    nativeEvent: { actionName: "activate", target: findNodeHandle(target) },
  });
  if (settle) {
    await current.layout();
    await deliverFocus();
  }
}

export async function activateStockAccessibility(element) {
  const host = hostOf(element);
  // Android's stock accessible View activates through click with only a native target tag.
  await dispatchMenuDefaultClick(element, host, findNodeHandle(host));
  await current.layout();
  await deliverFocus();
}

export async function pressOutsideMenu(target, pressTarget) {
  const touch = { identifier: 0, pageX: 12, pageY: 12, timestamp: Date.now() };
  for (const [phase, touches] of [
    ["touchStart", [touch]],
    ["touchEnd", []],
  ]) {
    const event = collectionKeyEvent({ target });
    event.type = phase.toLowerCase();
    event.nativeEvent = { ...touch, touches, changedTouches: [touch] };
    await dispatchMenuHostEvent(target, phase, event);
    if (phase === "touchStart") await pressTarget?.(target);
  }
}

export function menuBackdropSurfaces() {
  return screen.container.queryAll(
    ({ props }) =>
      props.role === "presentation" &&
      props.accessible === false &&
      typeof props.onTouchStart === "function" &&
      props.pointerEvents !== "none",
    { includeHidden: true },
  );
}

export async function hoverMenuPointer(element, fields) {
  const point = { pageX: 48, pageY: 90, ...fields };
  await sendMenuPointer(element, "pointerEnter", point);
  await moveMenuPointer(element, point);
}

// `fabricPayload` matches the installed host, whose native pointer payload has no event type.
function menuPointer(target, phase, { fabricPayload, ...fieldsOverride } = {}) {
  const host = idOf(target) ? hostOf(target) : target;
  const fields = {
    pointerType: "mouse",
    button: -1,
    buttons: 0,
    clientX: 48,
    clientY: 90,
    target: host,
    currentTarget: host,
    ...fieldsOverride,
  };
  const event = collectionKeyEvent(fields);
  event.type = phase.toLowerCase();
  if (fabricPayload) delete event.nativeEvent.type;
  else event.nativeEvent.type = event.type;
  return event;
}

export function dispatchMenuPointerEnter(target) {
  target.props.onPointerEnter(menuPointer(target, "pointerEnter"));
}

export async function emitMenuPointer(target, phase, fields) {
  const event = menuPointer(target, phase, fields);
  await fireEvent(target, phase, event);
  await current.layout();
  return event.nativeEvent;
}

export async function sendMenuPointer(target, phase, fields) {
  await emitMenuPointer(target, phase, fields);
}

export async function moveMenuPointer(target, fields) {
  const event = menuPointer(target, "pointerMove", fields);
  await dispatchMenuHostEvent(target, "pointerMove", event);
  await current.layout();
  if (current.deliverFocusTransitions) await deliverFocus();
  return event.nativeEvent;
}

async function releaseMenuPress(element, host, target, timeStamp) {
  const event = collectionKeyEvent({ target: host, currentTarget: host });
  // Fabric's Pressability release carries contact data and a tag, without a DOM click type.
  const touch = {
    identifier: 0,
    locationX: 25,
    locationY: 12,
    pageX: 25,
    pageY: 12,
    target,
    timeStamp,
    timestamp: timeStamp,
  };
  await fireEvent.press(element, {
    ...event,
    type: "responderRelease",
    nativeEvent: { ...touch, touches: [], changedTouches: [touch] },
  });
  await current.layout();
  await deliverFocus();
}

export async function blurMenuHost(element) {
  element = observedElement(element);
  if (current.focused === idOf(element)) current.focused = undefined;
  current.delivered = undefined;
  await dispatchMenuHostEvent(element, "blur", menuFocusEvent(hostOf(element), "blur"));
}

function menuFocusEvent(host, type) {
  const event = collectionKeyEvent({ target: host, currentTarget: host });
  return { ...event, type, nativeEvent: { type, target: findNodeHandle(host) } };
}

export function menuCaret(element, edge) {
  return current.selections.get(hostOf(element))?.[edge] ?? element.props.value.length;
}

export async function selectMenuCaret(element, start, end) {
  current.selections.set(hostOf(element), { start, end });
  await fireEvent(element, "selectionChange", { nativeEvent: { selection: { start, end } } });
}

async function editorDefaultKey(input, key) {
  const value = input.props.value;
  const start = menuCaret(input, "start");
  const end = menuCaret(input, "end");
  const cursor = {
    Home: 0,
    End: value.length,
    ArrowLeft: Math.max(0, start - 1),
    ArrowRight: Math.min(value.length, end + 1),
  }[key];
  if (cursor !== undefined) {
    await selectMenuCaret(input, cursor, cursor);
  } else if (key.length === 1) {
    // The renderer has no editor. Report the edit and selection a native text input delivers
    // after a character key that the Menu handler leaves to the platform.
    const nextValue = `${value.slice(0, start)}${key}${value.slice(end)}`;
    await fireEvent(input, "change", { nativeEvent: { text: nextValue, eventCount: 1 } });
    await selectMenuCaret(input, start + 1, start + 1);
  }
}

function bindingsFor(node, tag, key) {
  const { inputTag, menuBindings, keyBindings } = node.props;
  if (inputTag === tag) return keyBindings.includes(key);
  return menuBindings?.some((item) => item.tag === tag && item.keys.includes(key));
}

function findScope(tag, key, node) {
  const scopes = screen.container.queryAll(
    (child) => child.props["data-test-menu-key-scope"] === "",
    {
      includeHidden: true,
      deep: true,
    },
  );
  const bound = scopes.find((scope) => bindingsFor(scope, tag, key));
  if (bound || key !== "Escape") return bound;
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (scopes.includes(parent) && parent.props.keyBindings.includes(key)) return parent;
  }
  return undefined;
}

export function hasMenuKeyBinding(node, key) {
  return Boolean(findScope(findNodeHandle(hostOf(node)), key, node));
}

export async function pressBoundMenuTab(source, destination, anchor, backward = false) {
  await deliverFocus();
  expectMenuFocus(source);
  const host = hostOf(source);
  const focusedTag = findNodeHandle(host);
  const scope = findScope(focusedTag, "Tab", source);
  expect(scope?.props.menuTabAnchor).toEqual({
    tag: findNodeHandle(hostOf(anchor)),
    backwardOnly: anchor.props.role === "menuitem",
    contextMenu: false,
  });
  const event = collectionKeyEvent({
    key: "Tab",
    shiftKey: backward,
    focusedTag,
    menuTabTarget: destination == null ? 0 : findNodeHandle(hostOf(destination)),
    target: host,
  });
  await fireEvent(scope, "hardwareKey", event);
  await current.layout();
  await deliverFocus();
}

export function bindPopupTab(popup, trigger, backwardOnly) {
  const popupTag = findNodeHandle(hostOf(popup));
  const triggerTag = findNodeHandle(hostOf(trigger));
  const scope = screen.container.queryAll(
    (child) => child.props["data-test-menu-key-scope"] === "" && !!child.props.popupTabBindings,
    { includeHidden: true },
  )[0];
  const binding = scope?.props.popupTabBindings.find((entry) => entry.popupTag === popupTag);
  expect(binding).toEqual({ id: expect.any(Number), popupTag, triggerTag, backwardOnly });
  return async (source, shiftKey) => {
    await deliverFocus();
    expectMenuFocus(source);
    const host = hostOf(source);
    const event = collectionKeyEvent({
      key: "Tab",
      shiftKey,
      focusedTag: findNodeHandle(host),
      popupTabBinding: binding.id,
      target: host,
    });
    await fireEvent(scope, "hardwareKey", event);
    await current.layout();
    await deliverFocus();
    return event.nativeEvent;
  };
}

async function dispatchMenuHostEvent(target, name, event) {
  // The test renderer dispatches to one host per fireEvent call. Preserve the
  // renderer event's target and bubble only through hosts React Native rendered.
  const handler = `on${name[0].toUpperCase()}${name.slice(1)}`;
  await act(() => {
    if (current.deliverFocusTransitions && (name === "focus" || name === "blur")) {
      const ancestors = [];
      for (let node = target; node; node = node.parent) ancestors.push(node);
      const capture = `${handler}Capture`;
      for (const node of ancestors.reverse()) {
        if (event.isPropagationStopped()) break;
        if (node.props[capture]) {
          event.currentTarget = idOf(node) ? hostOf(node) : node;
          node.props[capture](event);
        }
      }
    }
    for (let node = target; node && !event.isPropagationStopped(); node = node.parent) {
      if (node.props[handler]) {
        event.currentTarget = idOf(node) ? hostOf(node) : node;
        node.props[handler](event);
      }
    }
  });
}

export async function waitMenuFrame() {
  await current.layout();
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await deliverFocus();
}

export async function dispatchMenuHostKey(target, fields, phase) {
  await deliverFocus();
  const host = hostOf(target);
  const key = fields.key === "Space" ? " " : fields.key;
  const event = collectionKeyEvent({ ...fields, key, target: host, currentTarget: host });
  event.type = event.nativeEvent.type = phase.toLowerCase();
  await dispatchMenuHostEvent(target, phase, event);
  if (
    phase === "keyDown" &&
    key === "Enter" &&
    current.hosts.has(idOf(target)) &&
    target.props.onClick &&
    !target.props.accessibilityState?.disabled &&
    !event.isDefaultPrevented()
  ) {
    await dispatchMenuDefaultClick(target, host, findNodeHandle(host));
  }
  await current.layout();
  await deliverFocus();
  return !event.isDefaultPrevented();
}

function dispatchMenuDefaultClick(target, host, tag) {
  // ReactViewManager's default click carries only the target tag and timestamp.
  return fireEvent(target, "click", {
    ...collectionKeyEvent({ target: host, currentTarget: host }),
    type: "click",
    nativeEvent: { target: tag, timeStamp: Date.now() },
  });
}

export async function pressMenuKeys(sequence, { requireEditorBinding = false } = {}) {
  const tokens = [...sequence.matchAll(/\{(\w+)\}|\[(\w+)\]|([^{}[\]])/gu)];
  if (!tokens.length || tokens.map(([token]) => token).join("") !== sequence) {
    throw new Error(`Unsupported Menu keyboard sequence ${sequence}`);
  }
  for (const [, name, code, character] of tokens) {
    await deliverFocus();
    const target = screen.container.queryAll(
      (node) => idOf(node) !== undefined && idOf(node) === current.focused,
      { includeHidden: true },
    )[0];
    if (!target)
      throw new Error(`Menu keyboard has no focused host for ${name ?? code ?? character}`);
    const rawKey = name ?? code ?? character;
    const key = rawKey === "Space" ? " " : rawKey;
    const host = hostOf(target);
    const tag = findNodeHandle(host);
    const scope = findScope(tag, key, target);
    if (requireEditorBinding && (target.type !== "TextInput" || scope?.props.inputTag !== tag)) {
      throw new Error(`No Android editor binding for ${key} on the focused Menu.Input`);
    }
    const event = collectionKeyEvent({ key, focusedTag: tag, target: host, currentTarget: host });
    current.lastKeyPayload = event.nativeEvent;
    if (scope) {
      await fireEvent(scope, "hardwareKey", event);
    } else if (target.type === "TextInput") {
      if (key === "Enter") {
        const text = target.props.value;
        const timeStamp = Date.now();
        if (text) {
          await fireEvent(target, "keyPress", {
            ...collectionKeyEvent({ target: host, currentTarget: host }),
            type: "keyPress",
            nativeEvent: { key, target: tag, timeStamp },
          });
        }
        await fireEvent(target, "submitEditing", {
          ...collectionKeyEvent({ target: host, currentTarget: host }),
          type: "submitEditing",
          nativeEvent: { text, target: tag, timeStamp },
        });
      } else if (key.length === 1) {
        await fireEvent(target, "keyPress", event);
      } else {
        await dispatchMenuHostEvent(target, "keyDown", event);
      }
      if (!event.isDefaultPrevented() && current.hosts.has(idOf(target))) {
        await editorDefaultKey(target, key);
      }
    } else if (key === "Enter" && target.type !== "Text" && target.props.onClick) {
      await dispatchMenuDefaultClick(target, host, tag);
    } else {
      await dispatchMenuHostEvent(target, "keyDown", event);
      if (key === " " && target.props.onKeyUp) {
        await fireEvent(target, "keyUp", {
          ...collectionKeyEvent({ key, target: host, currentTarget: host }),
          type: "keyup",
        });
      }
    }
    await current.layout();
    await act(async () => {});
    await deliverFocus();
  }
}
