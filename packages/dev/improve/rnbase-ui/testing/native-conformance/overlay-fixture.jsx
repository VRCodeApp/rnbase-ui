import {
  act,
  fireEvent,
  isHiddenFromAccessibility,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { cloneElement, useState } from "react";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  AccessibilityInfo,
  AppState,
  BackHandler,
  Dimensions,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import TextInputState from "react-native/Libraries/Components/TextInput/TextInputState";
import { renderFixture } from "#fixture";

export { isHiddenFromAccessibility };

export function dialogBackdrop() {
  const backdrops = screen.container.queryAll(
    (node) =>
      node.props.role === "presentation" &&
      node.props.accessibilityElementsHidden === true &&
      node.props.pointerEvents !== "none",
    { includeHidden: true },
  );
  if (backdrops.length !== 1) throw new Error(`Found ${backdrops.length} native dialog backdrops`);
  return backdrops[0];
}

export function useRefWithInit(init) {
  const [ref] = useState(() => ({ current: init() }));
  return ref;
}

export function nativeFocusObserved(node) {
  const host = nativePublicHost(node);
  const sent = AccessibilityInfo.sendAccessibilityEvent.mock?.calls.at(-1);
  return (
    TextInput.State.currentlyFocusedInput() === host || (sent?.[0] === host && sent[1] === "focus")
  );
}

export async function focusFixtureInput(node) {
  const host = nativePublicHost(node);
  await act(() => TextInputState.focusInput(host));
  return () => act(() => TextInputState.blurInput(host));
}

export function nativePublicHost(node) {
  const host = node.unstable_fiber?.return?.stateNode;
  if (!host) throw new Error("Could not read the public native host");
  return host;
}

export function holdNativeHostAnimation() {
  let finish;
  const finished = new Promise((resolve) => {
    finish = resolve;
  });
  const read = jest.fn(() => [{ finished }]);
  return {
    attach(host) {
      if (host) {
        Object.assign(host, { getAnimations: read, getRootNode: () => host });
      }
    },
    read,
    finish: () =>
      act(async () => {
        finish();
        await finished;
      }),
  };
}

export function internalBackdropBeside(node) {
  const siblings = node.parent?.children ?? [];
  return (
    siblings
      .slice(0, siblings.indexOf(node))
      .find(
        (child) =>
          typeof child !== "string" &&
          child.props.role === "presentation" &&
          child.props.accessibilityElementsHidden === true,
      ) ?? null
  );
}

export function internalBackdropPressTarget(node) {
  const backdrop = internalBackdropBeside(node);
  if (!backdrop) throw new Error("Could not find the native internal backdrop");
  if (backdrop.props.pointerEvents !== "box-none") return backdrop;
  // A measured trigger cutout leaves the backdrop's active regions as separate pressable views.
  const region = backdrop.children.find(
    (child) =>
      typeof child !== "string" &&
      typeof child.props.onStartShouldSetResponder === "function" &&
      StyleSheet.flatten(child.props.style)?.height > 0,
  );
  if (!region) throw new Error("Could not find an active native backdrop region");
  return region;
}

export async function nativeEscape(target, stopPropagation = () => {}) {
  await fireEvent(target, "keyDown", {
    key: "Escape",
    nativeEvent: { key: "Escape" },
    preventDefault() {},
    stopPropagation,
  });
}

export async function flushOverlayCloseFocus() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

export function observeNativeBack() {
  const addListener = jest.spyOn(BackHandler, "addEventListener");
  return {
    registeredRequest() {
      const [name, listener] = addListener.mock.calls.at(-1) ?? [];
      expect(name).toBe("hardwareBackPress");
      expect(typeof listener).toBe("function");
      return listener;
    },
    observeRemoval() {
      return jest.spyOn(addListener.mock.results.at(-1).value, "remove");
    },
    modalRequest() {
      const modals = screen.container.queryAll((node) => node.type === "Modal");
      expect(modals).toHaveLength(1);
      const [modal] = modals;
      expect(typeof modal.props.onRequestClose).toBe("function");
      const requestClose = modal.props.onRequestClose;
      return () => requestClose({ nativeEvent: {} });
    },
    async request(listener) {
      let handled;
      await act(() => {
        handled = listener();
      });
      return handled;
    },
  };
}

export async function nativeLayout(target, width, height) {
  await fireEvent.layout(target, { x: 0, y: 0, width, height });
}

const drawerGestureOrigins = new WeakMap();
const drawerGestures = new WeakMap();

export async function layoutDrawer(popup, viewport = screen.getByTestId("viewport")) {
  drawerGestureOrigins.set(viewport, popup);
  const viewportStyle = StyleSheet.flatten(viewport.props.style);
  const popupStyle = StyleSheet.flatten(popup.props.style);
  const width = viewportStyle?.width ?? 320;
  const height = viewportStyle?.height ?? 400;
  await nativeLayout(viewport, width, height);
  if (typeof popupStyle?.height === "number") {
    await nativeLayout(popup, popupStyle.width ?? width, popupStyle.height);
  }
}

export async function renderDrawerSnapPoints(element) {
  const result = await renderFixture(element);
  const { popupHeight = 300, viewportHeight = 400 } = element.props;
  await nativeLayout(screen.getByTestId("viewport"), 320, viewportHeight);
  await nativeLayout(screen.getByTestId("popup"), 320, popupHeight);
  return result;
}

export function setDrawerFontSize(size) {
  const original = Dimensions.get("window");
  const spy = jest.spyOn(Dimensions, "get");
  const getDimensions = spy.getMockImplementation();
  spy.mockImplementation((name) =>
    name === "window" ? { ...original, fontScale: size / 16 } : getDimensions(name),
  );
  return () => spy.mockRestore();
}

export function measureNativeFixture(node, readRect) {
  const host = nativePublicHost(node);
  return jest.spyOn(host, "measureInWindow").mockImplementation((callback) => {
    const { x, y, width, height } = readRect();
    callback(x, y, width, height);
  });
}

export function nativePositionerRect(node) {
  const style = StyleSheet.flatten(node.props.style);
  return { x: style.left, y: style.top };
}

export async function placeFixturePopup(trigger, positioner, popup) {
  measureNativeFixture(trigger, () => ({ x: 50, y: 70, width: 80, height: 32 }));
  await nativeLayout(positioner, 160, 64);
  await waitFor(() => expect(popup).toBeVisible());
}

export function measureNestedFixtureAnchor(trigger) {
  const host = nativePublicHost(trigger);
  // The RN renderer puts its measurement mock on a shared prototype.
  Object.defineProperty(host, "measureInWindow", {
    configurable: true,
    value: (receive) => receive(50, 70, 80, 32),
  });
}

export async function placeNestedFixturePopover(label, popupId, queries = screen) {
  measureNestedFixtureAnchor(queries.getByRole("button", { name: label }));
  await nativeLayout(queries.getByTestId(`${popupId}-positioner`), 160, 64);
  await waitFor(() => expect(queries.getByTestId(popupId)).toBeVisible());
}

export async function measureFixturePlacement(trigger, positioner, popup) {
  const anchorStyle = StyleSheet.flatten(trigger.props.style);
  const popupStyle = StyleSheet.flatten(popup.props.style);
  const viewport = Dimensions.get("window");
  const { width, height } = anchorStyle;
  const rightOffset = /calc\(100vw - (\d+)px\)/.exec(anchorStyle.left);
  const x = rightOffset
    ? viewport.width - Number(rightOffset[1])
    : (anchorStyle.left ??
      (anchorStyle.right === undefined
        ? (anchorStyle.margin ?? 0)
        : viewport.width - anchorStyle.right - width));
  const y =
    anchorStyle.top ??
    (anchorStyle.bottom === undefined
      ? (anchorStyle.margin ?? 0)
      : viewport.height - anchorStyle.bottom - height);
  const anchor = { x, y, width, height };
  measureNativeFixture(trigger, () => anchor);
  await nativeLayout(positioner, popupStyle.width, popupStyle.height);
  await waitFor(() => expect(popup).toBeVisible());
  const placed = nativePositionerRect(positioner);
  function edges(rect, width, height) {
    return { ...rect, left: rect.x, right: rect.x + width, top: rect.y, bottom: rect.y + height };
  }
  return {
    anchor: edges(anchor, width, height),
    positioner: edges(placed, popupStyle.width, popupStyle.height),
  };
}

export function nativeDrawerTranslation(node, axis = "translateY") {
  const transforms = StyleSheet.flatten(node.props.style)?.transform;
  const offset = transforms?.find((transform) => axis in transform)?.[axis];
  if (typeof offset !== "number") throw new Error(`Missing drawer ${axis}`);
  return offset;
}

function validatePointerTimestamp(timeStamp) {
  if (timeStamp !== undefined && !(timeStamp > 0)) {
    throw new Error(
      `Native pointer fixture: timeStamp must be greater than 0, received ${timeStamp}.`,
    );
  }
}

export async function nativeDrawerPointer(target, type, fields) {
  validatePointerTimestamp(fields.timeStamp);
  if (type === "down") {
    const origin = drawerGestureOrigins.get(target) ?? target;
    drawerGestures.set(target, {
      origin,
      host: nativePublicHost(origin),
      claimed: false,
      time: 1,
    });
  }
  const gesture = drawerGestures.get(target);
  if (!gesture) return;
  const { host, origin } = gesture;
  const ending = type === "up" || type === "cancel";
  const touch = {
    identifier: fields.pointerId ?? 0,
    pageX: fields.clientX ?? 0,
    pageY: fields.clientY ?? 0,
    locationX: fields.locationX ?? fields.clientX ?? 0,
    locationY: fields.locationY ?? fields.clientY ?? 0,
    timestamp: fields.timeStamp ?? gesture.time,
  };
  gesture.time += 16;
  const sample = {
    target: host,
    nativeEvent: { ...touch, target: host._nativeTag, touches: ending ? [] : [touch] },
  };
  if (type === "down") {
    await nativeBubble(origin, "onTouchStart", sample);
  } else if (type === "move") {
    if (fields.bubbleTouches) await nativeBubble(origin, "onTouchMove", sample);
    if (gesture.claimed) {
      await fireEvent(target, "responderMove", sample);
    } else if (await fireEvent(target, "moveShouldSetResponder", sample)) {
      gesture.claimed = true;
      await fireEvent(target, "responderGrant", sample);
    }
    if (fields.buttons === 0) await nativeDrawerPointer(target, "up", fields);
  } else {
    if (fields.bubbleTouches) {
      await nativeBubble(origin, type === "cancel" ? "onTouchCancel" : "onTouchEnd", sample);
    }
    if (gesture.claimed) {
      await fireEvent(
        target,
        type === "cancel" ? "responderTerminate" : "responderRelease",
        sample,
      );
    }
  }
}

export async function nativeDrawerSteps(target, steps) {
  for (const { type, x, y, time } of steps) {
    await nativeDrawerPointer(target, type, { clientX: x, clientY: y, timeStamp: time });
  }
}

// React Native capture and bubble listeners share the same public synthetic event.
export async function deliverPressEvent(target, phase, nativeEvent) {
  const chain = [];
  for (let node = target; node; node = node.parent) chain.push(node);

  let stopped = false;
  const event = {
    nativeEvent,
    type: phase.toLowerCase(),
    target: nativePublicHost(target),
    currentTarget: nativePublicHost(target),
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      stopped = true;
    },
  };
  function deliver(nodes, handler) {
    for (const node of nodes) {
      if (stopped) break;
      if (node.props[handler]) {
        event.currentTarget = nativePublicHost(node);
        node.props[handler](event);
      }
    }
  }
  await act(() => {
    deliver(chain.slice().reverse(), `on${phase}Capture`);
    deliver(chain, `on${phase}`);
  });
  return event;
}

