import { format } from "node:util";
import * as React from "react";
import { StyleSheet } from "react-native";
import {
  act,
  fireEvent,
  isHiddenFromAccessibility,
  render,
  screen,
  userEvent,
  waitFor,
} from "@testing-library/react-native";

// The upstream fixture helpers update an element by cloning it with a partial prop update.
export async function renderFixture(element) {
  const result = await render(element);
  return {
    ...result,
    user: userEvent.setup(),
    async setProps(props) {
      await result.rerender(React.cloneElement(element, props));
    },
  };
}

export async function flushMicrotasks() {
  await act(async () => {});
}

export async function expectLoggedError(action, message) {
  const error = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    await action();
    expect(error).toHaveBeenCalledTimes(1);
    expect(format(...error.mock.calls[0])).toContain(message);
  } finally {
    error.mockRestore();
  }
}

export async function nativePress(element) {
  await userEvent.setup().press(element);
}

export async function nativeChangeText(element, text) {
  await fireEvent(element, "change", { nativeEvent: { text, eventCount: 1 } });
}

function cancellableEvent(nativeEvent) {
  return {
    nativeEvent,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
  };
}

export async function nativeFocusEvent(element, eventName, fields = {}) {
  await fireEvent(element, eventName, {
    ...cancellableEvent({ text: element.props.value, ...fields }),
    ...fields,
  });
}

export async function nativeKeyPress(element, fields) {
  await fireEvent(element, "keyPress", cancellableEvent(fields));
}

export async function nativeImageEvent(element, eventName) {
  const nativeEvent =
    eventName === "load"
      ? { source: { width: 1, height: 1, uri: element.props.source?.uri } }
      : { error: "Image failed to load" };
  await fireEvent(element, eventName, { nativeEvent });
}

export function queryNativeRole(method, role, options = {}, waitOptions) {
  const typeMatches =
    role === "textbox"
      ? (node) => node.type === "TextInput" && node.props.accessible !== false
      : (node) => (node.props.role ?? node.props.accessibilityRole) === role;
  const query = () => {
    const candidates =
      options.name === undefined
        ? screen.container.queryAll(typeMatches, { includeHidden: true })
        : screen
            .queryAllByLabelText(options.name, {
              includeHiddenElements: options.includeHiddenElements,
            })
            .filter(typeMatches);
    const matches = candidates.filter(
      (node) => options.includeHiddenElements || !isHiddenFromAccessibility(node),
    );
    if (!matches.length && !method.startsWith("query")) {
      throw new Error(`Unable to find native role: ${role}`);
    }
    if (method.includes("All")) return matches;
    if (matches.length > 1) throw new Error(`Found multiple hosts with native role: ${role}`);
    return matches[0] ?? null;
  };
  return method.startsWith("find") ? waitFor(query, waitOptions) : query();
}

export function queryNativeTextHost(method, selector, value, options, waitOptions) {
  const { role, testID, includeHiddenElements } = selector;
  function resolveHost(text) {
    if (text === null) return null;
    const host = [text, text.parent].find((node) =>
      testID !== undefined
        ? node?.props.testID === testID
        : (node?.props.role ?? node?.props.accessibilityRole) === role,
    );
    if (!host)
      throw new Error(`Matching text is not attached to the native host ${testID ?? role}`);
    return host;
  }
  const text = screen[method](
    value,
    includeHiddenElements ? { ...options, includeHiddenElements } : options,
    waitOptions,
  );
  return method.startsWith("find") ? text.then(resolveHost) : resolveHost(text);
}

const stateProps = {
  "aria-busy": "busy",
  "aria-checked": "checked",
  "aria-disabled": "disabled",
  "aria-expanded": "expanded",
  "aria-pressed": "checked",
  "aria-selected": "selected",
  disabled: "disabled",
};

const valueProps = {
  "aria-valuemin": "min",
  "aria-valuemax": "max",
  "aria-valuenow": "now",
  "aria-valuetext": "text",
};

export function nativeAttribute(node, name) {
  if (name in stateProps) {
    return node.props.accessibilityState?.[stateProps[name]];
  }
  if (name in valueProps) {
    return node.props.accessibilityValue?.[valueProps[name]];
  }
  if (name === "aria-labelledby") {
    const labels = node.props.accessibilityLabelledBy;
    return Array.isArray(labels) ? labels.join(" ") : labels;
  }
  if (name === "id") {
    return node.props.nativeID;
  }
  if (name === "aria-label") return node.props.accessibilityLabel;
  if (name === "aria-hidden") return node.props.accessibilityElementsHidden;
  if (name === "role") return node.props.role ?? node.props.accessibilityRole;
  if (name === "tabindex") return node.props.focusable;
  if (name === "hidden") return nativeStyle(node, "display") === "none" ? "" : undefined;
  const value = node.props[name];
  return name === "data-index" && typeof value === "number" ? String(value) : value;
}

export function nativeHostId(node, textContainer = false) {
  const id = node.props.nativeID;
  if (id !== undefined || !textContainer || node.type !== "Text") return id;
  const parent = node.parent;
  return parent?.children.length === 1 && parent.children[0] === node
    ? parent.props.nativeID
    : undefined;
}

export function expectNativeAttribute(node, name, negated, ...expected) {
  const value = nativeAttribute(node, name);
  if (!expected.length) {
    if (negated) expect(value).toBeUndefined();
    else expect(value).toBeDefined();
    return;
  }
  const normalized = nativeAttributeValue(name, expected[0]);
  if (negated) {
    if (value !== undefined) expect(value).not.toEqual(normalized);
  } else {
    expect(value).toBeDefined();
    expect(value).toEqual(normalized);
  }
}

export function nativeAttributeValue(name, value) {
  if (
    (name in stateProps ||
      ["aria-hidden", "aria-invalid", "aria-multiselectable", "aria-required"].includes(name)) &&
    (value === "true" || value === "false")
  ) {
    return value === "true";
  }
  if (name in valueProps && name !== "aria-valuetext") {
    return Number(value);
  }
  if (name === "tabindex") return Number(value) >= 0;
  return value;
}

export function nativeText(node) {
  return node.children
    .map((child) => (typeof child === "string" ? child : nativeText(child)))
    .join("");
}

export function nativeStyle(node, property) {
  return StyleSheet.flatten(node.props.style)?.[property];
}

export function nativeTabStop(node) {
  // Native composite items stay in the Android focus graph while tracking a separate roving item.
  return node.props["data-composite-highlighted"] === undefined ? -1 : 0;
}
