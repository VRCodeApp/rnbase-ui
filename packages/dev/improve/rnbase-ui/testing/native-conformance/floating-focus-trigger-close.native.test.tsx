import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Platform, Pressable, View } from "react-native";
import type { GestureResponderEvent, ViewProps } from "react-native";
import { nativeBubble, nativePointer, nativePublicHost } from "#overlay-fixture";
import type { FocusOption, Host, Interaction, OnChange } from "#popup-focus-dismiss-fixture";
import {
  FloatingFocusManager,
  expectRequests,
  observeFocusRequests,
  privateNative,
  useFloatingRootStore,
  useNativeOverlayFocusOwner,
} from "#floating-focus-replay-fixture";

const { useClick } = privateNative<{
  useClick: (
    store: ReturnType<typeof useFloatingRootStore>,
    options: { triggerElementRef: React.RefObject<Host | null> },
  ) => {
    reference?: Pick<Button.Props, "onClick" | "onPointerDown" | "onPointerCancel">;
  };
}>("utils/popups/interactions/useClick.native.js");
const { FloatingPortal } = privateNative<{
  FloatingPortal: React.ComponentType<{ children: React.ReactNode }>;
}>("utils/popups/portal/FloatingPortal.native.js");

type PointerType = "mouse" | "touch" | "pen";
type Pointer = Parameters<NonNullable<ViewProps["onPointerDown"]>>[0]["nativeEvent"];
type Press = GestureResponderEvent & { dispatchConfig?: { registrationName?: string } };

function CloseFixture({
  finalFocus,
  onOpenChange,
  onActivation,
}: {
  finalFocus: FocusOption;
  onOpenChange: OnChange;
  onActivation: Button.Props["onClick"];
}) {
  const [open, setOpen] = React.useState(true);
  const store = useFloatingRootStore({
    open,
    onOpenChange(next, details) {
      onOpenChange(next, details);
      if (!details.isCanceled) setOpen(next);
    },
  });
  useNativeOverlayFocusOwner(store, open);
  const referenceElement = React.useRef<Host>(null);
  const reference = React.useCallback(
    (node: Host | null) => {
      referenceElement.current = node;
      store.update({ anchorElement: node });
    },
    [store],
  );
  const positioner = React.useCallback(
    (node: Host | null) => store.update({ positionerElement: node }),
    [store],
  );
  const click = useClick(store, { triggerElementRef: referenceElement });
  const child = React.useRef<Host>(null);

  return (
    <>
      <Button
        {...click.reference}
        ref={reference}
        nativeButton={false}
        testID="reference"
        onClick={(event) => {
          onActivation?.(event);
          click.reference?.onClick?.(event);
        }}
      >
        Toggle
      </Button>
      <Pressable testID="reopen" onPress={() => setOpen(true)} />
      <FloatingPortal>
        {open && (
          <FloatingFocusManager store={store} initialFocus={child} returnFocus={finalFocus}>
            <View ref={positioner}>
              <Button ref={child} testID="child">
                Child
              </Button>
            </View>
          </FloatingFocusManager>
        )}
      </FloatingPortal>
    </>
  );
}

const trigger = () => screen.getByTestId("reference");
const child = () => screen.queryByTestId("child");
const pointerId = 4;

async function pointerDown(pointerType: PointerType) {
  await nativePointer(trigger(), "pointerDown", { pointerType, pointerId, buttons: 1 });
}

async function pressReference() {
  expect(trigger().props.onResponderRelease).toEqual(expect.any(Function));
  await userEvent.setup().press(trigger());
}

async function mountedClose() {
  const requests = observeFocusRequests();
  const finalFocus = jest.fn(() => true);
  const onOpenChange = jest.fn<ReturnType<OnChange>, Parameters<OnChange>>();
  const onActivation = jest.fn<void, [Press]>();
  await render(
    <PortalHost>
      <CloseFixture {...{ finalFocus, onOpenChange, onActivation }} />
    </PortalHost>,
  );
  await waitFor(() => expectRequests(requests, "child"));
  requests.mockClear();
  return {
    onActivation,
    onOpenChange,
    async expectClose(type: Interaction) {
      expect(child()).toBeNull();
      expect(onActivation).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "trigger-press" }),
      );
      expect(onOpenChange.mock.lastCall?.[1].event).toBe(
        onActivation.mock.lastCall?.[0].nativeEvent,
      );
      await waitFor(() => expect(finalFocus.mock.calls).toEqual([[type]]));
      expectRequests(requests, "reference");
    },
    async reopen() {
      requests.mockClear();
      finalFocus.mockClear();
      onOpenChange.mockClear();
      onActivation.mockClear();
      await userEvent.setup().press(screen.getByTestId("reopen"));
      await waitFor(() => expectRequests(requests, "child"));
      requests.mockClear();
    },
  };
}

