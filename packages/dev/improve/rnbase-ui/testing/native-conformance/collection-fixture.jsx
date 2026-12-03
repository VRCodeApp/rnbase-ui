import { act, cleanup, fireEvent, screen, userEvent } from "@testing-library/react-native";
import { PortalHost } from "@rnbase-ui/react/host";
import { cloneElement, useRef } from "react";
import { StyleSheet, TextInput } from "react-native";

function nativeInputEvent(type, fields) {
  return {
    ...fields,
    type,
    nativeEvent: { ...fields, type },
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
    stopPropagation() {
      this.propagationStopped = true;
    },
    isPropagationStopped() {
      return this.propagationStopped;
    },
    persist() {},
  };
}

export function collectionKeyEvent(fields) {
  return nativeInputEvent("keydown", fields);
}

export async function dispatchCollectionListKey(list, event) {
  await fireEvent(list, "keyDown", event);
}

export function inputText(input) {
  if (input.type !== "TextInput") {
    throw new Error(`Expected an RN TextInput, received ${input.type}`);
  }
  return input.props.value;
}

export async function waitForNativeTimer(duration) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, duration));
  });
}

export function nativeCollectionUser() {
  return userEvent.setup();
}

export const cleanupCollection = cleanup;

export async function pressCollectionAfter(user, node, delay) {
  await waitForNativeTimer(delay);
  await user.press(node);
}

export const collectionAnchor = {
  measureInWindow(receive) {
    receive(40, 80, 80, 32);
  },
};

export async function renderMeasuredCollection(render, element) {
  const result = await render(element);
  const measured = new WeakSet();
  async function layoutNewPositioners() {
    const positioners = screen.container.queryAll(
      (node) => node.props["data-test-collection-positioner"] === "",
      { includeHidden: true },
    );
    for (const positioner of positioners) {
      if (measured.has(positioner)) continue;
      measured.add(positioner);
      await fireEvent.layout(positioner, { x: 0, y: 0, width: 160, height: 124 });
    }
  }
  await layoutNewPositioners();
  return {
    ...result,
    layoutNewPositioners,
    user: {
      ...result.user,
      async press(...args) {
        await result.user.press(...args);
        await layoutNewPositioners();
      },
    },
  };
}

export function previousNativeSibling(node) {
  const siblings = node.parent?.children ?? [];
  return siblings[siblings.indexOf(node) - 1] ?? null;
}

export function expectVisibleCollectionLabel(node) {
  expect(node).toBeOnTheScreen();
  for (let part = node; part; part = part.parent) {
    const style = StyleSheet.flatten(part.props.style);
    expect(style?.display).not.toBe("none");
    expect(style?.opacity).not.toBe(0);
  }
}

export function useFixtureRef(initialize) {
  const ref = useRef(null);
  if (ref.current === null) ref.current = initialize();
  return ref;
}

export function collectionOrder(items) {
  const positions = new WeakMap();
  return new Map(
    items.map((item, index) => [
      item,
      (host) => {
        if (!host) return;
        positions.set(host, index);
        // The RN preset supplies host refs without Fabric's document-order method.
        Object.defineProperty(host, "compareDocumentPosition", {
          configurable: true,
          value(other) {
            const otherIndex = positions.get(other);
            if (otherIndex === undefined || index === otherIndex) return 0;
            return index < otherIndex ? 4 : 2;
          },
        });
      },
    ]),
  );
}

function collectionKey(code) {
  if (code === "Space" || code === "Spacebar") return " ";
  if (/^Key[A-Z]$/.test(code)) return code.at(-1).toLowerCase();
  if (/^Digit[0-9]$/.test(code)) return code.at(-1);
  return code;
}

export async function pressCollectionKey(target, sequence) {
  const tokens = [...sequence.matchAll(/\{(\w+)(?:>(\d+)\/?)?\}|\[(\w+)\]|([^{}[\]])/g)];
  if (!tokens.length || tokens.map(([token]) => token).join("") !== sequence) {
    throw new Error(`Unsupported native key sequence ${sequence}`);
  }
  for (const [, name, repeats, code, character] of tokens) {
    const key = collectionKey(name ?? code ?? character);
    for (let index = 0; index < Number(repeats ?? 1); index += 1) {
      await dispatchCollectionKey(target, key);
    }
  }
}