export async function nativeBubble(target, handler, event) {
  let stopped = false;
  const dispatched = {
    ...event,
    target: event.target ?? nativePublicHost(target),
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      stopped = true;
    },
  };
  await act(() => {
    for (let node = target; node && !stopped; node = node.parent) {
      if (!node.props[handler]) continue;
      dispatched.currentTarget = nativePublicHost(node);
      node.props[handler](dispatched);
    }
  });
  return dispatched;
}

// Capture runs from the common host to the portal entry before bubbling.
export async function deliverAcceptedNativeFocus(node) {
  const target = nativePublicHost(node);
  const path = [];
  for (let ancestor = node; ancestor; ancestor = ancestor.parent) path.unshift(ancestor);
  const nativeEvent = { type: "focus", target: target._nativeTag };
  await withNativeHostAncestors(node, async () => {
    await act(() => {
      for (const ancestor of path) {
        if (typeof ancestor.props.onFocusCapture === "function") {
          ancestor.props.onFocusCapture({
            target,
            currentTarget: nativePublicHost(ancestor),
            nativeEvent,
          });
        }
      }
    });
    await nativeBubble(node, "onFocus", { nativeEvent });
  });
  return nativeEvent;
}

export async function renderUnderPortalHost(element) {
  const result = await renderFixture(<PortalHost>{element}</PortalHost>);
  return {
    ...result,
    async setProps(props) {
      await result.rerender(<PortalHost>{cloneElement(element, props)}</PortalHost>);
    },
  };
}