describe("native floating trigger close", () => {
  it.each(["mouse", "touch", "pen"] as const)(
    "returns %s after a paired pointer and responder release",
    async (pointerType) => {
      const trace = await mountedClose();
      await pointerDown(pointerType);
      await nativePointer(trigger(), "pointerUp", { pointerType, pointerId, buttons: 0 });
      expect(trace.onOpenChange).not.toHaveBeenCalled();
      await pressReference();

      const press = trace.onActivation.mock.lastCall?.[0];
      expect(press?.dispatchConfig?.registrationName).toBe("onResponderRelease");
      expect(press?.nativeEvent).toEqual(
        expect.objectContaining({ changedTouches: expect.any(Array) }),
      );
      expect(press?.nativeEvent).not.toHaveProperty("pointerType");
      expect(press?.nativeEvent).not.toHaveProperty("detail");
      await trace.expectClose(pointerType);
    },
  );

  it("lets an explicit Enter activation take precedence over a preceding mouse", async () => {
    const trace = await mountedClose();
    await pointerDown("mouse");
    const key = { key: "Enter" };
    const result = await nativeBubble(trigger(), "onKeyDown", { key: "Enter", nativeEvent: key });
    expect(result.defaultPrevented).toBe(true);
    expect(trace.onActivation.mock.lastCall?.[0].nativeEvent).toBe(key);
    await trace.expectClose("keyboard");
  });

  it("keeps an independent responder press separate from a preceding pen close", async () => {
    const trace = await mountedClose();
    await pointerDown("pen");
    await pressReference();
    await trace.expectClose("pen");

    await trace.reopen();
    await pressReference();
    await trace.expectClose("touch");
  });

  it("clears a canceled mouse before an independent responder press", async () => {
    const trace = await mountedClose();
    await pointerDown("mouse");
    await nativeBubble(trigger(), "onPointerCancel", {
      nativeEvent: { pointerType: "mouse", pointerId, buttons: 0 },
    });
    await pressReference();
    await trace.expectClose("touch");
  });

  it("keeps the stock Android click untyped after an unrelated mouse pointerdown", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const trace = await mountedClose();
    // ViewGroupClickEvent carries an empty map. Fabric supplies the target and timestamp.
    for (const precedingMouse of [false, true]) {
      if (precedingMouse) await pointerDown("mouse");
      const click = { target: nativePublicHost(trigger())._nativeTag, timeStamp: 4 };
      await nativeBubble(trigger(), "onClick", { nativeEvent: click });
      expect(trace.onActivation.mock.lastCall?.[0].nativeEvent).toBe(click);
      await trace.expectClose("touch");
      await trace.reopen();
    }

    await pressReference();
    await trace.expectClose("touch");
  });

  it("delivers an Android accessibility action independently of a stale mouse pointer", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const trace = await mountedClose();
    await pointerDown("mouse");
    const action = { actionName: "activate" };
    expect(trigger().props.accessibilityActions).toContainEqual({ name: "activate" });
    await nativeBubble(trigger(), "onAccessibilityAction", { nativeEvent: action });
    expect(trace.onActivation.mock.lastCall?.[0].nativeEvent).toBe(action);
    await trace.expectClose("keyboard");
  });

  it.each(["mouse", "touch", "pen", ""] as const)(
    "keeps a native pointer click with pointerType %j out of Pressability activation",
    async (pointerType) => {
      const trace = await mountedClose();
      // Both platform pointer producers serialize detail zero, including on pointer click.
      const click: Pick<Pointer, "pointerType" | "detail" | "buttons" | "pointerId"> = {
        pointerType,
        pointerId,
        buttons: 0,
        detail: 0,
      };
      expect(trigger().props.onClick).toEqual(expect.any(Function));
      await nativeBubble(trigger(), "onClick", { nativeEvent: click });
      expect(child()).toBeOnTheScreen();
      expect(trace.onActivation).not.toHaveBeenCalled();
      expect(trace.onOpenChange).not.toHaveBeenCalled();
    },
  );

  it("reports a pen trigger close through the public Popover finalFocus", async () => {
    const finalFocus = jest.fn(() => true);
    const onOpenChange = jest.fn();
    const onActivation = jest.fn();
    await render(
      <PortalHost>
        <Popover.Root onOpenChange={onOpenChange}>
          <Popover.Trigger testID="reference" onClick={onActivation}>
            Toggle
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup finalFocus={finalFocus} testID="popup">
                Contents
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </PortalHost>,
    );
    await pressReference();
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true]);
    expect(trigger()).toBeExpanded();

    await pointerDown("pen");
    await pressReference();
    expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
    expect(onOpenChange.mock.lastCall?.[1]).toMatchObject({ reason: "trigger-press" });
    expect(onOpenChange.mock.lastCall?.[1].event).toBe(onActivation.mock.lastCall?.[0].nativeEvent);
    expect(trigger()).not.toBeExpanded();
    await waitFor(() => expect(finalFocus.mock.calls).toEqual([["pen"]]));
  });
});