let selectFilterFocus;
const selectFilterRefs = new Map();

function SelectFilterPortal({ element, ...props }) {
  return <PortalHost>{cloneElement(element, props)}</PortalHost>;
}

export async function renderSelectFilterFixture(render, element) {
  const state = {
    current: null,
    hosts: new Map(),
    layout: undefined,
    lastInput: undefined,
    focusedList: undefined,
  };
  selectFilterFocus = state;
  jest.spyOn(TextInput.State, "currentlyFocusedInput").mockImplementation(() => {
    const focused = state.hosts.get(state.current);
    return focused?.input ? focused.host : undefined;
  });
  const result = await renderMeasuredCollection(render, <SelectFilterPortal element={element} />);
  state.layout = result.layoutNewPositioners;
  await reportSelectFilterFocus();
  return {
    ...result,
    user: {
      ...result.user,
      async press(...args) {
        await result.user.press(...args);
        await reportSelectFilterFocus();
      },
    },
  };
}

async function reportSelectFilterFocus() {
  const state = selectFilterFocus;
  const focus = state.hosts.get(state.current);
  const list = state.focusedList;
  if (list && focus?.host !== list.host) {
    state.focusedList = undefined;
    await fireEvent(
      list.element,
      "blur",
      nativeInputEvent("blur", {
        target: list.host,
        currentTarget: list.host,
        relatedTarget: focus?.host ?? null,
      }),
    );
  }
  if (!focus?.input || focus.host === state.lastInput) return;
  const input = screen.queryByTestId(state.current, { includeHiddenElements: true });
  if (input) {
    state.lastInput = focus.host;
    await fireEvent(
      input,
      "focus",
      nativeInputEvent("focus", {
        target: focus.host,
        currentTarget: focus.host,
        relatedTarget: null,
      }),
    );
  }
}

export function selectFilterHostRef(id, input) {
  if (!selectFilterRefs.has(id)) {
    selectFilterRefs.set(id, (host) => {
      const state = selectFilterFocus;
      if (!host || state.hosts.get(id)?.host === host) return;
      state.hosts.set(id, { host, input });
      Object.defineProperty(host, "focus", {
        configurable: true,
        value() {
          state.current = id;
        },
      });
      if (input) {
        Object.defineProperty(host, "isFocused", {
          configurable: true,
          value: () => state.current === id,
        });
      }
    });
  }
  return selectFilterRefs.get(id);
}

export function focusSelectFilterHost(element) {
  const host = selectFilterFocus.hosts.get(element.props.testID)?.host;
  if (!host) throw new Error(`No forwarded ref for ${element.props.testID}`);
  host.focus();
}

export async function focusSelectFilterTriggerForTyping(element) {
  focusSelectFilterHost(element);
  const { host } = selectFilterFocus.hosts.get(element.props.testID);
  await fireEvent(
    element,
    "focus",
    nativeInputEvent("focus", { target: host, currentTarget: host }),
  );
}

export async function shiftTabSelectFilterInput() {
  const state = selectFilterFocus;
  const { host } = state.hosts.get(state.current);
  const input = screen.getByTestId(state.current, { includeHiddenElements: true });
  await fireEvent(
    input,
    "keyDown",
    nativeInputEvent("keydown", {
      key: "Tab",
      shiftKey: true,
      target: host,
      currentTarget: host,
    }),
  );
  await reportSelectFilterFocus();
}