export async function nativeOutsidePress(target) {
  const touch = {
    pageX: 20,
    pageY: 20,
    identifier: 0,
    target: nativePublicHost(target)._nativeTag,
  };
  await nativeBubble(target, "onTouchStart", {
    nativeEvent: { ...touch, timestamp: 1, touches: [touch] },
  });
  await fireEvent.press(target, { nativeEvent: { ...touch, timestamp: 130 } });
  await nativeBubble(target, "onTouchEnd", {
    nativeEvent: { ...touch, timestamp: 130, changedTouches: [touch], touches: [] },
  });
}

export async function pointerHover(target, entering) {
  const event = entering ? "pointerEnter" : "pointerLeave";
  await fireEvent(target, event, {
    nativeEvent: { type: event.toLowerCase(), pointerType: "mouse" },
  });
}

export async function nativeTouchPress(target) {
  await fireEvent.press(target, {
    nativeEvent: { type: "press", pointerType: "touch", pageX: 0, pageY: 0 },
  });
}

const hoverPointers = new WeakMap();
const hoveredByUser = new WeakMap();

export async function moveOverlayMouse(user, target) {
  const previous = hoveredByUser.get(user);
  if (previous === target) return;
  if (previous) {
    await nativePointer(previous, "pointerLeave", { pointerType: "mouse", relatedTarget: target });
  }
  if (target) {
    await nativePointer(target, "pointerEnter", { pointerType: "mouse", relatedTarget: previous });
    hoveredByUser.set(user, target);
  } else {
    hoveredByUser.delete(user);
  }
}

