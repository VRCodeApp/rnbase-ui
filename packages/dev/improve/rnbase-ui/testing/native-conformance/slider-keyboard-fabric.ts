import type * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const scope = "RnbaseHardwareKeyScope";
  return new Proxy(native, {
    get(target, name, receiver) {
      if (name === "Platform") return { ...native.Platform, OS: "android" };
      if (name === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (viewName: string) =>
            viewName === scope || native.UIManager.hasViewManagerConfig(viewName),
          getViewManagerConfig: (viewName: string) =>
            viewName === scope
              ? {
                  NativeProps:
                    process.env.RNBASE_SLIDER_KEY_MANAGER === "legacy"
                      ? { menuBindings: "Array" }
                      : { menuBindings: "Array", sliderThumb: "boolean" },
                }
              : native.UIManager.getViewManagerConfig(viewName),
        };
      }
      if (name === "requireNativeComponent") {
        return (viewName: string) =>
          viewName === scope
            ? ({
                inputTag,
                sliderThumb,
                ...props
              }: import("react-native").ViewProps & { inputTag: number; sliderThumb: boolean }) =>
                react.createElement(native.View, {
                  ...props,
                  testID: sliderThumb ? `slider-keys-${inputTag}` : "other-key-scope",
                })
            : native.requireNativeComponent(viewName);
      }
      return Reflect.get(target, name, receiver);
    },
  });
});

export const fabric = createFabricHarness({ viewFocus: true });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
