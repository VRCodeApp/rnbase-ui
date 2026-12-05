import * as React from "react";
import { dirname, join } from "node:path";
import { Button } from "@rnbase-ui/react/button";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { PortalHost } from "@rnbase-ui/react/host";
import type { UseAnchorPositioningParameters } from "@rnbase-ui/react/internals/useAnchorPositioning";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { DeviceEventEmitter, Dimensions, Keyboard, StyleSheet, View } from "react-native";
import { nativeBubble, nativeClock, nativePointer, nativePublicHost } from "#overlay-fixture";

const nativePositioning: {
  useNativeAnchoredLayout: (options: Pick<UseAnchorPositioningParameters, "shift">) => unknown;
} = require(
  join(
    dirname(require.resolve("@rnbase-ui/react/package.json")),
    "dist/native/internals/useNativeAnchoredLayout.native.js",
  ),
);

type Node = ReturnType<typeof screen.getByTestId>;
type PositionerProps = NavigationMenu.Positioner.Props;
const includeHidden = { includeHiddenElements: true };

function measureTrigger(trigger: Node, x: number, y: number) {
  const host = nativePublicHost(trigger);
  const measure: typeof host.measureInWindow = (receive) => receive(x, y, 80, 32);
  Object.defineProperty(host, "measureInWindow", { configurable: true, value: measure });
}

async function layoutPositioner(width: number, height: number) {
  await fireEvent.layout(screen.getByTestId("positioner"), { x: 0, y: 0, width, height });
}

function position() {
  return StyleSheet.flatten(screen.getByTestId("positioner").props.style);
}

function getLayoutDelivery() {
  const onLayout = screen.getByTestId("positioner", includeHidden).props.onLayout;
  return async (width: number, height: number) => {
    await act(() => onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }));
  };
}

function Popup({
  side,
  collisionBoundary,
  keepMounted,
}: Pick<PositionerProps, "side" | "collisionBoundary"> & { keepMounted?: boolean }) {
  return (
    <NavigationMenu.Portal keepMounted={keepMounted}>
      <NavigationMenu.Positioner
        side={side}
        collisionBoundary={collisionBoundary}
        testID="positioner"
      >
        <NavigationMenu.Popup
          testID="popup-root"
          render={(props, state) => <View {...props} accessibilityValue={{ text: state.side }} />}
        >
          <NavigationMenu.Viewport />
        </NavigationMenu.Popup>
      </NavigationMenu.Positioner>
    </NavigationMenu.Portal>
  );
}

function ControlledNavigationMenu({
  value,
  keepMounted = true,
  actionsRef,
}: {
  value: string | null;
  keepMounted?: boolean;
  actionsRef?: NavigationMenu.Root.Props["actionsRef"];
}) {
  return (
    <PortalHost>
      <NavigationMenu.Root
        value={value}
        actionsRef={actionsRef}
        onValueChange={
          actionsRef
            ? (next, details) => {
                if (next == null) details.preventUnmountOnClose();
              }
            : undefined
        }
      >
        <NavigationMenu.List>
          {[1, 2].map((number) => (
            <NavigationMenu.Item key={number} value={`item-${number}`}>
              <NavigationMenu.Trigger testID={`trigger-${number}`}>
                Item {number}
              </NavigationMenu.Trigger>
              <NavigationMenu.Content
                keepMounted
                testID={`popup-${number}`}
                render={(props, state) => (
                  <View
                    {...props}
                    accessibilityValue={{ text: state.activationDirection ?? "none" }}
                  />
                )}
              >
                <NavigationMenu.Link href={`#link-${number}`}>Link {number}</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          ))}
        </NavigationMenu.List>
        <Popup side={actionsRef ? "top" : undefined} keepMounted={keepMounted} />
      </NavigationMenu.Root>
    </PortalHost>
  );
}

