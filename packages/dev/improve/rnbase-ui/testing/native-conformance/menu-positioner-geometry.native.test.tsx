import { fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { ContextMenu } from "@rnbase-ui/react/context-menu";
import { Menubar } from "@rnbase-ui/react/menubar";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { Dimensions, Keyboard, Pressable, Text, View } from "react-native";

type NativeView = ComponentRef<typeof View>;
type AnchorProp = Menu.Positioner.Props["anchor"];

const anchorRect = [65, 120, 10, 10] as const;
const triggerRect = [24, 50, 80, 30] as const;
const hidden = { includeHiddenElements: true };

function installMeasurement(host: NativeView, rect: readonly [number, number, number, number]) {
  Object.defineProperty(host, "measureInWindow", {
    configurable: true,
    value(callback: (x: number, y: number, width: number, height: number) => void) {
      callback(...rect);
    },
  });
}

function AnchorMenu({ anchor }: { anchor: AnchorProp }) {
  return (
    <Menu.Portal>
      <Menu.Positioner
        side="bottom"
        align="start"
        anchor={anchor}
        arrowPadding={0}
        testID="positioner"
      >
        <Menu.Popup>
          <Menu.Item>One</Menu.Item>
          <Menu.Item>Two</Menu.Item>
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function ExternalAnchor({ kind }: { kind: "ref" | "element" | "function" }) {
  const ref = useRef<NativeView | null>(null);
  const [element, setElement] = useState<NativeView | null>(null);
  const attach = useCallback(
    (host: NativeView | null) => {
      if (host) installMeasurement(host, anchorRect);
      ref.current = host;
      if (kind !== "ref") setElement(host);
    },
    [kind],
  );
  const resolveAnchor = useCallback(() => element, [element]);
  const anchor = { ref, element, function: resolveAnchor }[kind];

  return (
    <PortalHost>
      <Menu.Root open>
        <AnchorMenu anchor={anchor} />
      </Menu.Root>
      <View ref={attach} />
    </PortalHost>
  );
}

async function layoutPositioner(id = "positioner", width = 120, height = 60) {
  await fireEvent.layout(screen.getByTestId(id, hidden), { x: 0, y: 0, width, height });
}

async function expectPosition(left: number, top: number) {
  await waitFor(() => expect(screen.getByTestId("positioner")).toHaveStyle({ left, top }));
}

describe("<Menu.Positioner />", () => {
  describe("prop: anchor", () => {
    async function checkExternalAnchor(kind: "ref" | "element" | "function") {
      await render(<ExternalAnchor kind={kind} />);
      await layoutPositioner();
      await expectPosition(65, 130);
    }

    it("should be placed near the specified element when a ref is passed", async () => {
      await checkExternalAnchor("ref");
    });

    it("should be placed near the specified element when an element is passed", async () => {
      await checkExternalAnchor("element");
    });

    it("should be placed near the specified element when a function returning an element is passed", async () => {
      await checkExternalAnchor("function");
    });

    it("should be placed at the specified position", async () => {
      const point = {
        measureInWindow(callback: (x: number, y: number, width: number, height: number) => void) {
          callback(200, 100, 0, 0);
        },
      };
      await render(
        <PortalHost>
          <Menu.Root open>
            <AnchorMenu anchor={point} />
          </Menu.Root>
        </PortalHost>,
      );
      await layoutPositioner();
      await expectPosition(200, 100);
    });

    it("should react to the anchor changing from a ref to undefined and back", async () => {
      function ChangingAnchor() {
        const anchorRef = useRef<NativeView | null>(null);
        const [explicit, setExplicit] = useState(true);
        const attachAnchor = useCallback((host: NativeView | null) => {
          if (host) installMeasurement(host, anchorRect);
          anchorRef.current = host;
        }, []);
        const attachTrigger = useCallback((host: NativeView | null) => {
          if (host) installMeasurement(host, triggerRect);
        }, []);
        return (
          <PortalHost>
            <Pressable onPress={() => setExplicit(false)} accessibilityRole="button">
              <Text>undefined</Text>
            </Pressable>
            <Pressable onPress={() => setExplicit(true)} accessibilityRole="button">
              <Text>ref</Text>
            </Pressable>
            <Menu.Root open>
              <Menu.Trigger ref={attachTrigger}>Trigger</Menu.Trigger>
              <AnchorMenu anchor={explicit ? anchorRef : undefined} />
            </Menu.Root>
            <View ref={attachAnchor} />
          </PortalHost>
        );
      }

      await render(<ChangingAnchor />);
      await layoutPositioner();
      await expectPosition(65, 130);
      const user = userEvent.setup();
      await user.press(screen.getByRole("button", { name: "undefined" }));
      await expectPosition(24, 80);
      await user.press(screen.getByRole("button", { name: "ref" }));
      await expectPosition(65, 130);
    });
  });
});

const bounds = { x: 0, y: 0, width: 320, height: 300 };
const collisionAnchor = [140, 60, 40, 20] as const;
const resizeAnchor = [100, 250, 20, 20] as const;
const parentAnchor = [70, 20, 100, 20] as const;

function measureTrigger(rect: Parameters<typeof installMeasurement>[1]) {
  return (host: NativeView | null) => {
    if (host) installMeasurement(host, rect);
  };
}

const measureParent = measureTrigger(parentAnchor);
const measureCollisionTrigger = measureTrigger(collisionAnchor);
const measureResizeTrigger = measureTrigger(resizeAnchor);

function ResizingMenu({ filtered = false }: { filtered?: boolean }) {
  const menu = (
    <Menu.Root open>
      <Menu.Trigger ref={measureResizeTrigger}>Actions</Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          testID="resizing"
          side={filtered ? "right" : "bottom"}
          align={filtered ? "start" : "center"}
          collisionBoundary={bounds}
        >
          <Menu.Popup>{filtered && <Menu.Input aria-label="Filter" />}</Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
  return (
    <PortalHost>{filtered ? <Menu.FilterProvider>{menu}</Menu.FilterProvider> : menu}</PortalHost>
  );
}

function SubmenuApp({ collisionAvoidance }: Pick<Menu.Positioner.Props, "collisionAvoidance">) {
  return (
    <PortalHost>
      <Menu.Root open>
        <Menu.Trigger ref={measureParent}>Actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner testID="parent-positioner">
            <Menu.Popup>
              <Menu.SubmenuRoot open>
                <Menu.SubmenuTrigger ref={measureCollisionTrigger}>More</Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner
                    testID="submenu-positioner"
                    collisionBoundary={bounds}
                    collisionAvoidance={collisionAvoidance}
                  >
                    <Menu.Popup />
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </PortalHost>
  );
}

function ContextPlacement({
  rect,
  nested = false,
  positionerProps,
}: {
  rect: Parameters<typeof installMeasurement>[1];
  nested?: boolean;
  positionerProps?: ContextMenu.Positioner.Props;
}) {
  const anchor = useRef<NativeView | null>(null);
  const attach = useCallback(
    (host: NativeView | null) => {
      if (host) installMeasurement(host, rect);
      anchor.current = host;
    },
    [rect],
  );
  const popup = (
    <ContextMenu.Portal>
      <ContextMenu.Positioner testID="context-positioner" anchor={anchor} {...positionerProps}>
        <ContextMenu.Popup>Popup</ContextMenu.Popup>
      </ContextMenu.Positioner>
    </ContextMenu.Portal>
  );
  return (
    <PortalHost>
      <View ref={attach} />
      <ContextMenu.Root open>
        {nested ? <ContextMenu.SubmenuRoot defaultOpen>{popup}</ContextMenu.SubmenuRoot> : popup}
      </ContextMenu.Root>
    </PortalHost>
  );
}

async function expectPlacement(
  id: string,
  side: Menu.Positioner.State["side"],
  align: Menu.Positioner.State["align"],
  left: number,
  top: number,
) {
  await waitFor(() => {
    const positioner = screen.getByTestId(id, hidden);
    expect(positioner).toHaveProp("data-side", side);
    expect(positioner).toHaveProp("data-align", align);
    expect(positioner).toHaveStyle({ left, top });
  });
}

function overlayKeyboard() {
  const { width, height } = Dimensions.get("window");
  const keyboardTop = height - 30;
  jest.spyOn(Keyboard, "metrics").mockReturnValue({
    width,
    height: 30,
    screenX: 0,
    screenY: keyboardTop,
  });
  const anchor = [100, height - 60, 20, 20] as const;
  return { anchor, height, width };
}

describe("<Menu.Positioner />", () => {
  it("enables lazy flipping for a filter menu", async () => {
    await render(<ResizingMenu filtered />);
    await layoutPositioner("resizing", 100, 100);
    await expectPlacement("resizing", "right", "end", 120, 170);
    await layoutPositioner("resizing", 100, 10);
    await expectPlacement("resizing", "right", "end", 120, 260);
  });

  describe("collision avoidance", () => {
    it("uses the dropdown default for a context menu", async () => {
      await render(
        <PortalHost>
          <ContextMenu.Root>
            <ContextMenu.Trigger testID="surface">Area</ContextMenu.Trigger>
            <ContextMenu.Portal keepMounted>
              <ContextMenu.Positioner
                testID="context-positioner"
                side="right"
                collisionBoundary={bounds}
              >
                <ContextMenu.Popup />
              </ContextMenu.Positioner>
            </ContextMenu.Portal>
          </ContextMenu.Root>
        </PortalHost>,
      );
      expect(screen.getByTestId("context-positioner", hidden)).toHaveProp("data-closed", "");
      await fireEvent(screen.getByTestId("surface"), "pointerDown", {
        nativeEvent: { pointerType: "mouse", button: 2, buttons: 2, clientX: 155, clientY: 60 },
        preventDefault() {},
        stopPropagation() {},
      });
      await layoutPositioner("context-positioner", 180, 48);
      await waitFor(() => {
        const positioner = screen.getByTestId("context-positioner");
        expect(positioner).toHaveProp("data-side", "right");
        expect(positioner).toHaveProp("data-align", "start");
        expect(positioner).toHaveStyle({ top: 60 });
      });
    });

    it("uses the dropdown default for a menubar menu", async () => {
      await render(
        <PortalHost>
          <Menubar orientation="vertical">
            <Menu.Root open>
              <Menu.Trigger ref={measureCollisionTrigger}>File</Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner testID="menubar-positioner" collisionBoundary={bounds}>
                  <Menu.Popup />
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </Menubar>
        </PortalHost>,
      );
      await layoutPositioner("menubar-positioner", 155, 48);
      await expectPlacement("menubar-positioner", "inline-end", "start", 180, 60);
    });

    it("uses the popup default for a submenu", async () => {
      await render(<SubmenuApp />);
      await layoutPositioner("parent-positioner", 200, 130);
      await layoutPositioner("submenu-positioner", 155, 48);
      await expectPlacement("submenu-positioner", "bottom", "start", 140, 80);
    });

    it("uses the collisionAvoidance prop over the default", async () => {
      await render(<SubmenuApp collisionAvoidance={{ side: "none", align: "none" }} />);
      await layoutPositioner("parent-positioner", 200, 130);
      await layoutPositioner("submenu-positioner", 155, 48);
      await expectPlacement("submenu-positioner", "inline-end", "start", 180, 60);
    });
  });

  it("leaves lazy flipping off for a plain menu", async () => {
    await render(<ResizingMenu />);
    await layoutPositioner("resizing", 100, 100);
    await expectPlacement("resizing", "top", "center", 60, 150);
    await layoutPositioner("resizing", 100, 10);
    await expectPlacement("resizing", "bottom", "center", 60, 270);
  });

  describe("layout viewport", () => {
    it("uses the layout viewport for a root context menu", async () => {
      const { anchor, height, width } = overlayKeyboard();
      const { rerender } = await render(
        <ContextPlacement rect={anchor} positionerProps={{ side: "bottom" }} />,
      );
      await layoutPositioner("context-positioner", 100, 80);
      await expectPlacement("context-positioner", "bottom", "start", 100, height - 85);

      await rerender(
        <ContextPlacement
          rect={anchor}
          positionerProps={{
            side: "bottom",
            collisionBoundary: { x: 0, y: 0, width, height: height - 10 },
          }}
        />,
      );
      await expectPlacement("context-positioner", "bottom", "start", 100, height - 95);
    });

    it("disables cross-axis shifting when side collision avoidance is flip", async () => {
      await render(
        <ContextPlacement
          rect={[100, 260, 20, 20]}
          positionerProps={{
            side: "bottom",
            collisionBoundary: bounds,
            collisionAvoidance: { side: "flip" },
          }}
        />,
      );
      await layoutPositioner("context-positioner", 100, 80);
      await expectPlacement("context-positioner", "top", "start", 100, 180);
    });

    it("preserves explicit context-menu placement and offsets", async () => {
      await render(
        <ContextPlacement
          rect={[60, 100, 35, 20]}
          positionerProps={{
            side: "right",
            align: "center",
            sideOffset: 11,
            alignOffset: 13,
            collisionBoundary: bounds,
          }}
        />,
      );
      await layoutPositioner("context-positioner", 100, 40);
      await expectPlacement("context-positioner", "right", "center", 106, 103);
    });

    it("uses the visual viewport for a context menu submenu", async () => {
      const { anchor, height } = overlayKeyboard();
      await render(<ContextPlacement rect={anchor} nested positionerProps={{ side: "bottom" }} />);
      await layoutPositioner("context-positioner", 100, 80);
      await expectPlacement("context-positioner", "top", "start", 100, height - 140);
    });
  });
});
