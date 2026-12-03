import * as React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { PortalHost } from "@rnbase-ui/react/host";
import { PreviewCard } from "@rnbase-ui/react/preview-card";
import { nativePublicHost } from "#overlay-fixture";

type Point = readonly [x: number, y: number];
type Host = React.ComponentRef<typeof View>;
type Target = ReturnType<typeof screen.getByTestId>;
type Placement = "top" | "bottom" | "left" | "right";

const origin = [160, 220] as const;
const noCollision = { side: "none", align: "none" } as const;
// Pinned safePolygon placements and points, translated into the renderer's positive window.
const scenarios = {
  top: { floating: [0, -120], leave: [50, 0], trough: [50, -10], away: [50, 150] },
  bottom: { floating: [0, 120], leave: [50, 100], trough: [50, 110], away: [50, -50] },
  left: { floating: [-120, 0], leave: [0, 50], trough: [-10, 50], away: [150, 50] },
  right: { floating: [120, 0], leave: [100, 50], trough: [110, 50], away: [-50, 50] },
} satisfies Record<Placement, Record<"floating" | "leave" | "trough" | "away", Point>>;

// The upstream fixture explicitly inserts an intermediary that has no positioning context.
// Exercise the same shipped registry through its native React provider.
const { PopupTreeNode, usePopupNodeId } = jest.requireActual<{
  PopupTreeNode: React.ComponentType<{ id?: string; children: React.ReactNode }>;
  usePopupNodeId: () => string | undefined;
}>("../../../../../../npm/@rnbase-ui/react/dist/native/utils/popups/tree/PopupTree.js");

function ContextlessNode({ children }: { children: React.ReactNode }) {
  const id = usePopupNodeId();
  return <PopupTreeNode id={id}>{children}</PopupTreeNode>;
}

function measure(node: Host | null) {
  if (node) {
    Object.defineProperty(node, "measureInWindow", {
      configurable: true,
      value: (publish: (x: number, y: number, w: number, h: number) => void) =>
        publish(...origin, 100, 100),
    });
  }
}

