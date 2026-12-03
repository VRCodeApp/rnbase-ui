import * as React from "react";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, findNodeHandle } from "react-native";
import {
  deliverAcceptedNativeFocus,
  flushOverlayCloseFocus,
  holdNativeHostAnimation,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

jest.mock("react-native", () => {
  const native = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  const tags = new WeakMap<object, number>();
  const hosts = new Map<number, { focus: () => void }>();
  const name = "RnbaseHardwareKeyScope";
  function Scope(props: Record<string, unknown>) {
    return React.createElement(native.View, { ...props, testID: "native-keyboard-scope" });
  }
  return new Proxy(native, {
    get(target, key, receiver) {
      if (key === "Platform") return { ...native.Platform, OS: "android" };
      if (key === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (component: string) => component === name,
          getViewManagerConfig: (component: string) =>
            component === name
              ? { NativeProps: { popoverTabBindings: "Array", menuTabAnchor: "Map" } }
              : null,
        };
      }
      if (key === "requireNativeComponent") {
        return (component: string) =>
          component === name ? Scope : native.requireNativeComponent(component);
      }
      if (key === "findNodeHandle") {
        return (host: { focus: () => void } | null) => {
          if (!host) return null;
          if (!tags.has(host)) {
            tags.set(host, hosts.size + 1);
            hosts.set(hosts.size + 1, host);
          }
          return tags.get(host);
        };
      }
      if (key === "codegenNativeCommands") {
        return (options: { supportedCommands: string[] }) =>
          options.supportedCommands.includes("focusMenuTabTarget")
            ? {
                focusMenuTabTarget(_scope: unknown, _source: number, destination: number) {
                  hosts.get(destination)!.focus();
                },
              }
            : native.codegenNativeCommands(options);
      }
      return Reflect.get(target, key, receiver);
    },
  });
});

const arrangements = [
  { name: "contained triggers", detached: false },
  { name: "detached triggers", detached: true },
] as const;

type Origin = "popup" | "trigger";
type Host = React.ComponentRef<typeof Popover.Trigger>;
type Change = Popover.Root.ChangeEventDetails;
const hidden = { includeHiddenElements: true };

async function setup(detached: boolean, veto = false, controlled = false) {
  const changes = jest.fn<void, [boolean, Change]>((open, details) => {
    if (!open && veto) details.cancel();
  });
  const triggerRef = React.createRef<Host>();
  const popupRef = React.createRef<React.ComponentRef<typeof Popover.Popup>>();
  const animation = holdNativeHostAnimation();
  const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
  function Fixture({ open }: { open?: boolean }) {
    const [handle] = React.useState(() => Popover.createHandle());
    const trigger = (
      <Popover.Trigger handle={detached ? handle : undefined} ref={triggerRef} testID="trigger">
        Toggle
      </Popover.Trigger>
    );
    return (
      <>
        {detached && trigger}
        <Popover.Root handle={detached ? handle : undefined} open={open} onOpenChange={changes}>
          {!detached && trigger}
          <Popover.Portal>
            <Popover.Positioner testID="popup-positioner">
              <Popover.Popup testID="popup" ref={popupRef}>
                Content
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </>
    );
  }
  const fixture = await renderUnderPortalHost(<Fixture {...(controlled && { open: false })} />);
  const trigger = screen.getByTestId("trigger");
  await userEvent.setup().press(trigger);
  expect(changes.mock.calls[0]?.[0]).toBe(true);
  if (controlled) await fixture.setProps({ open: true });
  await placeNestedFixturePopover("Toggle", "popup");
  const popup = screen.getByTestId("popup");
  await waitFor(() => expect(requests).toHaveBeenCalledWith(popupRef.current, "focus"));
  animation.attach(popupRef.current);

  // The RN test preset shares its prototype focus mock across all hosts.
  let focused: Origin | undefined;
  const focusTrigger = jest.fn(() => {
    focused = "trigger";
  });
  Object.defineProperty(triggerRef.current!, "focus", { value: focusTrigger, configurable: true });
  const scope = screen.getAllByTestId("native-keyboard-scope", hidden)[0]!;
  const binding = scope.props.popoverTabBindings?.[0] as
    | { id: number; triggerTag: number; popupTag: number }
    | undefined;
  expect(binding).toEqual({
    id: expect.any(Number),
    popupTag: findNodeHandle(popupRef.current),
    triggerTag: findNodeHandle(triggerRef.current),
  });
  changes.mockClear();
  requests.mockClear();

  async function acceptFocus(origin: Origin) {
    await deliverAcceptedNativeFocus(origin === "popup" ? popup : trigger);
    focused = origin;
  }

  async function tab(origin: Origin) {
    expect(focused).toBe(origin);
    const nativeEvent = {
      key: "Tab",
      shiftKey: origin === "trigger",
      focusedTag: origin === "trigger" ? binding!.triggerTag : binding!.popupTag,
      popoverTabBinding: binding!.id,
    };
    await fireEvent(scope, "hardwareKey", { nativeEvent });
    return nativeEvent;
  }
  return {
    changes,
    requests,
    focusTrigger,
    animation,
    fixture,
    popup,
    tab,
    acceptFocus,
    focused: () => focused,
  };
}

