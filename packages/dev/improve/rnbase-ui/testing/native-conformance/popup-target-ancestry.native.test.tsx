import * as React from "react";
import { dirname, resolve } from "node:path";
import { createFabricHarness, type FabricHost } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness();
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));
const { View } = require("react-native") as typeof import("react-native");
const publicEntry = (require as typeof require & { resolve(path: string): string }).resolve(
  "@rnbase-ui/react/menu",
);
const privatePath = resolve(dirname(publicEntry), "../../utils/popups");
const { isEventTargetWithin } = require(resolve(privatePath, "element.js"));
const { nativePortalContains } = require(resolve(privatePath, "portal/NativePortalHost.native.js"));

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(1));
  fabric.reset();
});

async function checkTarget(id: "child" | "outside", expected: boolean) {
  const parent = React.createRef<FabricHost>();
  await React.act(async () => {
    fabric.renderer.render(
      <View>
        <View ref={parent}>
          <View nativeID="child" />
        </View>
        <View nativeID="outside" />
      </View>,
      1,
      null,
      true,
    );
  });
  const target = fabric.renderer.getPublicInstanceFromRootTag(1).getElementById(id);
  expect(target?.isConnected).toBe(true);
  expect(parent.current?.isConnected).toBe(true);
  expect(fabric.renderer.isChildPublicInstance(parent.current!, target!)).toBe(expected);
  const event = { target };
  expect(isEventTargetWithin(event, parent.current)).toBe(expected);
  expect(nativePortalContains(parent.current, target)).toBe(expected);
}

describe("isEventTargetWithin", () => {
  it("returns false for an outside target when the event lacks composedPath", async () => {
    await checkTarget("outside", false);
  });

  it("returns true for a light-DOM child when the event lacks composedPath", async () => {
    await checkTarget("child", true);
  });
});
