import * as React from "react";
import { dirname, join } from "node:path";
import { Dimensions, Keyboard, StyleSheet, Text, View } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ContextMenu } from "@rnbase-ui/react/context-menu";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  useAnchorPositioning,
  useFloatingRootStore,
  type UseAnchorPositioningParameters,
} from "@rnbase-ui/react/internals/useAnchorPositioning";
import type { Middleware, MiddlewareState, SideObject } from "@floating-ui/core";

const floatingCore: typeof import("@floating-ui/core") = require("@floating-ui/core");

const { hide }: { hide: Middleware } = require(
  join(
    dirname(require.resolve("@rnbase-ui/react/package.json")),
    "dist/native/utils/popups/positioning/hideMiddleware.js",
  ),
);

const boundary = { x: 0, y: 0, width: 320, height: 300 };
const origin = { x: 0, y: 0, width: 0, height: 0 };
const reference = { x: 1, y: 2, width: 10, height: 20 };

function measuredAnchor(x: number, y: number, width: number, height: number) {
  return {
    measureInWindow: (receive: (x: number, y: number, w: number, h: number) => void) =>
      receive(x, y, width, height),
  };
}

const lowerAnchor = measuredAnchor(100, 250, 20, 20);
const centeredAnchor = measuredAnchor(100, 100, 40, 20);
const outsideAnchor = measuredAnchor(100, -1000, 40, 20);
const edgeAnchor = measuredAnchor(-35, 100, 40, 20);

type PositionerProps = Pick<
  UseAnchorPositioningParameters,
  | "side"
  | "align"
  | "lazyFlip"
  | "anchor"
  | "collisionBoundary"
  | "collisionPadding"
  | "collisionAvoidance"
  | "shift"
> & {
  arrow?: boolean;
  mounted?: boolean;
  keepFloatingMounted?: boolean;
};

function Positioner({
  side,
  align,
  lazyFlip,
  anchor = lowerAnchor,
  collisionBoundary = boundary,
  collisionPadding = 5,
  collisionAvoidance = { fallbackAxisSide: "none" },
  shift,
  arrow,
  mounted = true,
  keepFloatingMounted = true,
}: PositionerProps) {
  const interactionStore = useFloatingRootStore({});
  const result = useAnchorPositioning({
    anchor,
    side,
    align,
    mounted,
    interactionStore,
    lazyFlip,
    positionMethod: "fixed",
    collisionBoundary,
    collisionPadding,
    disableAnchorTracking: true,
    collisionAvoidance,
    shift,
  });
  const { refs } = result;
  const registerFloating = React.useCallback(
    (host: React.ComponentRef<typeof View> | null) => refs.setFloating(host),
    [refs],
  );
  const arrowRef = result.arrowRef;
  const registerArrow = React.useCallback(
    (host: React.ComponentRef<typeof View> | null) => {
      if (host)
        Object.defineProperty(host, "measureInWindow", {
          configurable: true,
          value: measuredAnchor(0, 0, 10, 5).measureInWindow,
        });
      arrowRef(host);
    },
    [arrowRef],
  );
  return (
    <View>
      {(mounted || keepFloatingMounted) && (
        <View
          testID="floating"
          ref={registerFloating}
          onLayout={(event) => result.onLayout(event)}
          style={result.positionerStyles}
        >
          {arrow && <View testID="arrow" ref={registerArrow} style={result.arrowStyles} />}
        </View>
      )}
      <Text>{result.isPositioned ? result.side + "/" + result.align : "pending"}</Text>
      <Text testID="anchor-visibility">{result.anchorHidden ? "hidden" : "visible"}</Text>
    </View>
  );
}

function position(id = "floating") {
  return StyleSheet.flatten(screen.getByTestId(id).props.style);
}

async function resize(width: number, height: number, id = "floating") {
  await fireEvent.layout(screen.getByTestId(id), { x: 0, y: 0, width, height });
}

const unshifted = { side: "none", align: "none" } as const;
const measuredOrigin = {
  side: "bottom",
  align: "center",
  collisionBoundary: origin,
  collisionPadding: -1,
  collisionAvoidance: unshifted,
} as const;
const anchorVisibility = () => screen.getByTestId("anchor-visibility");

