import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/Pressable/Pressable");
jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Image/Image");
jest.unmock("react-native/Libraries/Modal/Modal");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.unmock("react-native/Libraries/Text/Text");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.ios"),
);

export const fabric = createFabricHarness({
  imperativeEvents: true,
  getInnerSize: () => [320, 420],
  getBoundingClientRect: () => [0, 0, 40, 20],
});
export const surface = 1;
let mounted = false;
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);

async function unmount() {
  if (!mounted) return;
  mounted = false;
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
}

afterEach(unmount);

export async function renderFixture(element) {
  mounted = true;
  await React.act(async () => fabric.renderer.render(element, surface, null, true));
  return { unmount };
}

export function findRenderHost(testID, wrappingAllowed) {
  expect(Boolean(fabric.find(surface, "base-ui-wrapper"))).toBe(wrappingAllowed);
  const node = fabric.find(surface, testID);
  if (!node) throw new Error(`Missing committed Fabric host with testID ${testID}`);
  const {
    getPublicInstanceFromInternalInstanceHandle,
  } = require("react-native/Libraries/ReactNative/RendererProxy");
  return getPublicInstanceFromInternalInstanceHandle(node.handle);
}

export async function setScrollAreaMetrics(event) {
  const outer = fabric.find(surface, "api-scroll-area-viewport");
  const inner = outer?.children
    .flatMap((child) => child.children)
    .find((node) => node.name === outer.name);
  expect(inner).toBeDefined();
  await fabric.dispatchNode(outer, "topScroll", event);
  await fabric.dispatchNode(inner, "topScroll", event);
}