function TestInlineNestedNavigationMenu({
  keepMountedContent = false,
  dynamic = false,
  initialContentStage = 0,
  actionsRef,
}: {
  keepMountedContent?: boolean;
  dynamic?: boolean;
  initialContentStage?: number;
  actionsRef?: NavigationMenu.Root.Props["actionsRef"];
}) {
  const [stage, setStage] = React.useState(initialContentStage);
  return (
    <PortalHost>
      <Button testID="outside">Outside</Button>
      <NavigationMenu.Root
        actionsRef={actionsRef}
        onValueChange={
          actionsRef
            ? (value, details) => {
                if (value == null) details.preventUnmountOnClose();
              }
            : undefined
        }
      >
        <NavigationMenu.List>
          <NavigationMenu.Item value="item-1">
            <NavigationMenu.Trigger testID="trigger-1">Item 1</NavigationMenu.Trigger>
            <NavigationMenu.Content keepMounted={keepMountedContent} testID="popup-1">
              <NavigationMenu.Link href="#link-1">Link 1</NavigationMenu.Link>
              <NavigationMenu.Root defaultValue="nested-item-1">
                <NavigationMenu.List>
                  <NavigationMenu.Item value="nested-item-1">
                    <NavigationMenu.Trigger testID="nested-trigger-1">
                      Nested Item 1
                    </NavigationMenu.Trigger>
                    <NavigationMenu.Content
                      keepMounted={keepMountedContent}
                      testID="nested-popup-1"
                    >
                      {dynamic ? (
                        <>
                          <Button
                            testID="insert-content"
                            onClick={() => setStage((current) => Math.min(current + 1, 2))}
                          >
                            Insert content
                          </Button>
                          {stage >= 1 && (
                            <View testID="extra-content">
                              <NavigationMenu.Link href="#nested-link-1">
                                Nested Link 1
                              </NavigationMenu.Link>
                              <NavigationMenu.Link href="#nested-link-2">
                                Nested Link 2
                              </NavigationMenu.Link>
                              <NavigationMenu.Link href="#nested-link-3">
                                Nested Link 3
                              </NavigationMenu.Link>
                            </View>
                          )}
                          {stage >= 2 && (
                            <View testID="extra-content-2">
                              <NavigationMenu.Link href="#nested-link-4">
                                Nested Link 4
                              </NavigationMenu.Link>
                              <NavigationMenu.Link href="#nested-link-5">
                                Nested Link 5
                              </NavigationMenu.Link>
                            </View>
                          )}
                        </>
                      ) : (
                        <NavigationMenu.Link href="#nested-link-1">
                          Nested Link 1
                        </NavigationMenu.Link>
                      )}
                    </NavigationMenu.Content>
                  </NavigationMenu.Item>
                  {!dynamic && (
                    <NavigationMenu.Item value="nested-item-2">
                      <NavigationMenu.Trigger testID="nested-trigger-2">
                        Nested Item 2
                      </NavigationMenu.Trigger>
                      <NavigationMenu.Content
                        keepMounted={keepMountedContent}
                        testID="nested-popup-2"
                      >
                        <NavigationMenu.Link href="#nested-link-2">
                          Nested Link 2
                        </NavigationMenu.Link>
                      </NavigationMenu.Content>
                    </NavigationMenu.Item>
                  )}
                </NavigationMenu.List>
                <NavigationMenu.Viewport testID="inline-nested-viewport" />
              </NavigationMenu.Root>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <Popup side="top" />
      </NavigationMenu.Root>
    </PortalHost>
  );
}

function TestNavigationMenuWithKeepMountedContent({
  initiallyClosed = false,
  onOpenChangeComplete,
  keepHoverExit = false,
}: {
  initiallyClosed?: boolean;
  onOpenChangeComplete?: NavigationMenu.Root.Props["onOpenChangeComplete"];
  keepHoverExit?: boolean;
} = {}) {
  return (
    <PortalHost>
      <NavigationMenu.Root
        defaultValue={initiallyClosed ? null : "item-1"}
        onOpenChangeComplete={onOpenChangeComplete}
        onValueChange={
          keepHoverExit
            ? (value, details) => {
                if (value == null) details.preventUnmountOnClose();
              }
            : undefined
        }
      >
        <NavigationMenu.List>
          <NavigationMenu.Item value="item-1">
            <NavigationMenu.Trigger testID="trigger-product">Product</NavigationMenu.Trigger>
            <NavigationMenu.Content keepMounted testID="product-panel">
              <View style={{ width: 675, height: 220 }}>
                <NavigationMenu.Link href="#product">Product panel</NavigationMenu.Link>
              </View>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item value="item-2">
            <NavigationMenu.Trigger testID="trigger-learn">Learn</NavigationMenu.Trigger>
            <NavigationMenu.Content keepMounted testID="learn-panel">
              <View style={{ width: 500, height: 180 }}>
                <NavigationMenu.Link href="#learn">Learn panel</NavigationMenu.Link>
              </View>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          {keepHoverExit && (
            <NavigationMenu.Item>
              <NavigationMenu.Link href="#top-level-link" testID="top-level-link">
                Top-level link
              </NavigationMenu.Link>
            </NavigationMenu.Item>
          )}
        </NavigationMenu.List>
        <Popup side="top" keepMounted={initiallyClosed} />
      </NavigationMenu.Root>
    </PortalHost>
  );
}