function middlewareState(rect: typeof reference, overflow: SideObject) {
  const floating = { x: 0, y: 0, width: 5, height: 5 };
  const detectOverflow = jest.fn(async () => overflow);
  const state: MiddlewareState = {
    x: 0,
    y: 0,
    initialPlacement: "bottom",
    placement: "bottom",
    strategy: "absolute",
    middlewareData: {},
    elements: {
      reference: measuredAnchor(rect.x, rect.y, rect.width, rect.height),
      floating: measuredAnchor(0, 0, 5, 5),
    },
    rects: { reference: rect, floating },
    platform: {
      detectOverflow,
      getElementRects: jest.fn(async () => ({ reference: rect, floating })),
      getClippingRect: jest.fn(async () => rect),
      getDimensions: jest.fn(async () => ({ width: 5, height: 5 })),
    },
  };
  return { state, detectOverflow };
}

describe("hideMiddleware", () => {
  it.each([
    [{ top: 19, right: 9, bottom: 19, left: 9 }, false],
    [{ top: 20, right: 9, bottom: 19, left: 9 }, true],
    [{ top: 19, right: 10, bottom: 19, left: 9 }, true],
    [{ top: 19, right: 9, bottom: 20, left: 9 }, true],
    [{ top: 19, right: 9, bottom: 19, left: 10 }, true],
  ] as const)(
    "matches Floating UI hide() for reference overflow %#",
    async (overflow, expected) => {
      const { state, detectOverflow } = middlewareState(reference, overflow);
      const floatingResult = await floatingCore.hide().fn(state);
      const result = await hide.fn(state);
      expect(result.data?.referenceHidden).toBe(floatingResult.data?.referenceHidden);
      expect(result.data?.referenceHidden).toBe(expected);
      expect(detectOverflow).toHaveBeenCalledTimes(2);
      expect(detectOverflow).toHaveBeenNthCalledWith(1, state, { elementContext: "reference" });
      expect(detectOverflow).toHaveBeenNthCalledWith(2, state, { elementContext: "reference" });

      await render(
        <Positioner
          side="bottom"
          align="center"
          anchor={measuredAnchor(reference.x, reference.y, reference.width, reference.height)}
          collisionBoundary={reference}
          collisionPadding={overflow}
          collisionAvoidance={unshifted}
        />,
      );
      // The clipping rectangle matches the reference, so padding is the exact overflow vector.
      await resize(5, 5);
      expect(await screen.findByText("bottom/center")).toBeOnTheScreen();
      expect(anchorVisibility()).toHaveTextContent(expected ? "hidden" : "visible");
    },
  );

  it("treats an all-zero reference rect as hidden", async () => {
    const { state } = middlewareState(origin, { top: -1, right: -1, bottom: -1, left: -1 });
    expect((await floatingCore.hide().fn(state)).data?.referenceHidden).toBe(false);
    expect((await hide.fn(state)).data?.referenceHidden).toBe(true);

    let rect = reference;
    const anchor = {
      measureInWindow: (receive: (x: number, y: number, w: number, h: number) => void) =>
        receive(rect.x, rect.y, rect.width, rect.height),
    };
    const { rerender } = await render(
      <Positioner {...measuredOrigin} anchor={anchor} collisionBoundary={boundary} />,
    );
    await resize(5, 5);
    expect(await screen.findByText("bottom/center")).toBeOnTheScreen();
    expect(anchorVisibility()).toHaveTextContent("visible");

    // With an empty clipping rect at the origin and padding -1, each overflow is -1.
    rect = origin;
    await rerender(<Positioner {...measuredOrigin} anchor={anchor} />);
    await resize(5, 5);
    await waitFor(() => expect(anchorVisibility()).toHaveTextContent("hidden"));
    await rerender(
      <Positioner {...measuredOrigin} anchor={{ getBoundingClientRect: () => origin }} />,
    );
    await waitFor(() => {
      expect(anchorVisibility()).toHaveTextContent("visible");
      expect(position()).toMatchObject({ left: -2.5, top: 0 });
    });
    expect(screen.getByText("bottom/center")).toBeOnTheScreen();
  });
});

