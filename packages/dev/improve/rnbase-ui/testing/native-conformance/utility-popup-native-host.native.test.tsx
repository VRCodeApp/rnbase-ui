import { Dialog } from "@rnbase-ui/react/dialog";
import { Popover } from "@rnbase-ui/react/popover";
import { Tooltip } from "@rnbase-ui/react/tooltip";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Pressable, Text, View } from "react-native";
import {
  flushOverlayCloseFocus,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativeOutsidePress,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

afterEach(flushOverlayCloseFocus);

async function openDialog(modal: boolean, outsidePress = jest.fn()) {
  await renderUnderPortalHost(
    <>
      <Dialog.Root modal={modal}>
        <Dialog.Trigger testID="reference">Open dialog</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Popup testID="floating">
            <Text>Contents without a focusable child</Text>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      <View>
        <Pressable testID="outside-one" onPress={outsidePress}>
          <Text>First outside action</Text>
        </Pressable>
        <Pressable testID="outside-two" onPress={outsidePress}>
          <Text>Second outside action</Text>
        </Pressable>
      </View>
    </>,
  );
  await fireEvent.press(screen.getByTestId("reference"));
}

async function openPopover() {
  const change = jest.fn();
  await renderUnderPortalHost(
    <>
      <View testID="outside" />
      <Popover.Root defaultOpen modal={false} onOpenChange={change}>
        <Popover.Trigger testID="reference">Open popover</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner testID="positioner">
            <Popover.Popup testID="floating">
              <Text>Popover</Text>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </>,
  );
  measureNestedFixtureAnchor(screen.getByTestId("reference"));
  await fireEvent.layout(screen.getByTestId("positioner"), { x: 0, y: 0, width: 160, height: 64 });
  expect(screen.getByTestId("floating")).toBeVisible();
  return change;
}

type HostNode = ReturnType<typeof screen.getByTestId>;

async function touchGesture(
  origin: HostNode,
  end: HostNode,
  startX: number,
  endX: number,
  cancel = false,
) {
  const start = {
    identifier: 1,
    pageX: startX,
    pageY: 150,
    timestamp: 1,
    target: nativePublicHost(origin)._nativeTag,
  };
  const finish = { ...start, pageX: endX, timestamp: 75, target: nativePublicHost(end)._nativeTag };
  await nativeBubble(origin, "onTouchStart", {
    nativeEvent: { ...start, touches: [start], changedTouches: [start] },
  });
  await nativeBubble(end, cancel ? "onTouchCancel" : "onTouchMove", {
    nativeEvent: { ...finish, touches: cancel ? [] : [finish], changedTouches: [finish] },
  });
  await nativeBubble(end, "onTouchEnd", {
    nativeEvent: { ...finish, timestamp: 130, touches: [], changedTouches: [finish] },
  });
}

describe("FloatingFocusManager", () => {
  describe("JSDOM-only coverage", () => {
    describe("prop: modal", () => {
      it("fallback to floating element when it has no tabbable content", async () => {
        const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
        await openDialog(true);
        const popup = screen.getByTestId("floating");
        expect(screen.getByText("Contents without a focusable child")).toBeVisible();
        await waitFor(() => {
          const [target, action] = requests.mock.calls.at(-1) ?? [];
          expect(target === nativePublicHost(popup) && action === "focus").toBe(true);
        });
        expect(requests).toHaveBeenCalledTimes(1);
      });

      it("true - applies aria-hidden to outside nodes", async () => {
        await openDialog(true);
        for (const id of ["reference", "outside-one", "outside-two"]) {
          expect(screen.queryByTestId(id)).toBeNull();
          expect(screen.getByTestId(id, { includeHiddenElements: true })).toBeOnTheScreen();
        }
        const popup = screen.getByTestId("floating");
        expect(popup).toBeVisible();
        const event = await nativeBubble(popup, "onKeyDown", { nativeEvent: { key: "Escape" } });
        expect(event.defaultPrevented).toBe(true);
        expect(screen.queryByTestId("floating")).toBeNull();
        for (const id of ["reference", "outside-one", "outside-two"]) {
          expect(screen.getByTestId(id)).toBeVisible();
        }
      });

      it("false - does not apply inert to outside nodes", async () => {
        const outsidePress = jest.fn();
        await openDialog(false, outsidePress);
        for (const id of ["reference", "outside-one", "outside-two", "floating"]) {
          expect(screen.getByTestId(id)).toBeVisible();
        }
        await nativeOutsidePress(screen.getByTestId("outside-one"));
        expect(outsidePress).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("floating")).toBeNull();
        await nativeOutsidePress(screen.getByTestId("outside-two"));
        expect(outsidePress).toHaveBeenCalledTimes(2);
      });
    });
  });
});