function TestNavigationMenuRapidHoverSizing() {
  const [expanded, setExpanded] = React.useState(false);
  return (
    <PortalHost>
      <NavigationMenu.Root>
        <NavigationMenu.List style={{ flexDirection: "row" }}>
          <NavigationMenu.Item value="product">
            <NavigationMenu.Trigger>Product</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <Button onClick={() => setExpanded(true)}>Expand Product</Button>
              <View style={{ width: expanded ? 760 : 700, height: expanded ? 460 : 420 }}>
                <NavigationMenu.Link href="#product">
                  {expanded ? "Expanded product panel" : "Product panel"}
                </NavigationMenu.Link>
              </View>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
          <NavigationMenu.Item value="solutions">
            <NavigationMenu.Trigger>Solutions</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <View style={{ width: 500, height: 320 }}>
                <NavigationMenu.Link href="#solutions">Solutions panel</NavigationMenu.Link>
              </View>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <Popup side="top" />
      </NavigationMenu.Root>
    </PortalHost>
  );
}

function setWindow(window: ReturnType<typeof Dimensions.get>) {
  return act(() => DeviceEventEmitter.emit("didUpdateDimensions", { window }));
}

async function openInlineMenu() {
  const trigger = screen.getByTestId("trigger-1");
  measureTrigger(trigger, 150, 330);
  await fireEvent.press(trigger);
  return screen.getByTestId("popup-root");
}

describe("<NavigationMenu.Trigger />", () => {
  it("handles positioner width correctly", async () => {
    await render(
      <PortalHost>
        <NavigationMenu.Root>
          <NavigationMenu.List>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger>noContent</NavigationMenu.Trigger>
            </NavigationMenu.Item>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger>withContent</NavigationMenu.Trigger>
              <NavigationMenu.Content>
                <NavigationMenu.Link href="#">Styling Base UI components</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
          <Popup />
        </NavigationMenu.Root>
      </PortalHost>,
    );
    const empty = screen.getByRole("button", { name: "noContent" });
    const populated = screen.getByRole("button", { name: "withContent" });
    measureTrigger(empty, 30, 60);
    measureTrigger(populated, 100, 60);

    await nativePointer(populated, "pointerEnter", { pointerType: "mouse" });
    await screen.findByRole("link", { name: "Styling Base UI components" });
    await nativePointer(populated, "pointerLeave", { pointerType: "mouse" });
    await nativePointer(empty, "pointerEnter", { pointerType: "mouse" });
    await waitFor(() => expect(empty).toBeExpanded());
    await nativePointer(empty, "pointerLeave", { pointerType: "mouse" });
    await nativePointer(populated, "pointerEnter", { pointerType: "mouse" });
    expect(await screen.findByRole("link", { name: "Styling Base UI components" })).toBeVisible();
    await layoutPositioner(183, 18);
    await waitFor(() => expect(position()).toMatchObject({ left: 48.5, top: 92 }));
  });

  async function checkRapidHoverSizing(expandProduct: boolean) {
    const initialWindow = Dimensions.get("window");
    await setWindow({ ...initialWindow, width: 1200, height: 1000 });
    try {
      await render(<TestNavigationMenuRapidHoverSizing />);
      const product = screen.getByRole("button", { name: "Product" });
      const solutions = screen.getByRole("button", { name: "Solutions" });
      measureTrigger(product, 460, 630);
      measureTrigger(solutions, 560, 630);

      await nativePointer(product, "pointerEnter", { pointerType: "mouse" });
      expect(await screen.findByText("Product panel")).toBeVisible();
      const deliverProductLayout = getLayoutDelivery();
      await deliverProductLayout(700, 420);
      await waitFor(() => expect(position()).toMatchObject({ left: 150, top: 210 }));

      if (expandProduct) {
        await fireEvent.press(screen.getByRole("button", { name: "Expand Product" }));
        expect(screen.getByText("Expanded product panel")).toBeVisible();
        await deliverProductLayout(760, 460);
        await waitFor(() => expect(position()).toMatchObject({ left: 120, top: 170 }));
      }

      await nativePointer(product, "pointerLeave", { pointerType: "mouse" });
      await nativePointer(solutions, "pointerEnter", { pointerType: "mouse" });
      expect(await screen.findByText("Solutions panel")).toBeVisible();
      await layoutPositioner(500, 320);
      await waitFor(() => expect(position()).toMatchObject({ left: 350, top: 310 }));
      await deliverProductLayout(expandProduct ? 760 : 700, expandProduct ? 460 : 420);
      expect(position()).toMatchObject({ left: 350, top: 310 });
      expect(
        StyleSheet.flatten(screen.getByTestId("popup-root").props.style)?.width,
      ).toBeUndefined();
    } finally {
      await setWindow(initialWindow);
    }
  }

  it("does not let a previously hovered trigger reapply popup sizes after a later switch", async () => {
    await checkRapidHoverSizing(false);
  });

  it("does not let interrupted mutation resizing reapply popup sizes after a later switch", async () => {
    await checkRapidHoverSizing(true);
  });

  it("repositions the positioner when switching triggers via hover", async () => {
    await render(
      <PortalHost>
        <NavigationMenu.Root>
          <NavigationMenu.List style={{ flexDirection: "row" }}>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger>Overview</NavigationMenu.Trigger>
              <NavigationMenu.Content>
                <NavigationMenu.Link href="#">Overview Link</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
            <NavigationMenu.Item>
              <NavigationMenu.Trigger>Handbook</NavigationMenu.Trigger>
              <NavigationMenu.Content>
                <NavigationMenu.Link href="#">Handbook Link</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
          <Popup />
        </NavigationMenu.Root>
      </PortalHost>,
    );
    const overview = screen.getByRole("button", { name: "Overview" });
    const handbook = screen.getByRole("button", { name: "Handbook" });
    measureTrigger(overview, 70, 60);
    measureTrigger(handbook, 220, 60);

    await nativePointer(overview, "pointerEnter", { pointerType: "mouse" });
    expect(await screen.findByRole("link", { name: "Overview Link" })).toBeVisible();
    await layoutPositioner(106, 48);
    await waitFor(() => expect(position()).toMatchObject({ left: 57, top: 92 }));

    await nativePointer(overview, "pointerLeave", {
      pointerType: "mouse",
      relatedTarget: handbook,
    });
    await nativePointer(handbook, "pointerEnter", {
      pointerType: "mouse",
      relatedTarget: overview,
    });
    expect(await screen.findByRole("link", { name: "Handbook Link" })).toBeVisible();
    await waitFor(() => expect(position()).toMatchObject({ left: 207, top: 92 }));
  });
});

