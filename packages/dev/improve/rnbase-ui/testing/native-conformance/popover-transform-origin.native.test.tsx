import * as React from "react";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet, View, type ViewStyle } from "react-native";
import { flushOverlayCloseFocus, nativePublicHost } from "#overlay-fixture";

type Point = [x: number, y: number];
type Scale = [{ scaleX: number }, { scaleY: number }];
type Rect = { x: number; y: number; width: number; height: number };
type Direction = "ltr" | "rtl";
type PositionerSettings = Omit<Popover.Positioner.Props, "children" | "testID" | "ref">;
type Arrow = { size: Point; edge: Partial<ViewStyle>; windowSize?: Point };
type Geometry = {
  settings?: PositionerSettings;
  direction?: Direction;
  anchor?: Rect;
  size?: Point;
  position: Point;
  origin: Point;
  align?: "start" | "center" | "end";
  side?: "top" | "right" | "bottom" | "left";
  arrow?: Arrow;
};
type TestNode = ReturnType<typeof screen.getByTestId>;

const boundary = { x: 0, y: 0, width: 400, height: 300 };
const anchor = { x: 50, y: 50, width: 72, height: 36 };
const size: Point = [52, 24];
const transform: Scale = [{ scaleX: 0.5 }, { scaleY: 1.5 }];
const hidden = { includeHiddenElements: true };

const processTransformOrigin: (
  input: NonNullable<ViewStyle["transformOrigin"]>,
) => [number | string, number | string, number] =
  require("react-native/Libraries/StyleSheet/processTransformOrigin").default;

function supplyMeasurement(node: TestNode, read: () => Rect) {
  const host = nativePublicHost(node);
  const measure = jest.fn((receive: (x: number, y: number, w: number, h: number) => void) => {
    const { x, y, width, height } = read();
    receive(x, y, width, height);
  });
  Object.defineProperty(host, "measureInWindow", { configurable: true, value: measure });
  return measure;
}

function readStyle(node: TestNode): ViewStyle {
  return StyleSheet.flatten(node.props.style);
}

async function mountGeometry(geometry: Geometry) {
  let anchorRect = geometry.anchor ?? anchor;
  const [width, height] = geometry.size ?? size;
  const { style, ...settings } = geometry.settings ?? {};
  const arrow = geometry.arrow;
  const positionerRef = React.createRef<React.ComponentRef<typeof View>>();
  await render(
    <DirectionProvider direction={geometry.direction ?? "ltr"}>
      <Popover.Root open>
        <Popover.Trigger testID="trigger">Trigger</Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner
            ref={positionerRef}
            testID="positioner"
            collisionBoundary={boundary}
            disableAnchorTracking
            {...settings}
            style={
              typeof style === "function"
                ? (state) => [{ transform }, style(state)]
                : [{ transform }, style]
            }
          >
            <Popover.Popup testID="popup" style={{ width, height }}>
              {arrow && (
                <Popover.Arrow
                  testID="arrow"
                  style={{ width: arrow.size[0], height: arrow.size[1] }}
                />
              )}
              Popup
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </DirectionProvider>,
  );
  const positioner = screen.getByTestId("positioner", hidden);
  expect(positionerRef.current).toBe(nativePublicHost(positioner));
  const measureAnchor = supplyMeasurement(screen.getByTestId("trigger", hidden), () => anchorRect);
  const arrowNode = arrow ? screen.getByTestId("arrow", hidden) : undefined;
  const measureArrow =
    arrow && arrowNode
      ? supplyMeasurement(arrowNode, () => ({
          x: 0,
          y: 0,
          width: (arrow.windowSize ?? arrow.size)[0],
          height: (arrow.windowSize ?? arrow.size)[1],
        }))
      : undefined;
  let measureArrowLayout: jest.Mock | undefined;
  if (arrow?.windowSize && arrowNode) {
    const host = nativePublicHost(arrowNode);
    measureArrowLayout = jest.fn((relativeTo, receive) => {
      expect(relativeTo).toBe(host);
      receive(0, 0, ...arrow.size);
    });
    const [width, height] = arrow.windowSize;
    Object.defineProperties(host, {
      measureLayout: { configurable: true, value: measureArrowLayout },
      getBoundingClientRect: { configurable: true, value: () => ({ x: 0, y: 0, width, height }) },
    });
  }

  async function layout(nextAnchor = anchorRect) {
    anchorRect = nextAnchor;
    measureAnchor.mockClear();
    measureArrow?.mockClear();
    measureArrowLayout?.mockClear();
    await fireEvent.layout(positioner, { x: 0, y: 0, width, height });
    expect(measureAnchor).toHaveBeenCalled();
    if (measureArrow) {
      expect(
        measureArrow.mock.calls.length + (measureArrowLayout?.mock.calls.length ?? 0),
      ).toBeGreaterThan(0);
    }
  }

  await layout();
  await waitFor(() => {
    expect(screen.getByTestId("popup")).toBeVisible();
    const { left, top } = readStyle(positioner);
    expect([left, top]).toEqual(geometry.position);
    expect(positioner.props["data-align"]).toBe(geometry.align ?? settings.align ?? "center");
    expect(positioner.props["data-side"]).toBe(geometry.side ?? settings.side ?? "bottom");
    if (arrow) {
      expect(readStyle(screen.getByTestId("arrow", hidden))).toMatchObject(arrow.edge);
    }
  });
  return { positioner, layout };
}

