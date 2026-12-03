import * as React from "react";
import { StyleSheet, View } from "react-native";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { nativeBubble, nativePublicHost, renderUnderPortalHost } from "#overlay-fixture";

type Node = ReturnType<typeof screen.getByTestId>;
type Rect = { x: number; y: number; width: number; height: number };
type Point = { clientX: number; clientY: number };

const collisionPadding = { top: 5, bottom: 5, left: 20, right: 20 };

function Branch() {
  return (
    <NavigationMenu.Root>
      <NavigationMenu.List>
        <NavigationMenu.Item value="product">
          <NavigationMenu.Trigger testID="trigger-product">Product</NavigationMenu.Trigger>
          <NavigationMenu.Content testID="content-product">
            <NavigationMenu.Root defaultValue="developers" orientation="vertical">
              <NavigationMenu.List>
                <NavigationMenu.Item value="developers">
                  <NavigationMenu.Trigger>Developers</NavigationMenu.Trigger>
                  <NavigationMenu.Content testID="content-developers">
                    <NavigationMenu.Link href="#quick-start">Quick start</NavigationMenu.Link>
                    <NavigationMenu.Link href="#accessibility">Accessibility</NavigationMenu.Link>
                    <NavigationMenu.Root testID="root-composition">
                      <View style={{ flexDirection: "row" }}>
                        <NavigationMenu.List>
                          <NavigationMenu.Item value="composition">
                            <NavigationMenu.Trigger testID="trigger-composition">
                              Composition
                            </NavigationMenu.Trigger>
                            <NavigationMenu.Content testID="content-composition">
                              <NavigationMenu.Link href="#composition-handbook">
                                Composition handbook
                              </NavigationMenu.Link>
                              <NavigationMenu.Link href="#navigation-menu-docs">
                                Navigation Menu docs
                              </NavigationMenu.Link>
                            </NavigationMenu.Content>
                          </NavigationMenu.Item>
                        </NavigationMenu.List>
                        <View testID="composition-gap" style={{ width: 10 }} />
                      </View>
                      <NavigationMenu.Portal>
                        <NavigationMenu.Positioner
                          testID="positioner-composition"
                          side="right"
                          sideOffset={10}
                          collisionPadding={collisionPadding}
                        >
                          <NavigationMenu.Popup>
                            <NavigationMenu.Viewport testID="viewport-composition" />
                          </NavigationMenu.Popup>
                        </NavigationMenu.Positioner>
                      </NavigationMenu.Portal>
                    </NavigationMenu.Root>
                  </NavigationMenu.Content>
                </NavigationMenu.Item>
                <NavigationMenu.Item value="systems">
                  <NavigationMenu.Trigger>Design systems</NavigationMenu.Trigger>
                  <NavigationMenu.Content>Sibling panel</NavigationMenu.Content>
                </NavigationMenu.Item>
              </NavigationMenu.List>
              <NavigationMenu.Viewport testID="viewport-inline" />
            </NavigationMenu.Root>
          </NavigationMenu.Content>
        </NavigationMenu.Item>
      </NavigationMenu.List>
      <NavigationMenu.Portal>
        <NavigationMenu.Positioner
          testID="positioner-product"
          align="start"
          sideOffset={10}
          collisionPadding={collisionPadding}
        >
          <NavigationMenu.Popup>
            <NavigationMenu.Viewport testID="viewport-product" />
          </NavigationMenu.Popup>
        </NavigationMenu.Positioner>
      </NavigationMenu.Portal>
    </NavigationMenu.Root>
  );
}

function windowRect(node: Node, read: () => Rect) {
  const host = nativePublicHost(node);
  Object.defineProperties(host, {
    getBoundingClientRect: {
      configurable: true,
      value() {
        const { x, y, width, height } = read();
        return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height };
      },
    },
    measureInWindow: {
      configurable: true,
      value(receive: Parameters<typeof host.measureInWindow>[0]) {
        const { x, y, width, height } = read();
        receive(x, y, width, height);
      },
    },
  });
}