describe("<NavigationMenu.Root />", () => {
  describe("prop: onValueChange", () => {
    async function expectSizeRetainedOnExternalClose(keepMounted: boolean) {
      const initialWindow = Dimensions.get("window");
      await setWindow({ ...initialWindow, width: 1000, height: 800 });
      try {
        const actionsRef = React.createRef<NavigationMenu.Root.Actions>();
        const { rerender } = await render(
          <ControlledNavigationMenu
            value="item-1"
            keepMounted={keepMounted}
            actionsRef={actionsRef}
          />,
        );
        const trigger = screen.getByTestId("trigger-1");
        measureTrigger(trigger, 420, 400);
        await layoutPositioner(675, 220);
        await waitFor(() => expect(position()).toMatchObject({ left: 122.5, top: 180 }));

        // Request a caller-owned native exit. The controlled value still changes
        // only when the owner supplies the new prop.
        await act(() => actionsRef.current?.close());
        expect(trigger).toBeExpanded();
        await rerender(
          <ControlledNavigationMenu
            value={null}
            keepMounted={keepMounted}
            actionsRef={actionsRef}
          />,
        );
        expect(trigger).toBeCollapsed();
        expect(screen.getByTestId("popup-root")).toHaveProp("data-ending-style", "");
        await layoutPositioner(0, 0);
        expect(position()).toMatchObject({ left: 122.5, top: 180 });

        await act(() => actionsRef.current?.unmount());
        const popup = screen.queryByTestId("popup-root", includeHidden);
        if (keepMounted) expect(popup).not.toBeVisible();
        else expect(popup).toBe(null);
      } finally {
        await setWindow(initialWindow);
      }
    }

    it("preserves popup size when controlled value closes externally", async () => {
      await expectSizeRetainedOnExternalClose(false);
    });

    it("preserves popup size when controlled value closes externally with keepMounted portal", async () => {
      await expectSizeRetainedOnExternalClose(true);
    });

    it("clears activation direction when controlled value closes externally after switching triggers", async () => {
      const { rerender } = await render(<ControlledNavigationMenu value="item-1" />);
      const trigger1 = screen.getByTestId("trigger-1");
      const trigger2 = screen.getByTestId("trigger-2");
      for (const [trigger, x] of [
        [trigger1, 0],
        [trigger2, 120],
      ] as const) {
        Object.defineProperty(nativePublicHost(trigger), "getBoundingClientRect", {
          configurable: true,
          value: () => ({
            x,
            y: 0,
            left: x,
            top: 0,
            right: x + 80,
            bottom: 32,
            width: 80,
            height: 32,
          }),
        });
      }

      await fireEvent.press(trigger2);
      await rerender(<ControlledNavigationMenu value="item-2" />);
      const exitingContent = screen.getByTestId("popup-2");
      expect(exitingContent).toHaveAccessibilityValue({ text: "right" });

      await rerender(<ControlledNavigationMenu value={null} />);
      const retainedContent = screen.getByTestId("popup-2", includeHidden);
      expect(nativePublicHost(retainedContent) === nativePublicHost(exitingContent)).toBe(true);
      expect(exitingContent).not.toBeVisible();
      expect(exitingContent).toHaveAccessibilityValue({ text: "none" });
    });
  });

  describe("prop: side", () => {
    it.each([
      ["left in LTR", "ltr", "left"],
      ["inline-start in LTR", "ltr", "inline-start"],
      ["inline-end in RTL", "rtl", "inline-end"],
    ] as const)(
      "pins the popup to the right edge when side is %s so it grows leftward",
      async (_label, direction, side) => {
        await render(
          <DirectionProvider direction={direction}>
            <PortalHost>
              <NavigationMenu.Root>
                <NavigationMenu.List>
                  <NavigationMenu.Item value="item-1">
                    <NavigationMenu.Trigger testID="trigger-1">Item 1</NavigationMenu.Trigger>
                    <NavigationMenu.Content>
                      <NavigationMenu.Link href="#link-1">Link 1</NavigationMenu.Link>
                    </NavigationMenu.Content>
                  </NavigationMenu.Item>
                </NavigationMenu.List>
                <Popup side={side} />
              </NavigationMenu.Root>
            </PortalHost>
          </DirectionProvider>,
        );

        const trigger = screen.getByTestId("trigger-1");
        measureTrigger(trigger, 220, 60);
        await fireEvent.press(trigger);
        const popup = screen.getByTestId("popup-root");
        await layoutPositioner(100, 48);
        await waitFor(() => expect(position()).toMatchObject({ left: 120, top: 52 }));
        expect(popup).toHaveAccessibilityValue({ text: side });
        await layoutPositioner(150, 48);
        await waitFor(() => expect(position()).toMatchObject({ left: 70, top: 52 }));
        expect(popup).toHaveAccessibilityValue({ text: side });
      },
    );
  });

  describe("nested menus", () => {
    describe("inline nested viewport", () => {
      it("does not animate popup sizing when nested default content mounts during opening", async () => {
        await render(<TestInlineNestedNavigationMenu />);
        const popup = await openInlineMenu();
        await layoutPositioner(250, 120);
        expect(screen.getByTestId("nested-popup-1")).toBeVisible();
        await layoutPositioner(250, 220);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 110 }));
        expect(StyleSheet.flatten(popup.props.style)?.height).toBeUndefined();
        expect(StyleSheet.flatten(popup.props.style)?.width).toBeUndefined();
      });

      it("does not animate popup sizing when kept nested default content first moves into the portal", async () => {
        await render(<TestInlineNestedNavigationMenu keepMountedContent />);
        expect(screen.getByTestId("nested-popup-1", includeHidden)).not.toBeVisible();
        const popup = await openInlineMenu();
        const viewport = screen.getByTestId("inline-nested-viewport");
        const content = screen.getByTestId("nested-popup-1");
        expect(viewport).toContainElement(content);
        expect(content).toBeVisible();
        await layoutPositioner(250, 120);
        expect(StyleSheet.flatten(popup.props.style)?.height).toBeUndefined();
        await layoutPositioner(250, 220);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 110 }));
        expect(StyleSheet.flatten(popup.props.style)?.height).toBeUndefined();
      });

      it("keeps inline mutation resize interruptible when content updates again mid-transition", async () => {
        await render(<TestInlineNestedNavigationMenu dynamic initialContentStage={1} />);
        const popup = await openInlineMenu();
        await layoutPositioner(250, 220);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 110 }));

        await fireEvent.press(screen.getByTestId("insert-content"));
        expect(screen.getByTestId("extra-content-2")).toBeVisible();
        await layoutPositioner(250, 190);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 140 }));
        await layoutPositioner(250, 260);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 70 }));
        expect(StyleSheet.flatten(popup.props.style)?.height).toBeUndefined();
      });

      it("preserves the current size when an interrupted mutation temporarily measures zero", async () => {
        await render(<TestInlineNestedNavigationMenu dynamic initialContentStage={1} />);
        const popup = await openInlineMenu();
        await layoutPositioner(250, 220);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 110 }));

        await fireEvent.press(screen.getByTestId("insert-content"));
        expect(screen.getByTestId("extra-content-2")).toBeVisible();
        await layoutPositioner(0, 0);
        expect(position()).toMatchObject({ left: 65, top: 110 });
        expect(StyleSheet.flatten(popup.props.style)?.height).toBeUndefined();
        expect(StyleSheet.flatten(popup.props.style)?.width).toBeUndefined();
      });

      it("ignores the initial open size reset once a trigger switch has started", async () => {
        const initialWindow = Dimensions.get("window");
        await setWindow({ ...initialWindow, width: 1000, height: 800 });
        try {
          await render(<TestNavigationMenuWithKeepMountedContent initiallyClosed />);
          const product = screen.getByTestId("trigger-product");
          const learn = screen.getByTestId("trigger-learn");
          measureTrigger(product, 380, 540);
          measureTrigger(learn, 540, 540);

          await fireEvent.press(product);
          const deliverOpeningLayout = getLayoutDelivery();
          await deliverOpeningLayout(675, 220);
          await waitFor(() => expect(position()).toMatchObject({ left: 82.5, top: 320 }));
          await fireEvent.press(learn);
          await layoutPositioner(500, 180);
          await waitFor(() => expect(position()).toMatchObject({ left: 330, top: 360 }));
          await deliverOpeningLayout(675, 220);
          expect(position()).toMatchObject({ left: 330, top: 360 });
          expect(
            StyleSheet.flatten(screen.getByTestId("popup-root").props.style)?.width,
          ).toBeUndefined();
        } finally {
          await setWindow(initialWindow);
        }
      });

      it("seeds the popup width from the exiting panel when reopening after hovering a top-level link", async () => {
        const initialWindow = Dimensions.get("window");
        await setWindow({ ...initialWindow, width: 1000, height: 800 });
        try {
          await render(<TestNavigationMenuWithKeepMountedContent initiallyClosed keepHoverExit />);
          const product = screen.getByTestId("trigger-product");
          const learn = screen.getByTestId("trigger-learn");
          const link = screen.getByTestId("top-level-link");
          measureTrigger(product, 380, 540);
          measureTrigger(learn, 540, 540);
          await nativePointer(product, "pointerEnter", { pointerType: "mouse" });
          await waitFor(() => expect(product).toBeExpanded());
          await layoutPositioner(675, 220);
          await waitFor(() => expect(position()).toMatchObject({ left: 82.5, top: 320 }));
          const exitingLayout = getLayoutDelivery();

          await nativePointer(product, "pointerLeave", {
            pointerType: "mouse",
            relatedTarget: link,
          });
          await nativePointer(link, "pointerEnter", { pointerType: "mouse" });
          await waitFor(() => expect(product).toBeCollapsed());
          expect(screen.getByTestId("popup-root")).toHaveProp("data-ending-style", "");
          expect(position()).toMatchObject({ left: 82.5, top: 320 });

          await nativePointer(learn, "pointerEnter", { pointerType: "mouse" });
          await waitFor(() => expect(learn).toBeExpanded());
          await waitFor(() => expect(position()).toMatchObject({ left: 242.5, top: 320 }));
          await layoutPositioner(500, 180);
          await waitFor(() => expect(position()).toMatchObject({ left: 330, top: 360 }));
          await exitingLayout(675, 220);
          expect(position()).toMatchObject({ left: 330, top: 360 });
        } finally {
          await setWindow(initialWindow);
        }
      });

      it("closes on the short exit path after switching content", async () => {
        jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
        try {
          const onOpenChangeComplete = jest.fn<number, [boolean]>(() => performance.now());
          await render(
            <TestNavigationMenuWithKeepMountedContent
              initiallyClosed
              onOpenChangeComplete={onOpenChangeComplete}
            />,
          );
          const product = screen.getByTestId("trigger-product");
          const learn = screen.getByTestId("trigger-learn");
          expect(product).toBeCollapsed();
          expect(learn).toBeCollapsed();
          await fireEvent.press(product);
          expect(product).toBeExpanded();
          expect(screen.getByTestId("product-panel")).toBeVisible();
          await nativeClock.tickAsync(16);

          await fireEvent.press(learn);
          expect(product).toBeCollapsed();
          expect(learn).toBeExpanded();
          expect(screen.getByTestId("learn-panel")).toBeVisible();
          expect(screen.getByTestId("product-panel", includeHidden)).not.toBeVisible();
          await nativeClock.tickAsync(16);
          expect(screen.getByTestId("popup-root")).not.toHaveProp("data-starting-style");
          await nativeBubble(learn, "onFocus", { nativeEvent: {} });
          expect(onOpenChangeComplete).not.toHaveBeenCalled();

          const closeDeadline = 325;
          const longExit = 350;
          const start = performance.now();
          await nativeBubble(learn, "onKeyDown", { key: "Escape", nativeEvent: { key: "Escape" } });
          expect(learn).toBeCollapsed();
          await nativeClock.tickAsync(closeDeadline - 1);
          const popupBeforeDeadline = screen.queryByTestId("popup-root");
          // Observe the deadline and the longer fallback separately from a missing callback.
          await nativeClock.tickAsync(1);
          await nativeClock.tickAsync(longExit - closeDeadline);
          expect(onOpenChangeComplete.mock.calls).toEqual([[false]]);
          expect(onOpenChangeComplete.mock.results[0].value - start).toBeLessThan(closeDeadline);
          expect(popupBeforeDeadline).toBeNull();
        } finally {
          jest.useRealTimers();
        }
      });

      it("does not collapse auto-sized popup to zero on close if measurement temporarily returns 0", async () => {
        const actionsRef = React.createRef<NavigationMenu.Root.Actions>();
        await render(<TestInlineNestedNavigationMenu dynamic actionsRef={actionsRef} />);
        const popup = await openInlineMenu();
        await layoutPositioner(250, 120);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 210 }));

        const trigger = screen.getByTestId("trigger-1");
        await nativeBubble(trigger, "onBlur", {
          nativeEvent: { relatedTarget: nativePublicHost(screen.getByTestId("outside")) },
        });
        expect(trigger).toBeCollapsed();
        expect(popup).toHaveProp("data-ending-style", "");
        await layoutPositioner(0, 0);
        expect(position()).toMatchObject({ left: 65, top: 210 });
        await act(() => actionsRef.current?.unmount());
        expect(screen.queryByTestId("popup-root", includeHidden)).toBe(null);
      });

      it("updates popup sizing when inline nested content is inserted while active", async () => {
        await render(<TestInlineNestedNavigationMenu dynamic />);
        const popup = await openInlineMenu();
        expect(screen.queryByTestId("extra-content")).toBe(null);

        await layoutPositioner(250, 120);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 210 }));
        await fireEvent.press(screen.getByTestId("insert-content"));
        expect(screen.getByTestId("extra-content")).toBeVisible();

        await layoutPositioner(250, 220);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 110 }));
        expect(popup).toBeVisible();
        expect(StyleSheet.flatten(popup.props.style)?.height).toBeUndefined();
      });

      it("updates popup sizing when switching kept inline nested content", async () => {
        await render(<TestInlineNestedNavigationMenu keepMountedContent />);
        const popup = await openInlineMenu();
        const viewport = screen.getByTestId("inline-nested-viewport");
        const previous = screen.getByTestId("nested-popup-1");
        const next = screen.getByTestId("nested-popup-2", includeHidden);
        expect(viewport).toContainElement(previous);
        expect(previous).toBeVisible();
        expect(next).not.toBeVisible();
        await layoutPositioner(250, 220);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 110 }));

        await fireEvent.press(screen.getByTestId("nested-trigger-2"));
        expect(viewport).toContainElement(next);
        expect(next).toBeVisible();
        expect(previous).not.toBeVisible();
        await layoutPositioner(250, 300);
        await waitFor(() => expect(position()).toMatchObject({ left: 65, top: 30 }));
        expect(StyleSheet.flatten(popup.props.style)?.height).toBeUndefined();
      });

      it("updates popup sizing when the window is resized while the popup is open", async () => {
        const initialWindow = Dimensions.get("window");
        await setWindow({ ...initialWindow, width: 1000, height: 800 });
        jest.useFakeTimers();
        try {
          await render(<TestNavigationMenuWithKeepMountedContent />);
          const popup = screen.getByTestId("popup-root");
          const positioner = screen.getByTestId("positioner");
          measureTrigger(screen.getByTestId("trigger-product"), 460, 500);
          await layoutPositioner(675, 220);
          await waitFor(() => expect(position()).toMatchObject({ left: 162.5, top: 280 }));

          await setWindow({ ...initialWindow, width: 760, height: 620 });
          expect(positioner).toHaveProp("data-instant", "");
          await act(async () => jest.advanceTimersByTimeAsync(0));
          expect(positioner).toHaveProp("data-instant", "");
          await layoutPositioner(500, 180);
          await act(async () => jest.advanceTimersByTimeAsync(100));
          expect(positioner).not.toHaveProp("data-instant");
          await waitFor(() => expect(position()).toMatchObject({ left: 250, top: 320 }));
          expect(StyleSheet.flatten(popup.props.style)?.height).toBeUndefined();
        } finally {
          jest.useRealTimers();
          await setWindow(initialWindow);
        }
      });

      it("updates popup sizing immediately when switching to a keepMounted trigger", async () => {
        const initialWindow = Dimensions.get("window");
        await setWindow({ ...initialWindow, width: 1000, height: 800 });
        try {
          await render(<TestNavigationMenuWithKeepMountedContent />);
          const popup = screen.getByTestId("popup-root");
          const product = screen.getByTestId("trigger-product");
          const learn = screen.getByTestId("trigger-learn");
          measureTrigger(product, 380, 540);
          measureTrigger(learn, 540, 540);
          await layoutPositioner(675, 220);
          await waitFor(() => expect(position()).toMatchObject({ left: 82.5, top: 320 }));

          await fireEvent.press(learn);
          expect(screen.getByTestId("learn-panel")).toBeVisible();
          expect(screen.getByTestId("product-panel", includeHidden)).not.toBeVisible();
          await layoutPositioner(500, 180);
          expect(position()).toMatchObject({ left: 330, top: 360 });
          expect(StyleSheet.flatten(popup.props.style)?.height).toBeUndefined();
        } finally {
          await setWindow(initialWindow);
        }
      });
    });
  });
});