function toCoordinate(value: string | number, length: number) {
  return typeof value === "number" ? value : (Number.parseFloat(value) / 100) * length;
}

function scaleAboutOrigin(style: ViewStyle, [width, height]: Point, expected: Scale) {
  const [x, y, z] = processTransformOrigin(style.transformOrigin ?? "50% 50%");
  expect(z).toBe(0);
  expect(style.transform).toEqual(expected);
  const [scaleX, scaleY] = style.transform as Scale;
  const px = toCoordinate(x, width);
  const py = toCoordinate(y, height);
  return ([fromX, fromY]: Point): Point => [
    px + (fromX - px) * scaleX.scaleX,
    py + (fromY - py) * scaleY.scaleY,
  ];
}

function expectPivot(style: ViewStyle, geometry: Geometry, expected = transform) {
  const project = scaleAboutOrigin(style, geometry.size ?? size, expected);
  const [x, y] = geometry.origin;
  expect(project([x, y])).toEqual([x, y]);
  expect(project([x + 16, y + 12])).toEqual([
    x + 16 * expected[0].scaleX,
    y + 12 * expected[1].scaleY,
  ]);
}

const overlap: Geometry = {
  settings: { collisionAvoidance: { side: "shift" } },
  anchor: { ...anchor, y: 254 },
  position: [60, 271],
  origin: [26, 1],
};

function verifyGeometry(geometry: Geometry) {
  return async () => {
    const { positioner } = await mountGeometry(geometry);
    expectPivot(readStyle(positioner), geometry);
  };
}