describe("native point anchors", () => {
  it("keeps a ContextMenu secondary press at the window origin anchored", async () => {
    const onOpenChange = jest.fn();
    await render(
      <PortalHost>
        <ContextMenu.Root onOpenChange={onOpenChange}>
          <ContextMenu.Trigger testID="surface">Area</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner
              testID="context-positioner"
              side="right"
              align="start"
              sideOffset={0}
              alignOffset={0}
              collisionPadding={-1}
              collisionAvoidance={unshifted}
            >
              <ContextMenu.Popup>
                <ContextMenu.Item>Action</ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </PortalHost>,
    );
    await fireEvent(screen.getByTestId("surface"), "pointerDown", {
      nativeEvent: { pointerType: "mouse", button: 2, buttons: 2, clientX: 0, clientY: 0 },
      preventDefault() {},
      stopPropagation() {},
    });
    await resize(50, 20, "context-positioner");
    await waitFor(() => {
      const positioner = screen.getByTestId("context-positioner");
      expect(positioner).toHaveStyle({ left: 0, top: 0 });
      expect(positioner).not.toHaveProp("data-anchor-hidden");
    });
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "trigger-press" }),
    );
  });
});

const shiftFixture = {
  side: "right",
  align: "center",
  anchor: measuredAnchor(270, 190, 20, 20),
  collisionAvoidance: { side: "none", align: "shift" },
} as const;

function coverWindowWithKeyboard() {
  jest
    .spyOn(Keyboard, "metrics")
    .mockReturnValue({ screenX: 0, screenY: 210, width: 320, height: 90 });
}

async function expectShiftOptions(shift?: PositionerProps["shift"]) {
  const shiftCalls = jest.spyOn(floatingCore, "shift");
  const { unmount } = await render(
    <Positioner
      anchor={centeredAnchor}
      collisionBoundary="clipping-ancestors"
      side="bottom"
      align="center"
      shift={shift}
    />,
  );
  await resize(70, 40);
  await waitFor(() => expect(shiftCalls).toHaveBeenCalled());
  const { width, height } = Dimensions.get("window");
  expect(shiftCalls.mock.calls[0]?.[0]).toMatchObject({
    rootBoundary:
      shift?.rootBoundary === "layoutViewport" ? { x: 0, y: 0, width, height } : undefined,
    crossAxis: shift?.crossAxis ?? false,
  });
  await unmount();
}

