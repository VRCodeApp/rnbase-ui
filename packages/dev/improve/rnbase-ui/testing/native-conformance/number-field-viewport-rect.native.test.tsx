import { dirname, resolve } from "node:path";
import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.ios"),
);

const fabric = createFabricHarness({
  getInnerSize(node) {
    if (node.name !== "Root") return [20, 20];
    return node.surface === 1 ? [347, 569] : [390, 844];
  },
  getBoundingClientRect(node) {
    return node.props?.testID === "scrub" ? [100, 100, 20, 20] : [0, 0, 0, 0];
  },
});
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");
type Host = React.ComponentRef<typeof NumberField.ScrubArea>;
type Bounds = { left: number; top: number; right: number; bottom: number };
const { getViewportRect } = jest.requireActual<{
  getViewportRect: (distance: number | undefined, host: Host) => Bounds;
}>(
  resolve(
    dirname(require.resolve("@rnbase-ui/react/number-field")),
    "../../number-field/utils/getViewportRect",
  ),
);

describe("getViewportRect", () => {
  const surface = 1;
  const scrub = React.createRef<Host>();
  beforeEach(async () => {
    await React.act(async () => {
      fabric.renderer.render(
        <NumberField.Root>
          <NumberField.ScrubArea
            ref={scrub}
            testID="scrub"
            style={{ position: "absolute", left: 100, top: 100, width: 20, height: 20 }}
          />
        </NumberField.Root>,
        surface,
        null,
        true,
      );
    });
    expect(scrub.current?.getBoundingClientRect()).toMatchObject({
      x: 100,
      y: 100,
      width: 20,
      height: 20,
    });
  });
  afterEach(async () => {
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
  });

  it("pads the element rect by half the teleport distance", () => {
    expect(getViewportRect(100, scrub.current!)).toEqual({
      left: 50,
      top: 50,
      right: 170,
      bottom: 170,
    });
  });

  it("collapses to the element rect for a zero teleport distance", () => {
    expect(getViewportRect(0, scrub.current!)).toEqual({
      left: 100,
      top: 100,
      right: 120,
      bottom: 120,
    });
  });
  it("falls back to the document element without a visual viewport", async () => {
    expect(globalThis.visualViewport).toBeUndefined();
    expect(getViewportRect(undefined, scrub.current!)).toEqual({
      left: 0,
      top: 0,
      right: 347,
      bottom: 569,
    });

    const other = React.createRef<Host>();
    try {
      await React.act(async () => {
        fabric.renderer.render(
          <NumberField.Root>
            <NumberField.ScrubArea ref={other} />
          </NumberField.Root>,
          11,
          null,
          true,
        );
      });
      expect(getViewportRect(undefined, other.current!)).toEqual({
        left: 0,
        top: 0,
        right: 390,
        bottom: 844,
      });
      expect(getViewportRect(undefined, scrub.current!)).toMatchObject({ right: 347, bottom: 569 });
    } finally {
      await React.act(async () => fabric.renderer.stopSurface(11));
    }
  });
});