function ChildCard() {
  return (
    <PreviewCard.Root>
      <PreviewCard.Trigger ref={measure} delay={0} closeDelay={0} testID="child-trigger">
        Child trigger
      </PreviewCard.Trigger>
      <PreviewCard.Portal keepMounted>
        <PreviewCard.Positioner disableAnchorTracking>
          <PreviewCard.Popup testID="child-popup">Child content</PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}

async function scene(placement: Placement, child?: "direct" | "contextless") {
  const changes = jest.fn();
  const outsideMovement = jest.fn();
  await render(
    <PortalHost>
      <Pressable testID="outside" onPointerMove={outsideMovement} />
      <PreviewCard.Root onOpenChange={changes}>
        <PreviewCard.Trigger ref={measure} delay={0} closeDelay={0} testID="trigger">
          Trigger
        </PreviewCard.Trigger>
        <PreviewCard.Portal>
          <PreviewCard.Positioner
            testID="positioner"
            side={placement}
            sideOffset={20}
            collisionAvoidance={noCollision}
            disableAnchorTracking
          >
            <PreviewCard.Popup testID="popup">
              Card content
              {child === "direct" && <ChildCard />}
              {child === "contextless" && (
                <ContextlessNode>
                  <ChildCard />
                </ContextlessNode>
              )}
            </PreviewCard.Popup>
          </PreviewCard.Positioner>
        </PreviewCard.Portal>
      </PreviewCard.Root>
    </PortalHost>,
  );
  const result = {
    trigger: screen.getByTestId("trigger"),
    outside: screen.getByTestId("outside"),
    changes,
    outsideMovement,
  };
  await pointer(result.trigger, "pointerEnter", [50, 50]);
  await place(placement);
  expect(result.changes).toHaveBeenCalledTimes(1);
  return result;
}

async function place(placement: Placement) {
  const positioner = screen.getByTestId("positioner");
  await fireEvent.layout(positioner, { x: 0, y: 0, width: 100, height: 100 });
  const [x, y] = scenarios[placement].floating;
  await waitFor(() => {
    const style = StyleSheet.flatten(positioner.props.style);
    expect([style.left, style.top]).toEqual([origin[0] + x, origin[1] + y]);
  });
}

async function pointer(
  target: Target,
  event: "pointerEnter" | "pointerLeave" | "pointerMove",
  point: Point,
  relatedTarget?: Target,
) {
  const x = origin[0] + point[0];
  const y = origin[1] + point[1];
  await fireEvent(target, event, {
    nativeEvent: {
      type: event.toLowerCase(),
      pointerType: "mouse",
      relatedTarget: relatedTarget ? nativePublicHost(relatedTarget) : null,
      pageX: x,
      pageY: y,
      clientX: x,
      clientY: y,
    },
  });
}

const card = () => screen.getByTestId("popup");

async function tick(ms: number) {
  await act(() => {
    jest.advanceTimersByTime(ms);
  });
}

async function escape(target: Target) {
  await fireEvent(target, "keyDown", {
    key: "Escape",
    nativeEvent: { key: "Escape" },
    preventDefault() {},
    stopPropagation() {},
  });
  await tick(1);
}

describe("Preview Card native hover intent", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each(["top", "bottom", "left", "right"] as const)(
    "hands off through the trough on %s placement within the native grace period",
    async (placement) => {
      const fixture = await scene(placement);
      const { leave, trough, floating } = scenarios[placement];
      await pointer(fixture.trigger, "pointerLeave", leave);
      await pointer(fixture.outside, "pointerMove", trough);
      expect(fixture.outsideMovement).toHaveBeenCalledTimes(1);
      await tick(39);
      expect(card()).toHaveProp("data-open", "");
      await pointer(card(), "pointerEnter", [floating[0] + 50, floating[1] + 50]);
      await tick(50);
      expect(card()).toHaveProp("data-open", "");
      expect(fixture.changes).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["top", "bottom", "left", "right"] as const)(
    "waits for the native timeout when moving away on %s placement",
    async (placement) => {
      const fixture = await scene(placement);
      const { leave, away } = scenarios[placement];
      await pointer(fixture.trigger, "pointerLeave", leave);
      await pointer(fixture.outside, "pointerMove", away);
      expect(fixture.outsideMovement).toHaveBeenCalledTimes(1);
      expect(card()).toHaveProp("data-open", "");
      await tick(39);
      expect(fixture.changes).toHaveBeenCalledTimes(1);
      await tick(1);
      expect(fixture.changes).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "trigger-hover" }),
      );
      expect(screen.queryByTestId("popup")).toBeNull();
    },
  );

  it("resets handoff timing for a later hover gesture", async () => {
    const fixture = await scene("right");
    const { leave, trough, away } = scenarios.right;
    await pointer(fixture.trigger, "pointerLeave", leave);
    await pointer(card(), "pointerEnter", [130, 50]);
    await tick(50);
    expect(card()).toHaveProp("data-open", "");
    await pointer(card(), "pointerLeave", away);
    await tick(1);
    expect(screen.queryByTestId("popup")).toBeNull();
    await pointer(fixture.trigger, "pointerEnter", [50, 50]);
    await place("right");
    await pointer(fixture.trigger, "pointerLeave", leave);
    await pointer(fixture.outside, "pointerMove", trough);
    await tick(39);
    expect(card()).toHaveProp("data-open", "");
    await pointer(card(), "pointerEnter", [130, 50]);
    await tick(50);
    expect(card()).toHaveProp("data-open", "");
    expect(fixture.changes).toHaveBeenCalledTimes(3);
  });

  it.each(["direct", "contextless"] as const)(
    "holds a %s open descendant after the pointer enters its native host",
    async (type) => {
      const fixture = await scene("right", type);
      const childTrigger = screen.getByTestId("child-trigger");
      await pointer(childTrigger, "pointerEnter", [2, 0]);
      const child = screen.getByTestId("child-popup");
      expect(child).toHaveProp("data-open", "");
      // The contextless case receives no related target, only the next host's enter event.
      await pointer(card(), "pointerLeave", [2, 0], type === "direct" ? child : undefined);
      await pointer(child, "pointerEnter", [3, -1]);
      await tick(50);
      expect(card()).toHaveProp("data-open", "");
      expect(fixture.changes).toHaveBeenCalledTimes(1);
      await pointer(child, "pointerLeave", [3, -1]);
      await tick(1);
      expect(screen.queryByTestId("child-popup")).toBeNull();
      expect(screen.queryByTestId("popup")).toBeNull();
    },
  );

  it("closes after the hover timeout with a kept-mounted closed descendant", async () => {
    const fixture = await scene("right", "direct");
    expect(screen.getByTestId("child-popup", { includeHiddenElements: true })).not.toBeVisible();
    await pointer(fixture.trigger, "pointerLeave", [2, 0]);
    await pointer(fixture.outside, "pointerMove", [3, -1]);
    await tick(39);
    expect(fixture.changes).toHaveBeenCalledTimes(1);
    await tick(11);
    expect(fixture.changes).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId("popup")).toBeNull();
  });

  it("does not infer a descendant target from unrelated coordinates alone", async () => {
    const fixture = await scene("right", "direct");
    await pointer(screen.getByTestId("child-trigger"), "pointerEnter", [2, 0]);
    expect(screen.getByTestId("child-popup")).toHaveProp("data-open", "");
    await pointer(card(), "pointerLeave", [2, 0]);
    await pointer(fixture.outside, "pointerMove", [3, -1]);
    await tick(50);
    expect(fixture.changes).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "trigger-hover" }),
    );
    expect(screen.queryByTestId("popup")).toBeNull();
  });

  it("routes Escape to the open child before the parent across a contextless node", async () => {
    await scene("right", "contextless");
    await pointer(screen.getByTestId("child-trigger"), "pointerEnter", [2, 0]);
    const child = screen.getByTestId("child-popup");
    expect(child).toHaveProp("data-open", "");
    await escape(child);
    expect(screen.getByTestId("child-popup", { includeHiddenElements: true })).not.toBeVisible();
    expect(card()).toHaveProp("data-open", "");
    await escape(card());
    expect(screen.queryByTestId("popup")).toBeNull();
  });

  it("lets Escape dismiss a parent with a kept-mounted closed child", async () => {
    await scene("right", "direct");
    expect(screen.getByTestId("child-popup", { includeHiddenElements: true })).not.toBeVisible();
    await escape(card());
    expect(screen.queryByTestId("popup")).toBeNull();
  });
});
