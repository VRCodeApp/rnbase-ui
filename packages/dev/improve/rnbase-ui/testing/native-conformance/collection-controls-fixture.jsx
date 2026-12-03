import { fireEvent, screen } from "@testing-library/react-native";
import { useRender } from "@rnbase-ui/react/use-render";
import { Platform } from "react-native";
import { nativePress } from "#fixture";

export const ARROW_UP = "ArrowUp";
export const ARROW_DOWN = "ArrowDown";
export const ARROW_LEFT = "ArrowLeft";
export const ARROW_RIGHT = "ArrowRight";

export function mergeRefs(...refs) {
  return (node) => {
    const cleanups = refs.map((ref) =>
      typeof ref === "function" ? ref(node) : (ref && (ref.current = node), undefined),
    );
    if (node) {
      return () =>
        refs.forEach((ref, index) => {
          if (typeof cleanups[index] === "function") cleanups[index]();
          else if (typeof ref === "function") ref(null);
          else if (ref) ref.current = null;
        });
    }
    return undefined;
  };
}

export function ControlPanelHost(props) {
  return useRender({ defaultTagName: "div", props });
}

export function ControlAnchor(props) {
  return useRender({ defaultTagName: "a", props });
}

export function hasNativeFocusEligibility(host) {
  return host.props.focusable !== false;
}

let focused;
const rootRoles = new Set(["tablist", "toolbar"]);

function nativeEvent(fields = {}) {
  return {
    ...fields,
    nativeEvent: fields,
    defaultPrevented: false,
    stopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
    stopPropagation() {
      this.stopped = true;
    },
  };
}

export async function controlFocus(host) {
  if (focused === host) return;
  if (focused?.parent && typeof focused.props.onBlur === "function") {
    await fireEvent(focused, "blur", nativeEvent());
  }
  focused = host;
  if (typeof host.props.onFocus === "function") {
    await fireEvent(host, "focus", nativeEvent());
  }
}

export function hasControlFocus(host) {
  return focused === host;
}

export function resetControlFocus() {
  focused = undefined;
}

function compositeRoot(host) {
  for (let parent = host?.parent; parent; parent = parent.parent) {
    if (
      rootRoles.has(parent.props.role) ||
      (parent.props.role === "group" && typeof parent.props.onKeyDown === "function")
    ) {
      return parent;
    }
  }
  return screen.container;
}

function highlighted(root) {
  return root.queryAll((node) => node.props["data-composite-highlighted"] === "")[0];
}

async function bubbleKey(host, type, fields) {
  const event = nativeEvent(fields);
  const prop = type === "keyDown" ? "onKeyDown" : "onKeyUp";
  // RNTL dispatches to the nearest handler. Deliver the native bubbling event
  // to each ancestor carrying its own handler, respecting propagation.
  for (let current = host; current && !event.stopped; current = current.parent) {
    if (typeof current.props[prop] === "function") {
      await fireEvent(current, type, event);
    }
  }
  return event;
}

export async function controlKeyDown(host, fields) {
  const root = compositeRoot(host);
  const before = highlighted(root);
  const event = await bubbleKey(host, "keyDown", fields);
  const next = highlighted(root);
  // Real hosts emit onFocus after the composite calls focus(). The test
  // renderer exposes the logical highlight but does not emit that event.
  if (event.defaultPrevented && next && before !== next) {
    await controlFocus(next);
  }
  return event;
}

export async function controlSelection(host, start, end) {
  await fireEvent(host, "selectionChange", {
    nativeEvent: { selection: { start, end } },
  });
}

export async function controlKeyboard(sequence) {
  const tokens = [...sequence.matchAll(/\[([^\]]+)\]|\{([^}]+)\}|([^[{}]+)/g)].map(
    (match) => match[1] ?? match[2] ?? match[3],
  );
  const modifiers = {};
  for (const token of tokens) {
    const modifier = /^(\/?)(Shift|Alt|Control|Meta)(?:Left|Right)?(>)?$/.exec(token);
    if (modifier) {
      const field = { Shift: "shiftKey", Alt: "altKey", Control: "ctrlKey", Meta: "metaKey" }[
        modifier[2]
      ];
      const released = modifier[1] === "/";
      modifiers[field] = !released;
      if (focused) {
        await bubbleKey(focused, released ? "keyUp" : "keyDown", {
          ...modifiers,
          key: modifier[2],
        });
        if (!released && !modifier[3]) {
          modifiers[field] = false;
          await bubbleKey(focused, "keyUp", { ...modifiers, key: modifier[2] });
        }
      }
      continue;
    }
    const release = token.startsWith("/");
    const hold = token.endsWith(">");
    const name = release ? token.slice(1) : hold ? token.slice(0, -1) : token;
    const key = name === "Space" ? " " : name;
    if (key === "Tab") {
      if ((focused && compositeRoot(focused) !== screen.container) || modifiers.shiftKey) {
        throw new Error("Native fixture needs an explicit focus target");
      }
      const first =
        highlighted(screen.container) ??
        screen.container.queryAll(
          (node) => node.props.role === "button" && node.props.focusable !== false,
        )[0];
      if (!first) throw new Error("No native composite entry target");
      await controlFocus(first);
      continue;
    }
    if (!focused) throw new Error("Native keyboard action requires a focused host");
    const from = focused;
    if (!release) await controlKeyDown(from, { ...modifiers, key });
    if (!hold) await bubbleKey(from, "keyUp", { ...modifiers, key });
  }
}

export async function controlEnter() {
  const target = focused;
  await controlKeyboard("[Enter]");
  if (Platform.OS === "android") {
    // Android delivers a native press after Enter on focusable clickable views.
    await nativePress(target);
  }
}
