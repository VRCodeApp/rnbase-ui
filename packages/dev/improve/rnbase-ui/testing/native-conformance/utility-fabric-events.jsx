import * as React from "react";
import { dirname, join } from "node:path";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");

export const fabric = createFabricHarness({ imperativeEvents: true });
export const surface = 1;
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));
const { View } = require("react-native");

const events = join(
  dirname(require.resolve("react-native/package.json")),
  "src/private/webapis/dom/events",
);
export const NativeEvent = jest.requireActual(join(events, "Event.js")).default;

export async function mountEventTree() {
  const parent = React.createRef();
  const child = React.createRef();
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
