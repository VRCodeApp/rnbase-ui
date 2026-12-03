import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { PortalHost } from "@rnbase-ui/react/host";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { View } from "react-native";
import { nativeBubble, nativePointer, nativePublicHost } from "#overlay-fixture";

type Node = ReturnType<typeof screen.getByTestId>;
type Rect = { x: number; y: number; width: number; height: number };
type Point = { clientX: number; clientY: number };

function TestActiveItemDropsTrigger({
  registerNavigate,
  onValueChange,
  onOutsidePress,
}: {
  registerNavigate: (navigate: () => void) => void;
  onValueChange?: NavigationMenu.Root.Props["onValueChange"];
  onOutsidePress?: () => void;
}) {
  const [value, setValue] = React.useState<string | null>(null);
  const [aIsActive, setAIsActive] = React.useState(false);

  React.useEffect(() => {
    registerNavigate(() => {
      setValue(null);
      setAIsActive(true);
    });
  }, [registerNavigate]);

  return (
    <PortalHost>
      {onOutsidePress && <Button onClick={onOutsidePress}>Outside</Button>}
      <NavigationMenu.Root<string>
        value={value}
        onValueChange={(next, details) => {
          onValueChange?.(next, details);
          setValue(next);
        }}
      >
        <NavigationMenu.List
          testID="list"
          render={onOutsidePress ? <View pointerEvents="box-none" /> : undefined}
        >
          <NavigationMenu.Item value="a">
            {aIsActive ? (
              <NavigationMenu.Link href="#a">A active</NavigationMenu.Link>
            ) : (
              <>
                <NavigationMenu.Trigger>A</NavigationMenu.Trigger>
                <NavigationMenu.Content>
                  <NavigationMenu.Link href="#a">A link</NavigationMenu.Link>
                </NavigationMenu.Content>
              </>
            )}
          </NavigationMenu.Item>
          <NavigationMenu.Item value="b">
            <NavigationMenu.Trigger>B</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Link href="#b">B link</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal keepMounted>
          <NavigationMenu.Positioner testID="top-level-positioner">
            <NavigationMenu.Popup>
              <NavigationMenu.Viewport />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    </PortalHost>
  );
}

function hover(id: string, inside = true) {
  return nativePointer(
    screen.getByRole("button", { name: id }),
    inside ? "pointerEnter" : "pointerLeave",
    {
      pointerType: "mouse",
    },
  );
}

function rect(node: Node, { x, y, width, height }: Rect) {
  Object.defineProperty(nativePublicHost(node), "getBoundingClientRect", {
    configurable: true,
    value: () => ({ x, y, width, height, left: x, top: y, right: x + width, bottom: y + height }),
  });
}

function mousePosition(
  node: Node,
  event: "onPointerEnter" | "onPointerLeave" | "onPointerMove",
  point: Point,
) {
  const nativeEvent = { pointerType: "mouse", ...point };
  if (event === "onPointerMove") {
    return nativeBubble(node, event, { nativeEvent });
  }
  const host = nativePublicHost(node);
  return act(() => node.props[event]({ target: host, currentTarget: host, nativeEvent }));
}

function InlineMenu({ nestedDefaultValue = "one" }: { nestedDefaultValue?: string | null }) {
  return (
    <PortalHost>
      <NavigationMenu.Root>
        <NavigationMenu.List>
          <NavigationMenu.Item>
            <NavigationMenu.Trigger>Top</NavigationMenu.Trigger>
            <NavigationMenu.Content>
              <NavigationMenu.Root defaultValue={nestedDefaultValue} testID="inline-root">
                <NavigationMenu.List testID="inline-nested-list">
                  <NavigationMenu.Item value="one">
                    <NavigationMenu.Trigger>Nested Item 1</NavigationMenu.Trigger>
                    <NavigationMenu.Content testID="nested-popup-1">
                      <NavigationMenu.Link href="#one">Nested Link 1</NavigationMenu.Link>
                    </NavigationMenu.Content>
                  </NavigationMenu.Item>
                  <NavigationMenu.Item value="two">
                    <NavigationMenu.Trigger>Nested Item 2</NavigationMenu.Trigger>
                    <NavigationMenu.Content testID="nested-popup-2">
                      <NavigationMenu.Link href="#two">Nested Link 2</NavigationMenu.Link>
                    </NavigationMenu.Content>
                  </NavigationMenu.Item>
                </NavigationMenu.List>
                <NavigationMenu.Viewport testID="inline-nested-viewport" />
              </NavigationMenu.Root>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner>
            <NavigationMenu.Popup>
              <NavigationMenu.Viewport />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    </PortalHost>
  );
}