describe("useAnchorPositioning", () => {
  it("uses the visual viewport for shift by default", async () => {
    await expectShiftOptions();
    coverWindowWithKeyboard();
    await render(<Positioner {...shiftFixture} />);
    await resize(70, 40);
    await waitFor(() => expect(position()).toMatchObject({ left: 290, top: 165 }));
    expect(screen.getByText("right/center")).toBeOnTheScreen();
  });

  it.each([
    { shift: { rootBoundary: "layoutViewport" } as const, crossAxis: false, left: 290 },
    {
      shift: { crossAxis: true, rootBoundary: "layoutViewport" } as const,
      crossAxis: true,
      left: 245,
    },
  ])("uses the configured shift options (crossAxis $crossAxis)", async ({ shift, left }) => {
    await expectShiftOptions(shift);
    coverWindowWithKeyboard();
    await render(<Positioner {...shiftFixture} shift={shift} />);
    await resize(70, 40);
    await waitFor(() => expect(position()).toMatchObject({ left, top: 180 }));
    expect(screen.getByText("right/center")).toBeOnTheScreen();
  });

  it("locks a flipped alignment after the popup shrinks", async () => {
    await render(<Positioner side="right" align="start" lazyFlip="placement" />);
    await resize(100, 100);
    expect(await screen.findByText("right/end")).toBeOnTheScreen();
    await resize(100, 10);
    await waitFor(() => expect(position().top + 10).toBeCloseTo(270, 0));
    expect(screen.getByText("right/end")).toBeOnTheScreen();
  });

  it("leaves the alignment free when lazy flipping is side-only", async () => {
    await render(<Positioner side="right" align="start" lazyFlip />);
    await resize(100, 100);
    expect(await screen.findByText("right/end")).toBeOnTheScreen();
    await resize(100, 10);
    expect(await screen.findByText("right/start")).toBeOnTheScreen();
  });

  it("locks a flipped side after the popup shrinks", async () => {
    await render(<Positioner side="bottom" align="center" lazyFlip />);
    await resize(100, 100);
    expect(await screen.findByText("top/center")).toBeOnTheScreen();
    await resize(100, 10);
    await waitFor(() => expect(position().top + 10).toBeCloseTo(250, 0));
    expect(screen.getByText("top/center")).toBeOnTheScreen();
  });

  it("flips back to the preferred side without lazy flipping", async () => {
    await render(<Positioner side="bottom" align="center" lazyFlip={false} />);
    await resize(100, 100);
    expect(await screen.findByText("top/center")).toBeOnTheScreen();
    await resize(100, 10);
    expect(await screen.findByText("bottom/center")).toBeOnTheScreen();
  });

  it("centers an arrow that mounts after the popup is positioned", async () => {
    const props = { side: "top", align: "center", anchor: centeredAnchor } as const;
    const { rerender } = await render(<Positioner {...props} />);
    await resize(200, 50);
    expect(await screen.findByText("top/center")).toBeOnTheScreen();
    await rerender(<Positioner {...props} arrow />);
    await waitFor(() => expect(position().left + position("arrow").left + 5).toBeCloseTo(120, 0));
  });

  it("positions against the new anchor when the arrow mounts as the anchor changes", async () => {
    const props = { side: "top", align: "center" } as const;
    const { rerender } = await render(<Positioner {...props} anchor={outsideAnchor} />);
    await resize(200, 50);
    await waitFor(() => expect(position().top + 50).toBeLessThan(0));
    await rerender(<Positioner {...props} anchor={centeredAnchor} arrow />);
    await waitFor(() => expect(position().top + 50).toBeCloseTo(100, 0));
  });

  it("repositions when the arrow unmounts after the popup is positioned", async () => {
    const props = { side: "top", align: "center", anchor: edgeAnchor } as const;
    const { rerender } = await render(<Positioner {...props} />);
    await resize(200, 50);
    expect(await screen.findByText("top/center")).toBeOnTheScreen();
    await rerender(<Positioner {...props} arrow />);
    await waitFor(() => expect(position().left).toBeCloseTo(-5, 0));
    await rerender(<Positioner {...props} />);
    expect(screen.queryByTestId("arrow")).toBeNull();
    await waitFor(() => expect(position().left).toBeCloseTo(5, 0));
  });

  it("flips a capped popup to the larger side when it grows while open", async () => {
    const anchorTop = boundary.height * 0.6;
    const anchorHeight = 20;
    const anchor = measuredAnchor(100, anchorTop, 20, anchorHeight);
    await render(<Positioner side="bottom" align="center" anchor={anchor} />);
    await resize(100, 20);
    expect(await screen.findByText("bottom/center")).toBeOnTheScreen();
    // onLayout reports the capped height, even if the content is taller than the window.
    await resize(100, boundary.height - anchorTop - anchorHeight - 5);
    expect(await screen.findByText("top/center")).toBeOnTheScreen();
    await resize(100, anchorTop - 5);
    await waitFor(() => expect(position().top).toBeCloseTo(5, 0));
    expect(screen.getByText("top/center")).toBeOnTheScreen();
  });

  it("resets its flipped placement when the positioner reopens", async () => {
    const props = { side: "bottom", align: "center", lazyFlip: "placement" } as const;
    const { rerender } = await render(<Positioner {...props} />);
    await resize(100, 100);
    expect(await screen.findByText("top/center")).toBeOnTheScreen();
    await rerender(<Positioner {...props} mounted={false} />);
    expect(await screen.findByText("pending")).toBeOnTheScreen();
    await resize(100, 10);
    await rerender(<Positioner {...props} />);
    expect(await screen.findByText("bottom/center")).toBeOnTheScreen();
  });

  it("uses the new host layout after unmounting a flipped positioner", async () => {
    const props = {
      side: "bottom",
      align: "center",
      lazyFlip: "placement",
      keepFloatingMounted: false,
    } as const;
    const { rerender } = await render(<Positioner {...props} />);
    await resize(100, 100);
    expect(await screen.findByText("top/center")).toBeOnTheScreen();
    await rerender(<Positioner {...props} mounted={false} />);
    expect(screen.queryByTestId("floating")).toBeNull();
    await rerender(<Positioner {...props} />);
    // Fabric can commit the new host before its first layout event reaches the hook.
    await screen.findByText(/^(?:bottom|top)\/center$/);
    await resize(100, 10);
    expect(await screen.findByText("bottom/center")).toBeOnTheScreen();
    await waitFor(() => expect(position().top).toBeCloseTo(270, 0));
  });
});
