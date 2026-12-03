import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Text/Text");
jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");

const surface = 1;
let width = 0;
let activeContact: number | null = null;
const fabric = createFabricHarness({
  getBoundingClientRect(node) {
    if (node.props?.testID === "positioner") return [0, 150, width, 80];
    if (node.props?.testID === "trigger") return [120, 100, 136, 50];
    return [0, 0, 0, 0];
  },
});
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Dimensions, ScrollView, Platform, findNodeHandle } =
  require("react-native") as typeof import("react-native");

async function touch(type: "topTouchStart" | "topTouchEnd" | "topTouchCancel", id: number) {
  const point = {
    target: fabric.find(surface, "trigger")!.tag,
    identifier: id,
    timestamp: 10 * id + (type === "topTouchStart" ? 0 : 2),
    pageX: 150,
    pageY: 120,
    locationX: 30,
    locationY: 20,
  };
  activeContact = type === "topTouchStart" ? id : null;
  await fabric.dispatch(surface, "trigger", type, {
    ...point,
    touches: type === "topTouchStart" ? [point] : [],
    changedTouches: [point],
  });
}

async function mount(measuredWidth: number, modal = true) {
  width = measuredWidth;
  expect(Platform.OS).toBe("ios");
  const size = Dimensions.get("window");
  jest.spyOn(Dimensions, "get").mockReturnValue({ ...size, width: 390, height: 844 });
  await React.act(async () => {
    fabric.renderer.render(
      <PortalHost>
        <ScrollView nativeID="page">
          <Select.Root modal={modal}>
            <Select.Trigger testID="trigger">Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner testID="positioner" style={{ width }}>
                <Select.Popup testID="list">
                  <Select.Item value="1">1</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </ScrollView>
      </PortalHost>,
      surface,
      null,
      true,
    );
  });
  const page = fabric.renderer.getPublicInstanceFromRootTag(surface).getElementById("page");
  expect(page?.tagName).toBe("RN:ScrollView");
  await touch("topTouchStart", 1);
  await touch("topTouchEnd", 1);
  expect(fabric.find(surface, "list")).toBeDefined();
  fabric.setIsJSResponder.mockClear();
  // The owning portal underlay is the parent of this stock page ScrollView.
  return findNodeHandle(page!.parentNode as unknown as React.Component);
}

afterEach(async () => {
  try {
    if (activeContact !== null && fabric.find(surface, "trigger")) {
      await touch("topTouchCancel", activeContact);
    }
  } finally {
    activeContact = null;
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
    jest.restoreAllMocks();
  }
});

describe("<Select.Root />", () => {
  describe("scroll locking", () => {
    describe("touch scroll lock", () => {
      it("applies scroll lock when a touch-opened popup covers the viewport width", async () => {
        const boundary = await mount(380);
        await touch("topTouchStart", 2);
        const hold = fabric.setIsJSResponder.mock.calls.find(
          ([, enabled, block]) => enabled && block,
        );
        expect(hold?.[0].tag).toBe(boundary);
        await touch("topTouchCancel", 2);
        expect(fabric.setIsJSResponder).toHaveBeenCalledWith(hold![0], false, true);
        expect(fabric.find(surface, "list")).toBeDefined();
      });
      it("does not apply scroll lock when a touch-opened popup is narrower than the viewport", async () => {
        await mount(240);
        await touch("topTouchStart", 2);
        expect(
          fabric.setIsJSResponder.mock.calls.filter(([, enabled, block]) => enabled && block),
        ).toEqual([]);
        await touch("topTouchCancel", 2);
        expect(fabric.find(surface, "list")).toBeDefined();
      });
    });
  });
});

it.each([
  { width: 370, modal: true, held: true },
  { width: 369, modal: true, held: false },
  { width: 380, modal: false, held: false },
])("checks the iOS responder at width $width with modal=$modal", async (sample) => {
  const boundary = await mount(sample.width, sample.modal);
  await touch("topTouchStart", 2);
  const holds = fabric.setIsJSResponder.mock.calls.filter(([, enabled, block]) => enabled && block);
  expect(holds.map(([node]) => node.tag)).toEqual(sample.held ? [boundary] : []);
  await touch("topTouchEnd", 2);
  if (sample.held) expect(fabric.setIsJSResponder).toHaveBeenCalledWith(holds[0]![0], false, true);
});
