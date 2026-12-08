import { deliverPressEvent } from "#overlay-fixture";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ContextMenu } from "@rnbase-ui/react/context-menu";
import { PortalHost } from "@rnbase-ui/react/host";
import { Dimensions, View } from "react-native";

const { queryNativeRole } = require("#fixture");

type NativeNode = ReturnType<typeof screen.getByTestId>;

function secondaryPointer(
  node: NativeNode,
  phase: "pointerDown" | "pointerMove" | "pointerUp",
  clientX = 12,
  clientY = 12,
) {
  return fireEvent(node, phase, {
    currentTarget: node,
    target: node,
    nativeEvent: {
      button: phase === "pointerMove" ? -1 : 2,
      buttons: phase === "pointerUp" ? 0 : 2,
      pointerType: "mouse",
      pointerId: 1,
      clientX,
      clientY,
    },
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
  });
}

function ContextGesture({
  onOpenChange,
  withSubmenu = false,
  showTrigger = true,
}: {
  onOpenChange: ContextMenu.Root.Props["onOpenChange"];
  withSubmenu?: boolean;
  showTrigger?: boolean;
}) {
  return (
    <PortalHost>
      <View testID="outside" />
      <ContextMenu.Root onOpenChange={onOpenChange}>
        {showTrigger && <ContextMenu.Trigger testID="trigger">Surface</ContextMenu.Trigger>}
        <ContextMenu.Portal>
          <ContextMenu.Positioner alignOffset={0} testID="positioner">
            <ContextMenu.Popup testID="popup">
              <ContextMenu.Item testID="action">Action</ContextMenu.Item>
              {withSubmenu && (
                <ContextMenu.SubmenuRoot defaultOpen>
                  <ContextMenu.SubmenuTrigger>More</ContextMenu.SubmenuTrigger>
                  <ContextMenu.Portal>
                    <ContextMenu.Positioner>
                      <ContextMenu.Popup testID="submenu-popup" />
                    </ContextMenu.Positioner>
                  </ContextMenu.Portal>
                </ContextMenu.SubmenuRoot>
              )}
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    </PortalHost>
  );
}

describe("<ContextMenu.Root /> (non-Mac)", () => {
  describe("interactions", () => {
    it("ignores context menu mouseup on non-Mac platforms", async () => {
      const onOpenChange = jest.fn();
      await render(<ContextGesture onOpenChange={onOpenChange} />);
      const outside = screen.getByTestId("outside");
      await secondaryPointer(screen.getByTestId("trigger"), "pointerDown");
      await screen.findByTestId("popup");
      await secondaryPointer(outside, "pointerMove", 24, 24);
      await secondaryPointer(screen.getByTestId("action"), "pointerUp", 24, 24);
      await waitFor(() => expect(screen.queryByTestId("popup")).not.toBeNull());
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });
  });
});