describe("<Popover.Positioner />", () => {
  describe("transform origin", () => {
    it(
      "points to the anchor center for center alignment",
      verifyGeometry({ position: [60, 86], origin: [26, 0] }),
    );
    it(
      "points to the popup start edge for start alignment",
      verifyGeometry({
        settings: { align: "start" },
        position: [50, 86],
        origin: [0, 0],
      }),
    );
    it(
      "points to the popup logical start edge for start alignment in RTL",
      verifyGeometry({
        direction: "rtl",
        settings: { align: "start", dir: "rtl" },
        position: [70, 86],
        origin: [52, 0],
      }),
    );
    it(
      "uses the floating element direction for RTL alignment",
      verifyGeometry({
        settings: { align: "start", dir: "rtl" },
        position: [70, 86],
        origin: [52, 0],
      }),
    );
    it(
      "points to the popup end edge for end alignment",
      verifyGeometry({
        settings: { align: "end" },
        position: [70, 86],
        origin: [52, 0],
      }),
    );
    it(
      "points to the popup logical end edge for end alignment in RTL",
      verifyGeometry({
        direction: "rtl",
        settings: { align: "end", dir: "rtl" },
        position: [50, 86],
        origin: [0, 0],
      }),
    );
    it(
      "places the side coordinate first for horizontal sides",
      verifyGeometry({
        settings: { side: "right", align: "start" },
        position: [122, 50],
        origin: [0, 0],
      }),
    );
    it(
      "points to the popup end edge for horizontal end alignment",
      verifyGeometry({
        settings: { side: "left", align: "end", sideOffset: 7 },
        anchor: { ...anchor, x: 200 },
        position: [141, 62],
        origin: [59, 24],
      }),
    );
    it(
      "accounts for sideOffset",
      verifyGeometry({
        settings: { align: "start", sideOffset: 7 },
        position: [50, 93],
        origin: [0, -7],
      }),
    );
    it(
      "accounts for sideOffset on top side",
      verifyGeometry({
        settings: { align: "start", side: "top", sideOffset: 7 },
        anchor: { ...anchor, y: 200 },
        position: [50, 169],
        origin: [0, 31],
      }),
    );
    it(
      "keeps the popup start edge as the origin with alignOffset",
      verifyGeometry({
        settings: { align: "start", alignOffset: 7 },
        position: [57, 86],
        origin: [0, 0],
      }),
    );
    it(
      "does not let the virtual arrow displace the popup on a narrow anchor",
      verifyGeometry({
        settings: { align: "start", arrowPadding: 20 },
        anchor: { ...anchor, width: 2, height: 20 },
        position: [50, 70],
        origin: [0, 0],
      }),
    );
    it(
      "points to the flipped edge when the alignment flips",
      verifyGeometry({
        settings: { align: "start", collisionAvoidance: { align: "flip" } },
        anchor: { ...anchor, x: 324 },
        size: [240, 24],
        align: "end",
        position: [155, 86],
        origin: [240, 0],
      }),
    );
    it(
      "keeps the popup start edge as the origin for a 1px cross-axis shift",
      verifyGeometry({
        settings: { align: "start", collisionAvoidance: { align: "shift" }, collisionPadding: 0 },
        anchor: { ...anchor, x: 349 },
        position: [348, 86],
        origin: [0, 0],
      }),
    );
    it(
      "points to the anchor center when start alignment is shifted on the cross axis",
      verifyGeometry({
        settings: { align: "start", collisionAvoidance: { align: "shift" } },
        anchor: { ...anchor, x: 318 },
        size: [240, 24],
        position: [155, 86],
        origin: [199, 0],
      }),
    );
    it(
      "points to the anchor center when end alignment is shifted on the cross axis",
      verifyGeometry({
        settings: { align: "end", collisionAvoidance: { align: "shift" } },
        anchor: { ...anchor, x: 10 },
        size: [240, 24],
        position: [5, 86],
        origin: [41, 0],
      }),
    );
    it(
      "points to the anchor center when horizontal alignment is shifted on the cross axis",
      verifyGeometry({
        settings: { side: "right", align: "start", collisionAvoidance: { align: "shift" } },
        anchor: { ...anchor, y: 254 },
        size: [52, 120],
        position: [122, 175],
        origin: [0, 97],
      }),
    );
    it(
      "points to the arrow when present regardless of alignment",
      verifyGeometry({
        settings: { align: "start" },
        arrow: { size: [10, 10], windowSize: [5, 15], edge: { left: 31, top: 0 } },
        position: [50, 86],
        origin: [36, 0],
      }),
    );
    it(
      "points to the anchor center when the popup is shifted to overlap the anchor",
      verifyGeometry(overlap),
    );
  });
});