export async function pressWithOverlayMouse(user, target) {
  await moveOverlayMouse(user, target);
  await user.press(target);
}

export async function nativePointer(target, type, fields = {}) {
  validatePointerTimestamp(fields.timeStamp);
  const previous = hoverPointers.get(target);
  const pointerType = fields.pointerType ?? previous?.pointerType ?? "mouse";
  let event = type;
  hoverPointers.set(target, { pointerType, type });
  if (type === "pointerEnter" || type === "mouseEnter") {
    if (type === "mouseEnter" && previous?.type === "pointerEnter") return;
    event = "pointerEnter";
  } else if (type === "pointerLeave" || type === "mouseLeave" || type === "mouseOut") {
    if (type === "mouseLeave" && ["pointerLeave", "mouseOut"].includes(previous?.type)) return;
    event = "pointerLeave";
  } else if (type === "mouseMove") {
    event = "pointerMove";
  }
  const relatedTarget = fields.relatedTarget ? nativePublicHost(fields.relatedTarget) : null;
  const payload = {
    relatedTarget,
    ...(fields.timeStamp === undefined ? {} : { timeStamp: fields.timeStamp }),
    nativeEvent: {
      type: event.toLowerCase(),
      pointerType,
      relatedTarget,
      pageX: fields.clientX,
      pageY: fields.clientY,
      button: fields.button ?? 0,
      buttons: fields.buttons ?? 0,
      ...(fields.pointerId === undefined ? {} : { pointerId: fields.pointerId }),
      ...(fields.timeStamp === undefined ? {} : { timestamp: fields.timeStamp }),
    },
  };
  if (fields.direct) {
    const handler = target.props[`on${event[0].toUpperCase()}${event.slice(1)}`];
    if (typeof handler !== "function") throw new Error(`No native ${event} handler`);
    await act(() => handler(payload));
  } else {
    await fireEvent(target, event, payload);
  }
}

