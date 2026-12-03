import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, findNodeHandle } from "react-native";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  deliverAcceptedNativeFocus,
  flushOverlayCloseFocus,
  holdNativeHostAnimation,
  measureNestedFixtureAnchor,
  nativePointer,
  nativePublicHost,
} from "#overlay-fixture";

jest.mock("react-native", () => {
  const native = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  // The renderer's stock public instances lack Fabric tags. Keep the bridge lookup stable.
  const tags = new WeakMap<object, number>();
  let nextTag = 1;
  const name = "RnbaseHardwareKeyScope";
  const nativeProps = {
    menuTabAnchor: "Map",
    popoverTabBindings: "Array",
    retainedExitTabAnchor: "number",
  };
  return new Proxy(native, {
    get(target, key, receiver) {
      if (key === "Platform") return { ...native.Platform, OS: "android" };
      if (key === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (component: string) => component === name,
          getViewManagerConfig: (component: string) =>
            component === name ? { NativeProps: nativeProps } : null,
        };
      }
      if (key === "requireNativeComponent") {
        return (component: string) =>
          component === name
            ? function Scope(props: Record<string, unknown>) {
                return React.createElement(native.View, props);
              }
            : native.requireNativeComponent(component);
      }
      if (key === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          if (!tags.has(host)) tags.set(host, nextTag++);
          return tags.get(host);
        };
      }
      return Reflect.get(target, key, receiver);
    },
  });
});

const families = ["Menu", "Popover"] as const;
const hidden = { includeHiddenElements: true };
type Family = (typeof families)[number];

async function openPopup(family: Family, { retained = true, veto = false } = {}) {
  const onChange = jest.fn();
  const onComplete = jest.fn();
  const acceptedFocus = jest.fn();
  const content =
    family === "Menu" ? (
      <Menu.Root
        modal={false}
        onOpenChange={(open, details) => {
          if (!open && veto) details.cancel();
          onChange(open, details);
        }}
        onOpenChangeComplete={onComplete}
      >
        <Menu.Trigger testID="trigger">Toggle</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner testID="positioner">
            <Menu.Popup testID="popup">
              <Menu.Item testID="inside">Inside</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    ) : (
      <Popover.Root
        modal={false}
        onOpenChange={(open, details) => {
          if (!open && veto) details.cancel();
          onChange(open, details);
        }}
        onOpenChangeComplete={onComplete}
      >
        <Popover.Trigger testID="trigger">Toggle</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner testID="positioner">
            <Popover.Popup testID="popup">
              <Button testID="inside">Inside</Button>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    );
  await render(
    <PortalHost onFocusCapture={(event) => acceptedFocus(event.target)}>
      <Button testID="before">Before</Button>
      {content}
      <Button testID="after">After</Button>
      <Button testID="other">Other</Button>
    </PortalHost>,
  );
  const trigger = screen.getByTestId("trigger");
  measureNestedFixtureAnchor(trigger);
  const pointer = { pointerType: "mouse", pointerId: 2, button: 0 } as const;
  await nativePointer(trigger, "pointerDown", { ...pointer, buttons: 1 });
  await nativePointer(trigger, "pointerUp", { ...pointer, buttons: 0 });
  await userEvent.setup().press(trigger);
  await fireEvent.layout(screen.getByTestId("positioner"), { x: 0, y: 0, width: 160, height: 64 });
  const popup = screen.getByTestId("popup");
  const inside = screen.getByTestId("inside");
  expect(onChange).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "trigger-press" }));
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true));
  const animation = holdNativeHostAnimation();
  if (retained) animation.attach(nativePublicHost(popup));

  const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
  await deliverAcceptedNativeFocus(inside);
  const triggerHost = nativePublicHost(trigger);
  expect(findNodeHandle(triggerHost)).toEqual(expect.any(Number));
  const triggerFocus = jest.fn();
  Object.defineProperty(triggerHost, "focus", { value: triggerFocus, configurable: true });
  const keyScope = () => {
    for (let node = popup.parent; node; node = node.parent) {
      if (node.props.onHardwareKey) return node;
    }
    throw new Error("The popup is not inside a mounted hardware scope");
  };
  onChange.mockClear();
  onComplete.mockClear();

  return {
    animation,
    onChange,
    onComplete,
    popup,
    requests,
    triggerFocus,
    triggerHost,
    keyScope,
    expectAcceptedFocus(testID: string) {
      expect(acceptedFocus.mock.calls.at(-1)).toEqual([
        nativePublicHost(screen.getByTestId(testID, hidden)),
      ]);
    },
    async escape() {
      const event = { key: "Escape", focusedTag: findNodeHandle(nativePublicHost(inside)) };
      expect(event.focusedTag).toEqual(expect.any(Number));
      expect(keyScope()).toHaveProp("keyBindings", ["Escape"]);
      await fireEvent(keyScope(), "hardwareKey", { nativeEvent: event });
      expect(onChange.mock.calls).toEqual([
        [false, expect.objectContaining({ reason: "escape-key" })],
      ]);
    },
    async finish() {
      await animation.finish();
      await waitFor(() => expect(screen.queryByTestId("popup", hidden)).toBeNull());
      await flushOverlayCloseFocus();
      expect(onComplete.mock.calls).toEqual([[false]]);
    },
    expectNoReturn() {
      expect(triggerFocus).not.toHaveBeenCalled();
      expect(requests).not.toHaveBeenCalled();
    },
  };
}

