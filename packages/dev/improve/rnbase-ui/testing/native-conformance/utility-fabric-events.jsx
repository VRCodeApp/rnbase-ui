import * as React from "react";
import { dirname, join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/ReactNative/RendererProxy");

const fabric = createFabricHarness({ imperativeEvents: true });
const surface = 1;
const registry = jest.requireActual(
  "react-native/Libraries/Renderer/shims/ReactNativeViewConfigRegistry",
);
const { default: viewConfig } = jest.requireActual(
  "react-native/Libraries/NativeComponent/BaseViewConfig.ios",
);
registry.register("RCTView", () => ({ ...viewConfig, uiViewClassName: "RCTView" }));

const events = join(
  dirname(require.resolve("react-native/package.json")),
  "src/private/webapis/dom/events",
);
export const NativeEvent = jest.requireActual(join(events, "Event.js")).default;

export async function mountEventTree() {
  const parent = React.createRef();
  const child = React.createRef();
  const View = "RCTView";
  await React.act(async () => {
    fabric.renderer.render(
      <View ref={parent} nativeID="parent" collapsable={false}>
        <View ref={child} nativeID="child" collapsable={false} />
      </View>,
      surface,
      null,
      true,
    );
  });
  const document = fabric.renderer.getPublicInstanceFromRootTag(surface);
  expect(document.getElementById("child")).toBe(child.current);
  expect(child.current.parentNode).toBe(parent.current);
  return { parent: parent.current, child: child.current, root: document.documentElement, document };
}

export async function unmountEventTree() {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
}