describe("<Popover.Root />", () => {
  describe.each(arrangements)("when using $name", ({ detached }) => {
    describe("non-modal focus transitions", () => {
      describe("with no other tabbable element on the page", () => {
        async function verifyExit(origin: Origin) {
          const fixture = await setup(detached);
          await fixture.acceptFocus("popup");
          if (origin === "trigger") await fixture.acceptFocus("trigger");
          const event = await fixture.tab(origin);
          expect(fixture.changes).toHaveBeenCalledTimes(1);
          expect(fixture.changes).toHaveBeenCalledWith(
            false,
            expect.objectContaining({ reason: "focus-out", event }),
          );
          expect(screen.getByTestId("popup", hidden)).toBe(fixture.popup);
          expect(fixture.popup).toHaveProp("data-ending-style", "");
          // Another key in the closed session cannot start a new close or return.
          expect(fixture.focused()).toBe("trigger");
          await fixture.tab("trigger");
          await fixture.animation.finish();
          await waitFor(() => expect(screen.queryByTestId("popup", hidden)).toBeNull());
          await flushOverlayCloseFocus();
          expect(fixture.changes).toHaveBeenCalledTimes(1);
          expect(fixture.focusTrigger).toHaveBeenCalledTimes(origin === "popup" ? 1 : 0);
          expect(fixture.requests).not.toHaveBeenCalled();
        }

        it("does not loop focus between guards when tabbing out of the popup", () =>
          verifyExit("popup"));

        it("does not loop focus between guards when shift-tabbing out of the trigger", () =>
          verifyExit("trigger"));
      });
    });
  });
});

describe("native Popover empty keyboard boundary", () => {
  it.each(["popup", "trigger"] as const)("honors a veto for Tab from the %s", async (origin) => {
    const fixture = await setup(false, true);
    await fixture.acceptFocus("popup");
    if (origin === "trigger") await fixture.acceptFocus("trigger");
    await fixture.tab(origin);
    await flushOverlayCloseFocus();
    expect(fixture.changes).toHaveBeenCalledTimes(1);
    expect(fixture.changes.mock.calls[0]?.[1].isCanceled).toBe(true);
    expect(screen.getByTestId("popup")).toBe(fixture.popup);
    expect(fixture.focused()).toBe(origin);
    expect(fixture.focusTrigger).not.toHaveBeenCalled();
    expect(fixture.requests).not.toHaveBeenCalled();
  });

  it("waits for a controlled close before returning focus", async () => {
    const fixture = await setup(false, false, true);
    await fixture.acceptFocus("popup");
    await fixture.tab("popup");
    await fixture.tab("popup");
    expect(fixture.changes).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("popup")).toBe(fixture.popup);
    expect(fixture.focusTrigger).not.toHaveBeenCalled();
    await fixture.fixture.setProps({ open: false });
    await fixture.animation.finish();
    await flushOverlayCloseFocus();
    expect(screen.queryByTestId("popup", hidden)).toBeNull();
    expect(fixture.focusTrigger).toHaveBeenCalledTimes(1);
    expect(fixture.focused()).toBe("trigger");
  });
});