describe("useTriggerFocusGuards", () => {
  describe.each(families)("%s", (family) => {
    it("moves focus after the trigger when tabbing forward from the popup during its exit animation", async () => {
      const fixture = await openPopup(family);
      await fixture.escape();
      expect(screen.getByTestId("popup", hidden)).toBe(fixture.popup);
      expect(fixture.popup).toHaveProp("data-ending-style", "");
      await waitFor(() => expect(fixture.animation.read).toHaveBeenCalled());
      fixture.expectNoReturn();
      fixture.expectAcceptedFocus("inside");
      expect(fixture.keyScope()).toHaveProp(
        "retainedExitTabAnchor",
        findNodeHandle(fixture.triggerHost),
      );

      // The Android JVM fixture supplies this native destination. Replay the focus event here.
      await deliverAcceptedNativeFocus(screen.getByTestId("after"));
      await fixture.finish();
      fixture.expectNoReturn();
      fixture.expectAcceptedFocus("after");
      expect(fixture.onChange).toHaveBeenCalledTimes(1);
    });
  });
});

describe.each(families)("%s retained Escape controls", (family) => {
  it("leaves a canceled Escape open and its normal keyboard binding armed", async () => {
    const fixture = await openPopup(family, { veto: true });
    await fixture.escape();
    expect(fixture.onChange.mock.lastCall?.[1].isCanceled).toBe(true);
    expect(screen.getByTestId("popup")).toBe(fixture.popup);
    expect(fixture.popup.props["data-ending-style"]).toBeUndefined();
    expect(fixture.keyScope().props.retainedExitTabAnchor).toBeUndefined();
    expect(fixture.keyScope()).toHaveProp("keyBindings", ["Escape"]);
    fixture.expectNoReturn();
  });

  it("still returns focus to the trigger after an immediate Escape close", async () => {
    const fixture = await openPopup(family, { retained: false });
    await fixture.escape();
    expect(screen.queryByTestId("popup", hidden)).toBeNull();
    expect(fixture.onComplete.mock.calls).toEqual([[false]]);
    await waitFor(() =>
      expect(fixture.requests).toHaveBeenCalledWith(fixture.triggerHost, "focus"),
    );
  });

  it("returns focus on exit completion when focus never left the popup", async () => {
    const fixture = await openPopup(family);
    await fixture.escape();
    fixture.expectNoReturn();
    await fixture.finish();
    expect(fixture.requests).toHaveBeenCalledWith(fixture.triggerHost, "focus");
  });

  it("preserves deliberate focus to an unrelated control through the held exit", async () => {
    const fixture = await openPopup(family);
    await fixture.escape();
    await deliverAcceptedNativeFocus(screen.getByTestId("other"));
    await fixture.finish();
    fixture.expectNoReturn();
    fixture.expectAcceptedFocus("other");
  });
});