describe("initial open", () => {
  it("suppresses the positioner transition for the first frame while initially open", async () => {
    jest.useFakeTimers();
    try {
      await render(
        <PortalHost>
          <NavigationMenu.Root defaultValue="item-1">
            <NavigationMenu.List>
              <NavigationMenu.Item value="item-1">
                <NavigationMenu.Trigger>Item 1</NavigationMenu.Trigger>
                <NavigationMenu.Content>Link 1</NavigationMenu.Content>
              </NavigationMenu.Item>
            </NavigationMenu.List>
            <Popup />
          </NavigationMenu.Root>
        </PortalHost>,
      );

      const positioner = screen.getByTestId("positioner", { includeHiddenElements: true });
      expect(positioner).toHaveProp("data-instant", "");
      await act(async () => jest.advanceTimersByTimeAsync(0));
      expect(positioner).not.toHaveProp("data-instant");
    } finally {
      jest.useRealTimers();
    }
  });
});

describe("native inline NavigationMenu.Positioner", () => {
  it("positions a popup under the Root without a Portal", async () => {
    await render(
      <NavigationMenu.Root defaultValue="test">
        <NavigationMenu.List>
          <NavigationMenu.Item value="test">
            <NavigationMenu.Trigger testID="inline-trigger">Inline</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#inline">Inline link</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Positioner testID="positioner" align="start">
          <NavigationMenu.Popup testID="inline-popup">
            <NavigationMenu.Viewport />
          </NavigationMenu.Popup>
        </NavigationMenu.Positioner>
      </NavigationMenu.Root>,
    );
    measureTrigger(screen.getByTestId("inline-trigger"), 100, 60);
    await layoutPositioner(110, 48);
    await waitFor(() => expect(position()).toMatchObject({ left: 100, top: 92 }));
    expect(screen.getByTestId("inline-popup")).toContainElement(
      screen.getByRole("link", { name: "Inline link" }),
    );
  });
});