describe("useDismiss", () => {
  describe("prop: bubbles", () => {
    describe("prop: bubbles.escapeKey", () => {
      it("without PopupTree", async () => {
        const tooltipChange = jest.fn();
        const dialogChange = jest.fn();
        await renderUnderPortalHost(
          <Dialog.Root defaultOpen modal={false} onOpenChange={dialogChange}>
            <Dialog.Portal>
              <Dialog.Popup testID="dialog">
                <Tooltip.Root onOpenChange={tooltipChange}>
                  <Tooltip.Trigger testID="trigger" delay={0}>
                    Explanation
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Positioner testID="positioner">
                      <Tooltip.Popup testID="tooltip">Help</Tooltip.Popup>
                    </Tooltip.Positioner>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>,
        );
        const trigger = screen.getByTestId("trigger");
        measureNestedFixtureAnchor(trigger);
        await nativeBubble(trigger, "onFocus", { nativeEvent: {} });
        await fireEvent.layout(screen.getByTestId("positioner"), {
          x: 0,
          y: 0,
          width: 100,
          height: 32,
        });
        expect(screen.getByTestId("tooltip")).toBeVisible();
        expect(tooltipChange).toHaveBeenCalledWith(
          true,
          expect.objectContaining({ reason: "trigger-focus" }),
        );
        tooltipChange.mockClear();
        const event = await nativeBubble(screen.getByTestId("dialog"), "onKeyDown", {
          nativeEvent: { key: "Escape" },
        });
        expect(event.defaultPrevented).toBe(true);
        expect(screen.queryByTestId("tooltip")).toBeNull();
        expect(tooltipChange).toHaveBeenCalledTimes(1);
        expect(tooltipChange).toHaveBeenCalledWith(
          false,
          expect.objectContaining({ reason: "escape-key" }),
        );
        expect(screen.getByTestId("dialog")).toBeVisible();
        expect(dialogChange).not.toHaveBeenCalled();
      });
    });
  });

  describe("outsidePressEvent: intentional", () => {
    it("dragging outside the floating element does not close", async () => {
      const change = await openPopover();
      await touchGesture(screen.getByTestId("floating"), screen.getByTestId("outside"), 140, 20);
      expect(screen.getByTestId("floating")).toBeVisible();
      expect(change).not.toHaveBeenCalled();
    });

    it("dragging inside the floating element does not close", async () => {
      const change = await openPopover();
      await touchGesture(screen.getByTestId("outside"), screen.getByTestId("floating"), 20, 140);
      expect(screen.getByTestId("floating")).toBeVisible();
      expect(change).not.toHaveBeenCalled();
    });

    it("dragging outside the floating element then clicking outside closes", async () => {
      const change = await openPopover();
      const outside = screen.getByTestId("outside");
      await touchGesture(screen.getByTestId("floating"), outside, 140, 20);
      expect(screen.getByTestId("floating")).toBeVisible();
      expect(change).not.toHaveBeenCalled();
      await nativeOutsidePress(outside);
      expect(screen.queryByTestId("floating")).toBeNull();
      expect(change).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "outside-press" }),
      );
    });

    it("cancelled press does not count as an outside press", async () => {
      const change = await openPopover();
      const outside = screen.getByTestId("outside");
      await touchGesture(outside, outside, 20, 21, true);
      expect(screen.getByTestId("floating")).toBeVisible();
      expect(change).not.toHaveBeenCalled();
      await nativeOutsidePress(outside);
      expect(screen.queryByTestId("floating")).toBeNull();
      expect(change).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "outside-press" }),
      );
    });
  });
});