describe("native Popover transform origin controls", () => {
  it("uses inherited RTL when the positioner has no local direction", async () => {
    const geometry: Geometry = {
      direction: "rtl",
      settings: { align: "start" },
      position: [70, 86],
      origin: [52, 0],
    };
    const { positioner } = await mountGeometry(geometry);
    expectPivot(readStyle(positioner), geometry);
  });

  it("uses local native layout direction ahead of inherited direction", async () => {
    const local = StyleSheet.create({ layout: { direction: "ltr" } });
    const geometry: Geometry = {
      direction: "rtl",
      settings: { dir: "rtl", align: "start", style: [false, local.layout] },
      position: [50, 86],
      origin: [0, 0],
    };
    const { positioner } = await mountGeometry(geometry);
    expect(readStyle(positioner).direction).toBe("ltr");
    expectPivot(readStyle(positioner), geometry);
  });

  it("follows a clamped arrow center on a horizontal side", async () => {
    const geometry: Geometry = {
      settings: { side: "right", align: "end", arrowPadding: 6 },
      arrow: { size: [12, 8], windowSize: [6, 12], edge: { left: 0, top: 6 } },
      position: [122, 62],
      origin: [0, 10],
    };
    const { positioner } = await mountGeometry(geometry);
    expectPivot(readStyle(positioner), geometry);
  });

  it("retains fractional layout dimensions for a scaled arrow", async () => {
    const geometry: Geometry = {
      settings: { side: "right", align: "end", arrowPadding: 6 },
      arrow: { size: [11.5, 7.5], windowSize: [5.75, 11.25], edge: { left: 0, top: 6 } },
      position: [122, 62],
      origin: [0, 9.75],
    };
    const { positioner } = await mountGeometry(geometry);
    expectPivot(readStyle(positioner), geometry);
  });

  it("uses the measured side and functional offset after a side flip", async () => {
    const geometry: Geometry = {
      settings: { align: "start", sideOffset: ({ side }) => (side === "top" ? 9 : 3) },
      anchor: { ...anchor, y: 260 },
      side: "top",
      position: [50, 227],
      origin: [0, 33],
    };
    const { positioner } = await mountGeometry(geometry);
    expectPivot(readStyle(positioner), geometry);
  });

  it("updates the anchor center when the overlap leaves placement unchanged", async () => {
    const geometry = overlap;
    const { positioner, layout } = await mountGeometry(geometry);
    expectPivot(readStyle(positioner), geometry);
    await layout({ ...anchor, y: 250 });
    await waitFor(() => {
      const style = readStyle(positioner);
      expect([style.left, style.top]).toEqual(geometry.position);
      expectPivot(style, { ...geometry, origin: [26, -3] });
    });
  });

  it("keeps a state style callback's explicit origin and transform", async () => {
    const customTransform: Scale = [{ scaleX: 0.25 }, { scaleY: 2 }];
    const geometry: Geometry = {
      settings: {
        align: "start",
        style: ({ align }) => [
          { backgroundColor: "red" },
          {
            transformOrigin: align === "start" ? ["25%", 12, 0] : [0, 0, 0],
            transform: customTransform,
          },
        ],
      },
      position: [50, 86],
      origin: [13, 12],
    };
    const { positioner } = await mountGeometry(geometry);
    expect(readStyle(positioner).backgroundColor).toBe("red");
    expectPivot(readStyle(positioner), geometry, customTransform);
  });

  it("keeps a render element's style precedence over the part style", async () => {
    const geometry: Geometry = {
      settings: {
        align: "start",
        style: { direction: "ltr", transformOrigin: [13, 12, 0] },
        render: <View style={{ direction: "rtl", transformOrigin: [17, 15, 0] }} />,
      },
      position: [70, 86],
      origin: [17, 15],
    };
    const { positioner } = await mountGeometry(geometry);
    expect(readStyle(positioner).direction).toBe("rtl");
    expectPivot(readStyle(positioner), geometry);
  });
});

afterAll(flushOverlayCloseFocus);