describe("<NavigationMenu.Positioner />", () => {
  const window = { width: 320, height: 300, scale: 1, fontScale: 1 };
  let initialWindow: ReturnType<typeof Dimensions.get>;

  beforeEach(async () => {
    initialWindow = Dimensions.get("window");
    await setWindow(window);
  });

  afterEach(async () => {
    await setWindow(initialWindow);
  });

  async function place({
    keyboard = false,
    side = "right",
    collisionBoundary,
  }: Pick<PositionerProps, "side" | "collisionBoundary"> & { keyboard?: boolean } = {}) {
    jest
      .spyOn(Keyboard, "metrics")
      .mockReturnValue(keyboard ? { screenX: 0, screenY: 220, width: 320, height: 80 } : undefined);
    await render(
      <PortalHost>
        <NavigationMenu.Root defaultValue="test">
          <NavigationMenu.List>
            <NavigationMenu.Item value="test">
              <NavigationMenu.Trigger testID="trigger">Product</NavigationMenu.Trigger>
              <NavigationMenu.Content>
                <NavigationMenu.Link href="#product">Product link</NavigationMenu.Link>
              </NavigationMenu.Content>
            </NavigationMenu.Item>
          </NavigationMenu.List>
          <Popup side={side} collisionBoundary={collisionBoundary} />
        </NavigationMenu.Root>
      </PortalHost>,
    );
    measureTrigger(screen.getByTestId("trigger"), 70, 190);
    await layoutPositioner(100, 60);
  }

  it("uses the layout viewport", async () => {
    const positioning = jest.spyOn(nativePositioning, "useNativeAnchoredLayout");
    const pinned = await render(
      <PortalHost>
        <NavigationMenu.Root value="test">
          <NavigationMenu.Portal>
            <NavigationMenu.Positioner />
          </NavigationMenu.Portal>
        </NavigationMenu.Root>
      </PortalHost>,
    );
    expect(positioning.mock.lastCall?.[0].shift).toEqual({ rootBoundary: "layoutViewport" });
    await pinned.unmount();
    await place({ keyboard: true });

    // The trigger center is at 206. Shifting at the keyboard edge would move the top to 155.
    await waitFor(() => expect(position()).toMatchObject({ left: 150, top: 176 }));
    expect(screen.getByTestId("popup-root")).toHaveProp("accessibilityValue", { text: "right" });
    expect(screen.getByRole("link", { name: "Product link" })).toBeOnTheScreen();
  });

  it("centers the popup when no keyboard occludes the window", async () => {
    await place();

    await waitFor(() => expect(position()).toMatchObject({ left: 150, top: 176 }));
  });

  it("clips the layout-viewport shift to the caller's collision boundary", async () => {
    await place({
      keyboard: true,
      collisionBoundary: { x: 0, y: 0, width: 320, height: 210 },
    });

    await waitFor(() => expect(position()).toMatchObject({ left: 150, top: 145 }));
  });

  it("still flips a bottom popup above the keyboard", async () => {
    await place({ keyboard: true, side: "bottom" });

    await waitFor(() => expect(position()).toMatchObject({ left: 60, top: 130 }));
    expect(screen.getByTestId("popup-root")).toHaveProp("accessibilityValue", { text: "top" });
  });
});
