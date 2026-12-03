import { act, fireEvent, screen } from "@testing-library/react-native";
import { AccessibilityInfo, TextInput } from "react-native";
import { collectionKeyEvent, waitForNativeTimer } from "#collection-fixture";

const inputRegistry = require("react-native/Libraries/Components/TextInput/TextInputState").default;
let fixture;

afterEach(() => {
  const editor = fixture?.notified;
  if (editor?.input && TextInput.State.currentlyFocusedInput() === editor.host) {
    inputRegistry.blurInput(editor.host);
  }
  fixture = undefined;
});

function nativeEvent(type, fields) {
  const event = collectionKeyEvent(fields);
  event.type = type;
  event.nativeEvent.type = type;
  return event;
}

async function deliverEditorEvent(target, name, event) {
  // The renderer's touch-responder restriction also hides focus and hardware events on a
  // read-only TextInput. Deliver those events directly to the mounted native handlers.
  if (target.type === "TextInput" && target.props.editable === false) {
    const handler = target.props[`on${name[0].toUpperCase()}${name.slice(1)}`];
    await act(() => handler?.(event));
  } else {
    await fireEvent(target, name, event);
  }
}

export async function renderComboboxEditing(render, element, observeAccessibilityFocus = false) {
  fixture = {
    refs: new Map(),
    selections: new Map(),
    focused: null,
    notified: null,
    eventCount: 0,
  };
  if (observeAccessibilityFocus) {
    fixture.accessibilityFocus = jest
      .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
      .mockImplementation(() => {});
  }
  const result = await render(element);
  return {
    ...result,
    user: {
      ...result.user,
      async press(target, ...args) {
        if (target.type === "TextInput") await focusComboboxHost(target);
        if (target.type === "TextInput" && target.props.editable === false) {
          const host = fixture.refs.get(target.props.testID)?.host;
          await deliverEditorEvent(
            target,
            "pressIn",
            nativeEvent("pressin", { target: host, currentTarget: host }),
          );
        } else {
          await result.user.press(target, ...args);
        }
        await notifyFocus();
      },
      async type(target, ...args) {
        await focusComboboxHost(target);
        await result.user.type(target, ...args);
        const end = target.props.value?.length ?? 0;
        await setComboboxSelection(target, end, end);
        await notifyFocus();
      },
    },
  };
}

export function comboboxEditingRef(id, input) {
  return (host) => {
    const state = fixture;
    if (host == null) return;
    if (state.refs.get(id)?.host === host) return;
    const entry = { id, host, input };
    state.refs.set(id, entry);
    Object.defineProperty(host, "focus", {
      configurable: true,
      value() {
        state.focused = entry;
      },
    });
    if (input) {
      Object.defineProperty(host, "isFocused", {
        configurable: true,
        value: () => state.focused?.host === host,
      });
    }
  };
}

async function notifyFocus() {
  const target = fixture.focused;
  const previous = fixture.notified;
  if (target?.host === previous?.host) return;
  fixture.notified = target;
  if (previous?.input) inputRegistry.blurInput(previous.host);
  if (target?.input) inputRegistry.focusInput(target.host);
  for (const [entry, name, other] of [
    [previous, "blur", target],
    [target, "focus", previous],
  ]) {
    const node = entry && screen.queryByTestId(entry.id, { includeHiddenElements: true });
    if (!node) continue;
    await deliverEditorEvent(
      node,
      name,
      nativeEvent(name, {
        target: entry.host,
        currentTarget: entry.host,
        relatedTarget: other?.host ?? null,
      }),
    );
  }
  if (target) await waitForNativeTimer(0);
}

export async function flushComboboxFocus() {
  await notifyFocus();
}

export async function focusComboboxHost(target) {
  const entry = fixture.refs.get(target.props.testID);
  if (!entry) throw new Error("No registered Combobox host for the requested focus target");
  if (
    (target.props.accessibilityState?.disabled || target.props.disabled) &&
    !target.props.focusable
  )
    return;
  entry.host.focus();
  await notifyFocus();
}

export function expectComboboxHostFocus(target, focused) {
  const entry = fixture.refs.get(target.props.testID);
  if (!entry) throw new Error("No registered Combobox host for the focus assertion");
  expect(
    (entry.input ? TextInput.State.currentlyFocusedInput() : fixture.focused?.host) === entry.host,
  ).toBe(focused);
}

export function expectComboboxAccessibilityFocus(target) {
  const host = fixture.refs.get(target.props.testID)?.host;
  if (!host) throw new Error("No registered Combobox accessibility focus target");
  const call = fixture.accessibilityFocus.mock.lastCall;
  expect(call?.[0] === host).toBe(true);
  expect(call?.[1]).toBe("focus");
}

function targetForKeyboard() {
  if (fixture.focused) {
    const focused = screen.queryByTestId(fixture.focused.id, { includeHiddenElements: true });
    if (focused) return focused;
  }
  const inputs = screen.container.queryAll((node) => node.type === "TextInput");
  if (inputs.length !== 1) throw new Error("Expected one native editor for an unbound key");
  return inputs[0];
}

export async function comboboxKeyDown(target, fields, bubble = false) {
  const entry = fixture.refs.get(target.props.testID);
  const host = entry?.host;
  const event = nativeEvent("keydown", { target: host, currentTarget: host, ...fields });
  await deliverEditorEvent(target, "keyDown", event);
  if (bubble) {
    // The RN renderer invokes one handler. Deliver the same keyboard event to the surrounding
    // native hosts only while the actual component allows propagation.
    let handled = target;
    while (handled && typeof handled.props.onKeyDown !== "function") handled = handled.parent;
    for (let next = handled?.parent; next && !event.propagationStopped; next = next.parent) {
      if (typeof next.props.onKeyDown === "function") await fireEvent(next, "keyDown", event);
    }
  }
  await notifyFocus();
  return event;
}