describe("<ContextMenu.Trigger />", () => {
  function contact(
    id: string,
    phase: "PointerDown" | "PointerUp" | "PointerCancel",
    pointerId = 1,
  ) {
    return deliverPressEvent(screen.getByTestId(id, { includeHiddenElements: true }), phase, {
      pointerType: "mouse",
      pointerId,
      button: 2,
      buttons: phase === "PointerDown" ? 2 : 0,
      clientX: 12,
      clientY: 12,
    });
  }

  it("keeps the opening release when the held button also reports a long press", async () => {
    jest.useFakeTimers();
    try {
      const onOpenChange = jest.fn();
      await render(<ContextGesture onOpenChange={onOpenChange} />);
      await contact("trigger", "PointerDown");
      await act(() => jest.advanceTimersByTime(500));
      // Android reports a held secondary mouse button to Pressable as a long press too.
      await fireEvent(screen.getByTestId("trigger", { includeHiddenElements: true }), "longPress", {
        nativeEvent: { pageX: 12, pageY: 12, touches: [] },
        preventDefault: jest.fn(),
        stopPropagation: jest.fn(),
      });
      expect(onOpenChange).toHaveBeenCalledTimes(1);

      await act(() => jest.advanceTimersByTime(200));
      await contact("outside", "PointerUp");
      expect(onOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [true, "trigger-press"],
        [false, "cancel-open"],
      ]);
    } finally {
      await act(() => jest.runOnlyPendingTimers());
      jest.useRealTimers();
    }
  });

  async function outsideRelease(elapsed: number, unmountTrigger = false) {
    jest.useFakeTimers();
    try {
      const onOpenChange = jest.fn();
      const view = await render(<ContextGesture onOpenChange={onOpenChange} />);
      const opening = await contact("trigger", "PointerDown");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange.mock.calls[0][0]).toBe(true);
      expect(onOpenChange.mock.calls[0][1].event).toBe(opening.nativeEvent);
      if (unmountTrigger) {
        await view.rerender(<ContextGesture onOpenChange={onOpenChange} showTrigger={false} />);
        expect(screen.queryByTestId("trigger")).toBeNull();
      }
      await act(() => jest.advanceTimersByTime(elapsed));
      const release = await contact("outside", "PointerUp");
      if (elapsed < 500 || unmountTrigger) {
        await act(() => jest.advanceTimersByTime(501));
        await contact("outside", "PointerUp");
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("popup")).toBeOnTheScreen();
      } else {
        expect(onOpenChange).toHaveBeenCalledTimes(2);
        expect(onOpenChange.mock.lastCall?.[0]).toBe(false);
        expect(onOpenChange.mock.lastCall?.[1].reason).toBe("cancel-open");
        expect(onOpenChange.mock.lastCall?.[1].event).toBe(release.nativeEvent);
        expect(screen.queryByTestId("popup")).toBeNull();
      }
    } finally {
      jest.useRealTimers();
    }
  }

  it("does not cancel opening menu on mouseup after mousedown outside before 500ms", () =>
    outsideRelease(499));
  it("cancels opening menu on mouseup after mousedown outside after 500ms", () =>
    outsideRelease(501));
  it("aborts the pending document mouseup listener when the trigger unmounts", () =>
    outsideRelease(501, true));

  it("preserves the opening deadline when the same press also emits contextmenu", async () => {
    jest.useFakeTimers();
    try {
      const onOpenChange = jest.fn();
      await render(<ContextGesture onOpenChange={onOpenChange} />);
      await contact("trigger", "PointerDown");
      await act(() => jest.advanceTimersByTime(250));
      await fireEvent(
        screen.getByTestId("trigger", { includeHiddenElements: true }),
        "contextMenu",
        {
          button: 2,
          clientX: 12,
          clientY: 12,
          nativeEvent: { button: 2, clientX: 12, clientY: 12 },
          preventDefault: jest.fn(),
          stopPropagation: jest.fn(),
        },
      );
      await act(() => jest.advanceTimersByTime(251));
      const release = await contact("outside", "PointerUp");
      expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true, false]);
      expect(onOpenChange.mock.lastCall?.[1].event).toBe(release.nativeEvent);
    } finally {
      jest.useRealTimers();
    }
  });

  it("observes only the opening pointer and forgets canceled contacts", async () => {
    jest.useFakeTimers();
    try {
      const onOpenChange = jest.fn();
      await render(<ContextGesture onOpenChange={onOpenChange} />);
      await contact("trigger", "PointerDown");
      await act(() => jest.advanceTimersByTime(501));
      await contact("outside", "PointerUp", 2);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      await contact("outside", "PointerCancel");
      await contact("outside", "PointerUp");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
    } finally {
      jest.useRealTimers();
    }
  });

  async function releaseInMenu(withSubmenu: boolean) {
    jest.useFakeTimers();
    try {
      const onOpenChange = jest.fn();
      await render(<ContextGesture onOpenChange={onOpenChange} withSubmenu={withSubmenu} />);
      await contact("trigger", "PointerDown");
      await act(() => jest.advanceTimersByTime(501));
      await contact(withSubmenu ? "submenu-popup" : "positioner", "PointerUp");
      await contact("outside", "PointerUp");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      if (withSubmenu) expect(screen.queryByTestId("submenu-popup")).not.toBeNull();
      else expect(queryNativeRole("queryByRole", "menu")).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  }

  it("keeps the menu open when the context-menu gesture ends inside its positioner", async () => {
    await releaseInMenu(false);
  });

  it("keeps the root menu open when the context-menu gesture ends in a portaled submenu", async () => {
    await releaseInMenu(true);
  });
});

describe("<ContextMenu.Root />", () => {
  describe("prop: collisionAvoidance", () => {
    it("flips to the opposite side when side: flip is set and there is no space", async () => {
      const height = 100;
      const width = 150;
      const y = Dimensions.get("window").height - 20;
      await render(
        <ContextMenu.Root open>
          <ContextMenu.Trigger testID="context-trigger">Surface</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner
              testID="positioner"
              collisionAvoidance={{ side: "flip" }}
              anchor={{
                measureInWindow(receive) {
                  receive(100, y, 0, 0);
                },
              }}
            >
              <ContextMenu.Popup style={{ width, height }}>
                <ContextMenu.Item>Action 1</ContextMenu.Item>
                <ContextMenu.Item>Action 2</ContextMenu.Item>
                <ContextMenu.Item>Action 3</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );
      const positioner = screen.getByTestId("positioner");
      await fireEvent.layout(positioner, { x: 0, y: 0, width, height });
      await waitFor(() => expect(positioner).toHaveProp("data-side", "top"));
    });
  });
});

describe("native ContextMenu focus", () => {
  it.each([
    { gesture: "secondary pointer", focusCalls: 1 },
    { gesture: "long press", focusCalls: 0 },
  ])("requests popup focus $focusCalls times after $gesture", async ({ gesture, focusCalls }) => {
    const focusPopup = jest.fn();
    await render(
      <PortalHost>
        <ContextMenu.Root>
          <ContextMenu.Trigger testID="surface">Surface</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup
                ref={(node) => {
                  if (node) Object.defineProperty(node, "focus", { value: focusPopup });
                }}
              >
                <ContextMenu.Item>Action</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </PortalHost>,
    );
    const surface = screen.getByTestId("surface");
    if (gesture === "secondary pointer") await secondaryPointer(surface, "pointerDown");
    else {
      await fireEvent(surface, "longPress", {
        nativeEvent: { pageX: 12, pageY: 12, touches: [] },
        preventDefault: jest.fn(),
        stopPropagation: jest.fn(),
      });
    }
    expect(await queryNativeRole("findByRole", "menu")).toBeOnTheScreen();
    await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    expect(focusPopup).toHaveBeenCalledTimes(focusCalls);
  });
});
