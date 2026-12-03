import * as React from "react";
import { StyleSheet, Text, View } from "react-native";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import {
  useAnchorPositioning,
  useFloatingRootStore,
  type UseAnchorPositioningParameters,
} from "@rnbase-ui/react/internals/useAnchorPositioning";

const boundary = { x: 0, y: 0, width: 320, height: 300 };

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

type PositionerProps = Pick<UseAnchorPositioningParameters, "side" | "align" | "lazyFlip"> & {
  anchor?: ReturnType<typeof measuredAnchor>;
  arrow?: boolean;
  mounted?: boolean;
  keepFloatingMounted?: boolean;
};

function Positioner({
  side,
  align,
  lazyFlip,
  anchor = lowerAnchor,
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
    collisionBoundary: boundary,
    collisionPadding: 5,
    disableAnchorTracking: true,
    collisionAvoidance: { fallbackAxisSide: "none" },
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
    </View>
  );
}

function position(id = "floating") {
  return StyleSheet.flatten(screen.getByTestId(id).props.style);
}

async function resize(width: number, height: number) {
  await fireEvent.layout(screen.getByTestId("floating"), { x: 0, y: 0, width, height });
}

describe("useAnchorPositioning", () => {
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