// The test renderer does not expose Fabric's host ancestry. Supply the real
// rendered parent chain for the duration of a bubbling focus or pointer event.
export async function withNativeHostAncestors(target, dispatch) {
  const patched = [];
  for (let node = target; node?.parent; node = node.parent) {
    const parent = node.parent.unstable_fiber?.return?.stateNode;
    if (!parent) break;
    const host = nativePublicHost(node);
    if (!("parentElement" in host)) {
      Object.defineProperty(host, "parentElement", {
        configurable: true,
        value: parent,
      });
      patched.push(host);
    }
  }
  try {
    return await dispatch();
  } finally {
    for (const host of patched) delete host.parentElement;
  }
}

export async function nativeTooltipPointer(target, type, fields = {}) {
  if (type === "mouseOver") {
    const host = nativePublicHost(target);
    const pointerType = fields.pointerType ?? hoverPointers.get(target)?.pointerType ?? "mouse";
    return withNativeHostAncestors(target, () =>
      nativeBubble(target, "onPointerOver", {
        target: host,
        nativeEvent: { type: "pointerover", pointerType, target: host._nativeTag },
      }),
    );
  }
  if (["mouseOut", "mouseLeave", "pointerLeave"].includes(type) && !target.props.onPointerLeave) {
    return;
  }
  return nativePointer(target, type, fields);
}

export async function nativeTooltipFocus(target, previous) {
  if (previous) {
    await withNativeHostAncestors(previous, () =>
      nativeBubble(previous, "onBlur", {
        relatedTarget: nativePublicHost(target),
        nativeEvent: {},
      }),
    );
  }
  return withNativeHostAncestors(target, () =>
    nativeBubble(target, "onFocus", { nativeEvent: {} }),
  );
}

export const nativeClock = {
  withFakeTimers(options) {
    beforeEach(() => jest.useFakeTimers(options));
    afterEach(() => jest.useRealTimers());
  },
  async tickAsync(ms) {
    await act(() => {
      jest.advanceTimersByTime(ms);
    });
  },
};

export const toastClock = {
  ...nativeClock,
  withFakeTimers() {
    nativeClock.withFakeTimers();
    let originalState;
    beforeEach(() => {
      originalState = AppState.currentState;
      AppState.currentState = "active";
    });
    afterEach(() => {
      AppState.currentState = originalState;
    });
  },
};

export function observeToastAppState() {
  const addEventListener = jest.spyOn(AppState, "addEventListener");
  return async (state) => {
    const [, listener] = addEventListener.mock.calls.findLast(([type]) => type === "change") ?? [];
    expect(typeof listener).toBe("function");
    await act(() => listener(state));
  };
}

export async function drawerSwipe(
  target,
  start,
  end,
  { beforeRelease, timeStepMs = 16, startTimeMs = 1 } = {},
) {
  let timestamp = startTimeMs;
  const nextTimeStamp = () => (timestamp += timeStepMs);
  function sample(point, time) {
    return { nativeEvent: { pageX: point.x, pageY: point.y, timestamp: time } };
  }
  await fireEvent(target, "touchStart", sample(start, timestamp));
  const move = sample(end, nextTimeStamp());
  if (!(await fireEvent(target, "moveShouldSetResponder", move))) return;
  await fireEvent(target, "responderGrant", move);
  await fireEvent(target, "responderMove", sample(end, nextTimeStamp()));
  await beforeRelease?.({ nextTimeStamp });
  await fireEvent(target, "responderRelease", sample(end, nextTimeStamp()));
  // Let the entering transition and native focus settle before the fixture can unmount.
  await act(async () => {
    await new Promise(requestAnimationFrame);
  });
}