async function openInlineMenu(nestedDefaultValue?: string | null) {
  await render(<InlineMenu nestedDefaultValue={nestedDefaultValue} />);
  await hover("Top");
  await tick(50);
  const root = screen.getByTestId("inline-root");
  const trigger = screen.getByRole("button", { name: "Nested Item 1" });
  const viewport = screen.getByTestId("inline-nested-viewport");
  return { root, trigger, viewport };
}

async function tick(ms: number) {
  await act(async () => jest.advanceTimersByTimeAsync(ms));
}

async function openTopLevelMenu(onOutsidePress?: () => void) {
  const onValueChange = jest.fn();
  await render(
    <TestActiveItemDropsTrigger
      registerNavigate={() => {}}
      onValueChange={onValueChange}
      onOutsidePress={onOutsidePress}
    />,
  );
  const trigger = screen.getByRole("button", { name: "A" });
  const sibling = screen.getByRole("button", { name: "B" });
  const positioner = screen.getByTestId("top-level-positioner", { includeHiddenElements: true });
  rect(trigger, { x: 0, y: 40, width: 100, height: 40 });
  rect(sibling, { x: 96, y: 95, width: 76, height: 38 });
  rect(positioner, { x: 180, y: 100, width: 100, height: 100 });
  await hover("A");
  await tick(50);
  expect(trigger).toBeExpanded();
  return { trigger, sibling, positioner, onValueChange };
}

