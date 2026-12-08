import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Text/Text");
jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");

export const surface = 1;
let positionerWidths: Record<string, number> = {};
let activeContact: { target: string; id: number } | null = null;
export const fabric = createFabricHarness({
  getBoundingClientRect(node) {
    const id = node.props?.testID;
    if (typeof id === "string" && Object.hasOwn(positionerWidths, id))
      return [0, 150, positionerWidths[id]!, 80];
    if (node.props?.testID === "trigger") return [120, 100, 136, 50];
    return [0, 0, 0, 0];
  },
});
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Dimensions, ScrollView, Platform, findNodeHandle } =
  require("react-native") as typeof import("react-native");

export async function touch(
  type: "topTouchStart" | "topTouchEnd" | "topTouchCancel",
  id: number,
  target = "trigger",
) {
  const point = {
    target: fabric.find(surface, target)!.tag,
    identifier: id,
    timestamp: 10 * id + (type === "topTouchStart" ? 0 : 2),
    pageX: 150,
    pageY: 120,
    locationX: 30,
    locationY: 20,
  };
  activeContact = type === "topTouchStart" ? { target, id } : null;
  await fabric.dispatch(surface, target, type, {
    ...point,
    touches: type === "topTouchStart" ? [point] : [],
    changedTouches: [point],
  });
}

export async function openTouchPopup(
  measuredWidth: number | Record<string, number>,
  children: React.ReactNode,
) {
  positionerWidths =
    typeof measuredWidth === "number" ? { positioner: measuredWidth } : measuredWidth;
  expect(["ios", "android"]).toContain(Platform.OS);
  const size = Dimensions.get("window");
  jest.spyOn(Dimensions, "get").mockReturnValue({ ...size, width: 390, height: 844 });
  await React.act(async () => {
    fabric.renderer.render(
      <PortalHost>
        <ScrollView nativeID="page">{children}</ScrollView>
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
    if (activeContact !== null && fabric.find(surface, activeContact.target)) {
      await touch("topTouchCancel", activeContact.id, activeContact.target);
    }
  } finally {
    activeContact = null;
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
    jest.restoreAllMocks();
  }
});