const toastContacts = new WeakMap();

export async function toastPointer(target, phase, point, origin = target) {
  const host = nativePublicHost(target);
  if (phase === "start") {
    const { clientX: x, clientY: y } = point;
    toastContacts.set(host, { startX: x, startY: y, previousX: x, previousY: y, time: 1 });
  }
  const contact = toastContacts.get(host);
  if (!contact) throw new Error("Toast touch must have a starting sample");
  const { startX, startY, previousX, previousY, time } = contact;
  const { clientX: x = previousX, clientY: y = previousY } = point;
  const active = phase === "start" || phase === "move";
  function sample() {
    return {
      nativeEvent: {
        pageX: x,
        pageY: y,
        timestamp: time,
        touches: active ? [{ pageX: x, pageY: y, identifier: 0 }] : [],
      },
      touchHistory: {
        numberActiveTouches: active ? 1 : 0,
        indexOfSingleActiveTouch: active ? 0 : -1,
        mostRecentTimeStamp: time,
        touchBank: [
          {
            touchActive: active,
            startPageX: startX,
            startPageY: startY,
            startTimeStamp: 1,
            previousPageX: previousX,
            previousPageY: previousY,
            previousTimeStamp: time - 16,
            currentPageX: x,
            currentPageY: y,
            currentTimeStamp: time,
          },
        ],
      },
    };
  }
  const event = sample();
  if (phase === "start") await nativeBubble(origin, "onTouchStart", event);
  if (phase === "end" || phase === "cancel") {
    await nativeBubble(origin, phase === "end" ? "onTouchEnd" : "onTouchCancel", event);
  }
  await act(() => {
    const responder = target.props;
    if (phase === "start") {
      // React Native's responder plugin calls capture before deciding who owns the touch.
      responder.onStartShouldSetResponderCapture(event);
    } else if (phase === "move") {
      if (contact.granted) {
        responder.onResponderMove(event);
      } else {
        responder.onMoveShouldSetResponderCapture(event);
        if (responder.onMoveShouldSetResponder(event)) {
          responder.onResponderGrant(event);
          contact.granted = true;
        }
      }
    } else if (contact.granted) {
      responder.onResponderEnd(event);
      if (phase === "cancel") responder.onResponderTerminate(event);
      else responder.onResponderRelease(event);
    }
  });
  Object.assign(contact, { previousX: x, previousY: y, time: time + 16 });
  if (!active) toastContacts.delete(host);
}

export async function toastSwipe(target, startX, startY, endX, endY) {
  await toastPointer(target, "start", { clientX: startX, clientY: startY });
  await toastPointer(target, "move", {
    clientX: startX + Math.sign(endX - startX),
    clientY: startY + Math.sign(endY - startY),
  });
  await toastPointer(target, "move", { clientX: endX, clientY: endY });
  await toastPointer(target, "end", { clientX: endX, clientY: endY });
}

export async function toastTouchSequence(sequence) {
  let target;
  for (const { target: nextTarget, coords = {}, keys } of sequence) {
    target = nextTarget ?? target;
    await toastPointer(
      target,
      keys === "[TouchA>]" ? "start" : keys === "[/TouchA]" ? "end" : "move",
      coords,
    );
  }
}

export function toastNativeTranslation(target, axis) {
  const transform = StyleSheet.flatten(target.props.style)?.transform ?? [];
  return transform.find((value) => axis in value)?.[axis] ?? 0;
}

export function toastNativeTransform(target) {
  return StyleSheet.flatten(target.props.style)?.transform;
}

export function renderToastProbe(props, state) {
  return (
    <View
      {...props}
      data-toast-fixture-index={state.index}
      data-toast-fixture-height={state.height}
    />
  );
}

export function toastFixtureValue(target, key) {
  const value = target.props[`data-toast-fixture-${key}`];
  return value === undefined ? "" : String(value);
}

export function toastNativeContactCenter(target) {
  const { width = 100, height = 50 } = StyleSheet.flatten(target.props.style) ?? {};
  return { left: 0, top: 0, width: Number(width), height: Number(height) };
}