export function comboboxNativeId(id) {
  const matches = screen.container.queryAll((node) => node.props.nativeID === id);
  expect(matches).toHaveLength(1);
  return matches[0];
}

export async function comboboxClear(target) {
  await focusComboboxHost(target);
  await setComboboxSelection(target, 0, target.props.value.length);
  await comboboxKeyboard("{Backspace}");
}

export async function comboboxPointer(target, name = "pointerMove", relatedTarget) {
  const host = fixture.refs.get(target.props.testID)?.host;
  if (!host) throw new Error("No registered Combobox host for the pointer target");
  const relatedHost = relatedTarget && fixture.refs.get(relatedTarget.props.testID)?.host;
  if (relatedTarget && !relatedHost)
    throw new Error("No registered Combobox related pointer target");
  const event = nativeEvent(name.toLowerCase(), {
    target: host,
    currentTarget: host,
    pointerType: "mouse",
    relatedTarget: relatedHost ?? null,
  });
  await fireEvent(target, name, event);
  await notifyFocus();
  return event.nativeEvent;
}

export async function comboboxPress(target) {
  const host = fixture.refs.get(target.props.testID)?.host;
  await fireEvent(target, "press", nativeEvent("press", { target: host, currentTarget: host }));
  await notifyFocus();
}

export async function comboboxPointerDown(target, pointerType) {
  const host = fixture.refs.get(target.props.testID)?.host;
  if (!host) throw new Error("No registered Combobox trigger for the pointer press");
  await fireEvent(
    target,
    "pointerDown",
    nativeEvent("pointerdown", { target: host, currentTarget: host, pointerType }),
  );
}

export async function comboboxMousePress(target, focus = false) {
  await comboboxPointerDown(target, "mouse");
  if (focus) await focusComboboxHost(target);
  await comboboxPress(target);
}

export function comboboxRawKeyDown(target, fields) {
  const host = fixture.refs.get(target.props.testID)?.host;
  if (!host || typeof target.props.onKeyDown !== "function") {
    throw new Error("No registered Combobox keyboard handler");
  }
  target.props.onKeyDown(nativeEvent("keydown", { target: host, currentTarget: host, ...fields }));
}

export function comboboxSelection(target) {
  const end = target.props.value?.length ?? 0;
  return fixture.selections.get(target.props.testID) ?? { start: end, end };
}

export async function setComboboxSelection(target, start, end) {
  const selection = { start, end };
  fixture.selections.set(target.props.testID, selection);
  await fireEvent(target, "selectionChange", nativeEvent("selectionChange", { selection }));
}

const modifierProps = { Alt: "altKey", Control: "ctrlKey", Meta: "metaKey", Shift: "shiftKey" };

export async function comboboxKeyboard(sequence, bubble = false) {
  const tokens = [...sequence.matchAll(/\{(\/)?(\w+)(>)?\}|\[(\w+)\]|([^{}[\]])/g)];
  if (tokens.map(([token]) => token).join("") !== sequence) {
    throw new Error(`Unsupported Combobox sequence ${sequence}`);
  }
  const modifiers = {};
  for (const [, released, name, held, code, text] of tokens) {
    if (released || held) {
      const modifier = modifierProps[name];
      if (!modifier) throw new Error(`Unsupported Combobox modifier ${name}`);
      modifiers[modifier] = !released;
      continue;
    }
    const key = name ?? (code === "Space" ? " " : code) ?? text;
    const target = targetForKeyboard();
    const event = await comboboxKeyDown(target, { key, ...modifiers }, bubble);
    if (target.type !== "TextInput" && fixture.focused?.id === target.props.testID && key === " ") {
      const host = fixture.focused.host;
      await fireEvent(
        target,
        "keyUp",
        nativeEvent("keyup", { key, target: host, currentTarget: host, ...modifiers }),
      );
      await notifyFocus();
    }
    if (
      target.type === "TextInput" &&
      target.props.editable !== false &&
      !event.defaultPrevented &&
      !Object.values(modifiers).some(Boolean) &&
      targetForKeyboard().props.testID === target.props.testID
    ) {
      const current = target.props.value ?? "";
      const { start, end } = comboboxSelection(target);
      // Simulate the editor's own selection and text notifications after an unhandled key.
      // Preventing the Base UI navigation handler leaves the native caret default intact.
      if (key === "ArrowLeft" || key === "ArrowRight") {
        const offset =
          key === "ArrowLeft"
            ? Math.max(0, start - (start === end ? 1 : 0))
            : Math.min(current.length, end + (start === end ? 1 : 0));
        await setComboboxSelection(target, offset, offset);
        continue;
      }
      if (event.baseUIHandlerPrevented || (key !== "Backspace" && key.length !== 1)) continue;
      const before = key === "Backspace" && start === end ? Math.max(0, start - 1) : start;
      const text = key === "Backspace" ? "" : key;
      const value = current.slice(0, before) + text + current.slice(end);
      if (value !== current) {
        await fireEvent(
          target,
          "change",
          nativeEvent("change", {
            text: value,
            eventCount: ++fixture.eventCount,
          }),
        );
        await setComboboxSelection(target, before + text.length, before + text.length);
      }
    }
  }
}
