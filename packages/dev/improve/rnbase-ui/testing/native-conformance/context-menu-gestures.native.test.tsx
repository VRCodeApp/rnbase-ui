import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ContextMenu } from "@rnbase-ui/react/context-menu";
import { PortalHost } from "@rnbase-ui/react/host";
import { Dimensions, View } from "react-native";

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
}: {
  onOpenChange: ContextMenu.Root.Props["onOpenChange"];
  withSubmenu?: boolean;
}) {
  return (
    <PortalHost>
      <View testID="outside" />
      <ContextMenu.Root onOpenChange={onOpenChange}>
        <ContextMenu.Trigger testID="trigger">Surface</ContextMenu.Trigger>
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
  async function releaseInMenu(withSubmenu: boolean) {
    jest.useFakeTimers();
    try {
      const onOpenChange = jest.fn();
      await render(<ContextGesture onOpenChange={onOpenChange} withSubmenu={withSubmenu} />);
      await secondaryPointer(screen.getByTestId("trigger"), "pointerDown");
      await act(() => jest.advanceTimersByTime(501));
      await secondaryPointer(
        screen.getByTestId(withSubmenu ? "submenu-popup" : "positioner"),
        "pointerUp",
      );
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      if (withSubmenu) expect(screen.queryByTestId("submenu-popup")).not.toBeNull();
      else expect(screen.queryByRole("menu")).not.toBeNull();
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
    expect(await screen.findByRole("menu")).toBeOnTheScreen();
    await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    expect(focusPopup).toHaveBeenCalledTimes(focusCalls);
  });
});
