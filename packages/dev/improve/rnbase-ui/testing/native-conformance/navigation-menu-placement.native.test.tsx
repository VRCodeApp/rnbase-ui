import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { PortalHost } from "@rnbase-ui/react/host";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { DeviceEventEmitter, Dimensions, StyleSheet, View } from "react-native";
import { nativePointer, nativePublicHost } from "#overlay-fixture";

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

function Popup({ side, keepMounted }: Pick<PositionerProps, "side"> & { keepMounted?: boolean }) {
  return (
    <NavigationMenu.Portal keepMounted={keepMounted}>
      <NavigationMenu.Positioner side={side} testID="positioner">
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

function ControlledNavigationMenu({ value }: { value: string | null }) {
  return (
    <PortalHost>
      <NavigationMenu.Root value={value}>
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
        <Popup keepMounted />
      </NavigationMenu.Root>
    </PortalHost>
  );
}

function TestInlineNestedNavigationMenu({
  keepMountedContent = false,
  dynamic = false,
}: {
  keepMountedContent?: boolean;
  dynamic?: boolean;
}) {
  const [inserted, setInserted] = React.useState(false);
  return (
    <PortalHost>
      <NavigationMenu.Root>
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
                          <Button testID="insert-content" onClick={() => setInserted(true)}>
                            Insert content
                          </Button>
                          {inserted && (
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

function TestNavigationMenuWithKeepMountedContent() {
  return (
    <PortalHost>
      <NavigationMenu.Root defaultValue="item-1">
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