export async function focusSelectFilterList(element) {
  const state = selectFilterFocus;
  const previous = screen.queryByTestId(state.current, { includeHiddenElements: true });
  const previousHost = state.hosts.get(state.current)?.host;
  focusSelectFilterHost(element);
  const { host } = state.hosts.get(element.props.testID);
  if (previous) {
    state.lastInput = undefined;
    await fireEvent(
      previous,
      "blur",
      nativeInputEvent("blur", {
        target: previousHost,
        currentTarget: previousHost,
        relatedTarget: host,
      }),
    );
  }
  state.focusedList = { element, host };
  await fireEvent(
    element,
    "focus",
    nativeInputEvent("focus", { target: host, currentTarget: host, relatedTarget: previousHost }),
  );
}

export function expectSelectFilterFocus(element) {
  expect(selectFilterFocus.hosts.has(element.props.testID)).toBe(true);
  expect(selectFilterFocus.current).toBe(element.props.testID);
}

export async function pressSelectFilterTrigger(user, trigger) {
  await collectionPointer(trigger, "pointerDown");
  await user.press(trigger);
}

export async function hoverSelectFilterOption(element, entering) {
  const host = selectFilterFocus.hosts.get(element.props.testID)?.host;
  if (!host) throw new Error(`No forwarded ref for ${element.props.testID}`);
  for (const name of entering ? ["pointerEnter", "pointerMove"] : ["pointerLeave"]) {
    await fireEvent(
      element,
      name,
      nativeInputEvent(name.toLowerCase(), {
        target: host,
        currentTarget: host,
        pointerType: "mouse",
      }),
    );
  }
}

export async function selectFilterKeyboard(sequence) {
  for (const key of sequence.match(/\[\w+\]|./gs) ?? []) {
    if (selectFilterFocus.current === null) throw new Error(`No native focus owner for ${key}`);
    const element = screen.getByTestId(selectFilterFocus.current, { includeHiddenElements: true });
    if (element.type === "TextInput" && (key.length === 1 || key === "[Backspace]")) {
      // The native editor applies text insertion and Backspace before reporting a change.
      const previous = inputText(element);
      const next = key === "[Backspace]" ? previous.slice(0, -1) : previous + key;
      await fireEvent(element, "change", nativeInputEvent("change", { text: next, eventCount: 1 }));
    } else {
      await pressCollectionKey(element, key);
      await selectFilterFocus.layout();
      await reportSelectFilterFocus();
    }
  }
}

async function dispatchCollectionKey(target, key) {
  const fields = { key, target, currentTarget: target };
  if (target.type !== "TextInput") {
    await fireEvent(target, "keyDown", nativeInputEvent("keydown", fields));
  } else if (key === "Enter") {
    await fireEvent(
      target,
      "submitEditing",
      nativeInputEvent("submitEditing", { ...fields, text: inputText(target) }),
    );
  } else {
    await fireEvent(target, "keyPress", nativeInputEvent("keydown", fields));
  }
}

const hoveredByRoot = new WeakMap();

export async function changeCollectionHover(target, entering) {
  const root = screen.container;
  const previous = hoveredByRoot.get(root);
  if (previous && previous !== target) {
    await collectionPointer(previous, "pointerLeave", { relatedTarget: target });
  }
  if (entering) {
    hoveredByRoot.set(root, target);
    await collectionPointer(target, "pointerEnter");
    await collectionPointer(target, "pointerMove");
  } else {
    hoveredByRoot.delete(root);
    await collectionPointer(target, "pointerLeave");
  }
}

export async function collectionPointer(target, action, fields = {}) {
  const handler = `on${action[0].toUpperCase()}${action.slice(1)}`;
  let currentTarget = target;
  while (currentTarget.parent && typeof currentTarget.props[handler] !== "function") {
    currentTarget = currentTarget.parent;
  }
  const event = nativeInputEvent(action.toLowerCase(), {
    pointerType: "mouse",
    button: 0,
    buttons: 0,
    ...fields,
    target,
    currentTarget,
  });
  await fireEvent(target, action, event);
}

export async function pressContextButton(target, { clientX = 24, clientY = 48 } = {}) {
  await fireEvent(
    target,
    "pointerDown",
    nativeInputEvent("pointerdown", { button: 2, pointerType: "mouse", clientX, clientY }),
  );
}