async function crossSibling(trigger: Node, sibling: Node) {
  await mousePosition(trigger, "onPointerLeave", { clientX: 99, clientY: 77 });
  await mousePosition(sibling, "onPointerEnter", { clientX: 125, clientY: 103 });
  await mousePosition(sibling, "onPointerMove", { clientX: 130, clientY: 104 });
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("<NavigationMenu.Trigger />", () => {
  it("releases the pointer-events lock on the list when the open trigger unmounts", async () => {
    let navigate = () => {};
    await render(
      <TestActiveItemDropsTrigger
        registerNavigate={(next) => {
          navigate = next;
        }}
      />,
    );

    await hover("A");
    await tick(50);
    expect(screen.getByRole("link", { name: "A link" })).toBeVisible();
    await act(() => navigate());
    expect(screen.queryByRole("button", { name: "A" })).toBe(null);
    expect(screen.queryByRole("link", { name: "A link" })).toBe(null);

    await hover("B");
    await tick(50);
    expect(screen.getByRole("link", { name: "B link" })).toBeVisible();
  });

  it("releases the pointer-events lock when the pointer sweeps across a trigger without the menu opening", async () => {
    const onValueChange = jest.fn();
    await render(
      <TestActiveItemDropsTrigger registerNavigate={() => {}} onValueChange={onValueChange} />,
    );

    await hover("A");
    await hover("A", false);
    await tick(50);
    expect(screen.queryByRole("link", { name: "A link" })).toBe(null);
    expect(onValueChange).not.toHaveBeenCalled();

    await hover("B");
    await tick(50);
    expect(screen.getByRole("link", { name: "B link" })).toBeVisible();
  });
});

describe("<NavigationMenu.Root />", () => {
  describe("interactions", () => {
    it("blocks pointer events on the list while traversing from a top-level trigger to the popup", async () => {
      const { trigger, sibling, positioner } = await openTopLevelMenu();
      await crossSibling(trigger, sibling);
      await tick(50);
      expect(screen.getByRole("link", { name: "A link" })).toBeVisible();
      expect(sibling).toBeCollapsed();

      await nativePointer(positioner, "pointerEnter", { pointerType: "mouse" });
      await tick(100);
      expect(trigger).toBeExpanded();
      expect(screen.getByRole("link", { name: "A link" })).toBeVisible();
    });

    it("reapplies top-level safePolygon pointer events after returning from the popup and switching triggers", async () => {
      const { trigger, sibling, positioner, onValueChange } = await openTopLevelMenu();
      await crossSibling(trigger, sibling);
      await nativePointer(positioner, "pointerEnter", { pointerType: "mouse" });
      await nativePointer(positioner, "pointerLeave", {
        pointerType: "mouse",
        relatedTarget: trigger,
      });
      await hover("A");

      await crossSibling(trigger, sibling);
      await tick(50);
      expect(trigger).toBeExpanded();
      expect(sibling).toBeCollapsed();
      await nativePointer(positioner, "pointerEnter", { pointerType: "mouse" });
      await nativePointer(positioner, "pointerLeave", {
        pointerType: "mouse",
        relatedTarget: sibling,
      });
      await hover("B");
      await tick(0);

      expect(sibling).toBeExpanded();
      expect(screen.getByRole("link", { name: "B link" })).toBeVisible();
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(["a", "b"]);
    });

    it("clears top-level safePolygon pointer events on trigger pointerdown", async () => {
      const { trigger, sibling } = await openTopLevelMenu();
      await crossSibling(trigger, sibling);
      expect(sibling).toBeCollapsed();

      await nativePointer(sibling, "pointerDown", { pointerType: "mouse" });
      await mousePosition(sibling, "onPointerMove", { clientX: 130, clientY: 104 });
      await tick(0);
      expect(trigger).toBeCollapsed();
      expect(sibling).toBeExpanded();
    });

    it("keeps top-level safePolygon pointer events active when switching directly to a different trigger", async () => {
      const { trigger, sibling, positioner, onValueChange } = await openTopLevelMenu();
      await hover("B");
      await tick(0);
      expect(trigger).toBeCollapsed();
      expect(sibling).toBeExpanded();
      expect(screen.getByRole("link", { name: "B link" })).toBeVisible();

      await mousePosition(sibling, "onPointerLeave", { clientX: 171, clientY: 120 });
      await mousePosition(screen.getByTestId("list"), "onPointerMove", {
        clientX: 176,
        clientY: 124,
      });
      await tick(50);
      expect(sibling).toBeExpanded();
      await nativePointer(positioner, "pointerEnter", { pointerType: "mouse" });
      await tick(100);
      expect(sibling).toBeExpanded();
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(["a", "b"]);
    });

    it("scopes safePolygon pointer events to the document for a custom list element", async () => {
      const onOutsidePress = jest.fn();
      const { trigger, sibling, onValueChange } = await openTopLevelMenu(onOutsidePress);
      const list = screen.getByTestId("list");
      await crossSibling(trigger, sibling);
      await tick(50);
      expect(list).toHaveProp("pointerEvents", "box-none");
      expect(trigger).toBeExpanded();
      expect(sibling).toBeCollapsed();
      await fireEvent.press(screen.getByRole("button", { name: "Outside" }));
      expect(onOutsidePress).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(["a"]);

      await nativePointer(sibling, "pointerDown", { pointerType: "mouse" });
      await mousePosition(sibling, "onPointerMove", { clientX: 130, clientY: 104 });
      await tick(0);
      expect(sibling).toBeExpanded();
      expect(list).toHaveProp("pointerEvents", "box-none");
    });

    it("blocks pointer events on sibling top-level triggers when opened through real hover", async () => {
      const { trigger, sibling, onValueChange } = await openTopLevelMenu();
      await crossSibling(trigger, sibling);
      await tick(50);
      expect(trigger).toBeExpanded();
      expect(sibling).toBeCollapsed();
      expect(screen.getByRole("link", { name: "A link" })).toBeVisible();
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(["a"]);

      await mousePosition(sibling, "onPointerMove", { clientX: 110, clientY: 125 });
      await tick(0);
      expect(trigger).toBeCollapsed();
      expect(sibling).toBeExpanded();
      expect(screen.getByRole("link", { name: "B link" })).toBeVisible();
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(["a", "b"]);
    });
  });

  describe("nested menus", () => {
    describe("inline nested viewport", () => {
      it.each([
        [
          "right",
          { x: 0, y: 0, width: 100, height: 100 },
          { x: 120, y: 0, width: 100, height: 100 },
          { clientX: 100, clientY: 50 },
          { clientX: 110, clientY: 50 },
        ],
        [
          "left",
          { x: 0, y: 0, width: 100, height: 100 },
          { x: -120, y: 0, width: 100, height: 100 },
          { clientX: 0, clientY: 50 },
          { clientX: -10, clientY: 50 },
        ],
        [
          "bottom",
          { x: 0, y: 0, width: 100, height: 100 },
          { x: 0, y: 120, width: 100, height: 100 },
          { clientX: 50, clientY: 100 },
          { clientX: 50, clientY: 110 },
        ],
        [
          "top",
          { x: 0, y: 0, width: 100, height: 100 },
          { x: 0, y: -120, width: 100, height: 100 },
          { clientX: 50, clientY: 0 },
          { clientX: 50, clientY: -10 },
        ],
      ] as const)(
        "keeps an inline submenu open while traversing toward a viewport on the %s",
        async (_placement, triggerRect, viewportRect, leavePoint, traversePoint) => {
          const { root, trigger, viewport } = await openInlineMenu(null);
          rect(trigger, triggerRect);
          rect(viewport, viewportRect);
          await hover("Nested Item 1");
          await tick(50);
          expect(trigger).toBeExpanded();
          await mousePosition(trigger, "onPointerLeave", leavePoint);
          await mousePosition(root, "onPointerMove", traversePoint);
          await tick(50);
          expect(trigger).toBeExpanded();
          expect(screen.getByTestId("nested-popup-1")).toBeVisible();
        },
      );

      it("scopes inline safePolygon pointer events to the submenu list while traversing to the viewport", async () => {
        const { root, trigger, viewport } = await openInlineMenu();
        rect(trigger, { x: 0, y: 40, width: 100, height: 40 });
        rect(viewport, { x: 200, y: 0, width: 300, height: 300 });
        await hover("Nested Item 1");
        await mousePosition(trigger, "onPointerLeave", { clientX: 98, clientY: 60 });
        await mousePosition(root, "onPointerMove", { clientX: 150, clientY: 80 });
        await tick(50);
        expect(trigger).toBeExpanded();
        expect(screen.getByTestId("nested-popup-1")).toBeVisible();

        await nativePointer(viewport, "pointerEnter", { pointerType: "mouse" });
        await tick(100);
        expect(trigger).toBeExpanded();
        expect(screen.getByRole("button", { name: "Top" })).toBeExpanded();
      });

      it("clears inline safePolygon pointer events when the pointer leaves the traversal path", async () => {
        const { root, trigger, viewport } = await openInlineMenu();
        rect(trigger, { x: 0, y: 40, width: 100, height: 40 });
        rect(viewport, { x: 200, y: 0, width: 300, height: 300 });
        await hover("Nested Item 1");
        await mousePosition(trigger, "onPointerLeave", { clientX: 98, clientY: 60 });
        await mousePosition(root, "onPointerMove", { clientX: 150, clientY: 80 });
        await mousePosition(root, "onPointerMove", { clientX: 40, clientY: 220 });
        expect(trigger).toBeExpanded();
        expect(screen.getByTestId("nested-popup-1")).toBeVisible();
        await tick(50);
        expect(trigger).toBeCollapsed();
        expect(screen.queryByTestId("nested-popup-1")).toBe(null);
      });

      it("keeps inline safePolygon pointer events when returning to the original trigger before traversing again", async () => {
        const { root, trigger, viewport } = await openInlineMenu();
        const secondTrigger = screen.getByRole("button", { name: "Nested Item 2" });
        rect(trigger, { x: 0, y: 40, width: 100, height: 40 });
        rect(secondTrigger, { x: 0, y: 100, width: 100, height: 40 });
        rect(viewport, { x: 200, y: 0, width: 300, height: 300 });
        await hover("Nested Item 1");
        await mousePosition(trigger, "onPointerLeave", { clientX: 98, clientY: 60 });
        await mousePosition(root, "onPointerMove", { clientX: 150, clientY: 80 });
        await nativePointer(viewport, "pointerEnter", { pointerType: "mouse" });
        await hover("Nested Item 2");
        await tick(50);
        await hover("Nested Item 1");
        await tick(50);
        await mousePosition(trigger, "onPointerLeave", { clientX: 98, clientY: 60 });
        await mousePosition(root, "onPointerMove", { clientX: 150, clientY: 80 });
        await tick(50);
        expect(trigger).toBeExpanded();
        expect(secondTrigger).toBeCollapsed();
        expect(screen.getByTestId("nested-popup-1")).toBeVisible();
        expect(screen.queryByTestId("nested-popup-2")).toBe(null);
      });
    });
  });
});

describe("native hover request ownership", () => {
  it("cancels an unopened trigger's request when the trigger unmounts", async () => {
    let navigate = () => {};
    const onValueChange = jest.fn();
    await render(
      <TestActiveItemDropsTrigger
        registerNavigate={(next) => {
          navigate = next;
        }}
        onValueChange={onValueChange}
      />,
    );

    await hover("A");
    await act(() => navigate());
    await tick(50);
    expect(onValueChange).not.toHaveBeenCalled();

    await hover("B");
    await tick(50);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(["b"]);
    expect(screen.getByRole("link", { name: "B link" })).toBeVisible();
  });
});
