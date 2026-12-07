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
  const control = "RnbaseSliderControl";
  const manager = process.env.RNBASE_SLIDER_KEY_MANAGER;
  const hasTabExclusion = manager !== "legacy" && manager !== "stock";
  const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
  const Scope = registry.get(scope, () => ({
    uiViewClassName: scope,
    validAttributes: {
      inputTag: true,
      sliderThumb: true,
      sliderTabOnly: true,
      skipKeyboardTab: true,
      sliderAccessibilityRange: true,
      sliderContentInvalid: true,
    },
  }));
  const Control = registry.get(control, () => ({
    ...require("react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry").get(
      "RCTView",
    ),
    uiViewClassName: control,
  }));
  return new Proxy(native, {
    get(target, name, receiver) {
      if (name === "Platform") return { ...native.Platform, OS: "android", Version: 35 };
      if (name === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (viewName: string) =>
            viewName === scope ||
            (viewName === control && hasTabExclusion) ||
            native.UIManager.hasViewManagerConfig(viewName),
          getViewManagerConfig: (viewName: string) =>
            viewName === scope
              ? {
                  NativeProps:
                    manager === "legacy"
                      ? { menuBindings: "Array" }
                      : {
                          menuBindings: "Array",
                          sliderThumb: "boolean",
                          skipKeyboardTab: "boolean",
                          ...(hasTabExclusion && { sliderTabOnly: "boolean" }),
                          ...(hasTabExclusion &&
                            process.env.RNBASE_SLIDER_STOCK_RANGE !== "1" && {
                              sliderAccessibilityRange: "boolean",
                              sliderContentInvalid: "boolean",
                            }),
                        },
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
                sliderTabOnly,
                ...props
              }: import("react-native").ViewProps & {
                inputTag: number;
                sliderThumb?: boolean;
                sliderTabOnly?: boolean;
              }) =>
                react.createElement(Scope, {
                  ...props,
                  inputTag,
                  sliderThumb,
                  sliderTabOnly,
                  testID:
                    sliderThumb || sliderTabOnly ? `slider-keys-${inputTag}` : "other-key-scope",
                })
            : viewName === control
              ? Control
              : native.requireNativeComponent(viewName);
      }
      return Reflect.get(target, name, receiver);
    },
  });
});

export const fabric = createFabricHarness({ viewFocus: true });
export const sliderTabExclusion = !["legacy", "stock"].includes(
  process.env.RNBASE_SLIDER_KEY_MANAGER ?? "",
);
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