async function layoutPositioner(id: string, width: number, height: number) {
  const node = screen.getByTestId(id);
  await fireEvent.layout(node, { x: 0, y: 0, width, height });
  const style = StyleSheet.flatten(node.props.style);
  expect(typeof style.left).toBe("number");
  expect(typeof style.top).toBe("number");
  const box = { x: Number(style.left), y: Number(style.top), width, height };
  windowRect(node, () => box);
  return box;
}

function tick(ms: number) {
  return act(async () => jest.advanceTimersByTimeAsync(ms));
}

function move(node: Node, point: Point) {
  return nativeBubble(node, "onPointerMove", { nativeEvent: { pointerType: "mouse", ...point } });
}

function boundary(node: Node, phase: "Enter" | "Leave", point: Point) {
  const host = nativePublicHost(node);
  return act(() =>
    node.props[`onPointer${phase}`]({
      target: host,
      currentTarget: host,
      nativeEvent: { pointerType: "mouse", ...point },
    }),
  );
}

describe("e2e", () => {
  describe("<NavigationMenu />", () => {
    it("keeps the inline branch open while moving across the submenu gap into the popup", async () => {
      jest.useFakeTimers();
      try {
        await renderUnderPortalHost(<Branch />);
        const product = screen.getByTestId("trigger-product");
        windowRect(product, () => ({ x: 40, y: 40, width: 90, height: 40 }));
        await boundary(product, "Enter", { clientX: 85, clientY: 60 });
        await tick(50);
        expect(screen.getByTestId("content-product")).toBeVisible();
        expect(screen.getByTestId("content-developers")).toBeVisible();
        expect(screen.queryByTestId("content-composition")).toBeNull();

        const parent = await layoutPositioner("positioner-product", 300, 250);
        const composition = screen.getByTestId("trigger-composition");
        const triggerBox = { x: parent.x + 35, y: parent.y + 65, width: 96, height: 40 };
        windowRect(composition, () => triggerBox);
        const center = {
          clientX: triggerBox.x + triggerBox.width / 2,
          clientY: triggerBox.y + triggerBox.height / 2,
        };
        await boundary(product, "Leave", center);
        await boundary(screen.getByTestId("viewport-product"), "Enter", center);
        await boundary(screen.getByTestId("viewport-inline"), "Enter", center);
        await boundary(composition, "Enter", center);
        await move(composition, center);
        await tick(50);

        const popup = screen.getByTestId("content-composition");
        expect(popup).toBeVisible();
        const positionerBox = await layoutPositioner("positioner-composition", 120, 96);
        const right = triggerBox.x + triggerBox.width;
        expect(positionerBox.x).toBe(right + 10);

        const from = { clientX: right - 2, clientY: center.clientY };
        const to = {
          clientX: positionerBox.x + 8,
          clientY: positionerBox.y + positionerBox.height / 2,
        };
        await move(composition, from);
        let target = composition;
        let gapTime = 0;
        const gap = screen.getByTestId("composition-gap");
        const viewport = screen.getByTestId("viewport-composition");

        // The upstream replay interpolates 24 times. Space samples far enough apart to
        // exceed the 50 ms close delay while the pointer is in the gap.
        for (let sample = 1; sample <= 24; sample += 1) {
          const point = {
            clientX: from.clientX + ((to.clientX - from.clientX) * sample) / 24,
            clientY: from.clientY + ((to.clientY - from.clientY) * sample) / 24,
          };
          if (target === composition && point.clientX > right) {
            await boundary(composition, "Leave", point);
            target = gap;
          }
          if (target === gap && point.clientX >= positionerBox.x) {
            await boundary(viewport, "Enter", point);
            target = viewport;
          }
          await move(target, point);
          expect(popup).toBeVisible();
          await tick(5);
          if (target === gap) gapTime += 5;
        }

        expect(target).toBe(viewport);
        expect(gapTime).toBeGreaterThan(50);
        await tick(100);
        expect(screen.getByTestId("content-product")).toBeVisible();
        expect(screen.getByTestId("content-developers")).toBeVisible();
        expect(popup).toBeVisible();

        // A leave without a landing or continued corridor motion still closes.
        await boundary(viewport, "Leave", { clientX: to.clientX, clientY: positionerBox.y - 1 });
        await tick(100);
        expect(screen.queryByTestId("content-composition")).toBeNull();
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
