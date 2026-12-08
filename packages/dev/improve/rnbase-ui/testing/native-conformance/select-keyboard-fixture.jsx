import { act, fireEvent, screen, userEvent } from "@testing-library/react-native";
import { collectionKeyEvent, waitForNativeTimer } from "#collection-fixture";

let fixture;

afterEach(() => {
  fixture = undefined;
});

function hostNode(entry) {
  return entry && screen.queryByTestId(entry.id, { includeHiddenElements: true });
}

export async function renderSelectKeyboardFixture(render, element) {
  fixture = { refs: new Map(), wrapped: new WeakSet(), requested: null, focused: null };
  const result = await render(element);
  await deliverFocus();
  return {
    ...result,
    user: {
      ...result.user,
      async press(target, ...args) {
        await result.user.press(target, ...args);
        await deliverFocus();
      },
    },
  };
}

export function selectKeyboardRef(id) {
  let owner;
  return (host) => {
    owner ??= fixture;
    const previous = owner.refs.get(id);
    if (!host) {
      owner.refs.delete(id);
      return;
    }
    if (previous?.host === host) return;
    const entry = { id, host };
    owner.refs.set(id, entry);
    if (owner.wrapped.has(host)) return;
    owner.wrapped.add(host);
    const focus = host.focus.bind(host);
    Object.defineProperty(host, "focus", {
      configurable: true,
      value() {
        focus();
        owner.requested = owner.refs.get(id) ?? null;
      },
    });
  };
}

async function deliverFocus() {
  const state = fixture;
  const next = state.refs.get(state.requested?.id) ?? null;
  const previous = state.focused;
  if (next?.host === previous?.host) {
    state.focused = next;
    return;
  }
  state.focused = next;
  for (const [entry, type, other] of [
    [previous, "blur", next],
    [next, "focus", previous],
  ]) {
    const node = hostNode(entry);
    if (!node) continue;
    const event = collectionKeyEvent({
      target: entry.host,
      currentTarget: entry.host,
      relatedTarget: other?.host ?? null,
    });
    event.type = type;
    event.nativeEvent.type = type;
    await fireEvent(node, type, event);
  }
}

/** The host instance registered for a test ID, as TextInput.State would report it. */
export function selectKeyboardInstance(id) {
  return fixture.refs.get(id)?.host ?? null;
}

/** Runs queued focus work, then delivers the blur and focus events it asked for. */
export async function settleSelectKeyboardFocus() {
  await waitForNativeTimer(0);
  await deliverFocus();
}

export async function focusSelectKeyboardHost(node) {
  const entry = fixture.refs.get(node.props.testID);
  if (!entry) throw new Error("Select fixture could not find the requested native focus host");
  entry.host.focus();
  await deliverFocus();
}

export function expectSelectKeyboardFocus(node, focused = true) {
  let entry;
  for (let current = node; current && !entry; current = current.parent) {
    entry = fixture.refs.get(current.props.testID);
  }
  if (!entry) throw new Error("Select fixture could not find the native focus assertion host");
  expect(fixture.focused?.host === entry.host).toBe(focused);
}

export async function activateSelectKeyboardHost(node) {
  await fireEvent(node, "accessibilityAction", { nativeEvent: { actionName: "activate" } });
  await waitForNativeTimer(0);
  await deliverFocus();
}

export async function pressSelectKeyboardHost(node) {
  await userEvent.setup().press(node);
  await deliverFocus();
}

export async function selectKeyboardPointer(node, type, fields) {
  const { host } = fixture.refs.get(node.props.testID);
  const event = collectionKeyEvent({
    pointerType: "mouse",
    target: host,
    currentTarget: host,
    ...fields,
  });
  event.type = type.toLowerCase();
  event.nativeEvent.type = event.type;
  await fireEvent(node, type, event);
  await deliverFocus();
}

async function dispatchKey(node, target, key, type) {
  const event = collectionKeyEvent({ key, target });
  event.type = type.toLowerCase();
  event.nativeEvent.type = event.type;
  // A hardware key bubbles from the focused item to the popup's list navigation handler.
  for (let current = node; current && !event.propagationStopped; current = current.parent) {
    const handler = current.props[`on${type}`];
    if (typeof handler !== "function") continue;
    event.currentTarget = fixture.refs.get(current.props.testID)?.host ?? current;
    await act(() => handler(event));
  }
}

export async function selectKeyboard(sequence, initialTarget) {
  const tokens = [...sequence.matchAll(/\{(\w+)\}|\[(\w+)\]|([^{}[\]])/g)];
  if (!tokens.length || tokens.map(([token]) => token).join("") !== sequence) {
    throw new Error(`Unsupported Select key sequence ${sequence}`);
  }
  for (const [, keyName, keyCode, text] of tokens) {
    await deliverFocus();
    const entry = fixture.focused;
    const node = hostNode(entry) ?? initialTarget?.();
    if (!node) throw new Error(`No Select keyboard target for ${sequence}`);
    const target = entry?.host ?? fixture.refs.get(node.props.testID)?.host ?? node;
    const key = keyName ?? (keyCode === "Space" ? " " : keyCode) ?? text;
    await dispatchKey(node, target, key, "KeyDown");
    const stillMounted =
      node.props.testID && screen.queryByTestId(node.props.testID, { includeHiddenElements: true });
    if (stillMounted) await dispatchKey(stillMounted, target, key, "KeyUp");
    await waitForNativeTimer(0);
    await deliverFocus();
  }
}
