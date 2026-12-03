import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/Pressable/Pressable");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness();
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));

const { Switch } = require("@rnbase-ui/react/switch") as typeof import("@rnbase-ui/react/switch");
const { View } = require("react-native") as typeof import("react-native");
const surface = 1;

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

describe("<Switch.Root /> › prop: inputRef", () => {
  it("should be able to access the native input", async () => {
    const inputRef = React.createRef<React.ComponentRef<typeof View>>();
    await React.act(async () => {
      fabric.renderer.render(
        <View>
          <Switch.Root testID="other" />
          <Switch.Root inputRef={inputRef} testID="target" />
        </View>,
        surface,
        null,
        true,
      );
    });
    const other = fabric.find(surface, "other");
    const target = fabric.find(surface, "target");
    expect(target?.props).toMatchObject({
      role: "switch",
      nativeID: expect.any(String),
    });
    expect(other?.tag).toBeDefined();
    expect(target?.tag).not.toBe(other?.tag);
    const document = fabric.renderer.getPublicInstanceFromRootTag(surface);
    const control = document.getElementById(String(target?.props?.nativeID));
    expect(control?.isConnected).toBe(true);
    expect(inputRef.current === control).toBe(true);
    expect(document.getElementById(String(other?.props?.nativeID)) === control).toBe(false);
    await React.act(async () => fabric.renderer.render(<View />, surface, null, true));
    expect(inputRef.current).toBeNull();
    expect(control?.isConnected).toBe(false);
  });
});
