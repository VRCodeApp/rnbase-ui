import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { View as NativeView } from "react-native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.unmock("react-native/Libraries/Text/Text");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness();
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));
const { View } = require("react-native") as typeof import("react-native");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");

it("preserves a Menu highlight when Fabric delivers another item's child as the leave destination", async () => {
  const first = React.createRef<React.ComponentRef<typeof NativeView>>();
  const child = React.createRef<React.ComponentRef<typeof NativeView>>();
  const item = React.createRef<React.ComponentRef<typeof NativeView>>();
  const highlight = jest.fn();
  const surface = 31;
  try {
    await React.act(async () => {
      fabric.renderer.render(
        <PortalHost>
          <Menu.Root defaultOpen modal={false} onItemHighlighted={highlight}>
            <Menu.Trigger accessibilityLabel="Open">
              <View />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner>
                <Menu.Popup>
                  <Menu.Item testID="first" label="First" ref={first}>
                    <View />
                  </Menu.Item>
                  <Menu.Item testID="second" label="Second" ref={item}>
                    <View ref={child} />
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </PortalHost>,
        surface,
        null,
        true,
      );
    });
    expect(child.current).toBeTruthy();
    expect(item.current?.contains(child.current!)).toBe(true);
    await fabric.dispatch(surface, "first", "topPointerMove", {
      pointerType: "mouse",
      pointerId: 1,
      clientX: 12,
      clientY: 16,
    });
    expect(highlight).toHaveBeenLastCalledWith(
      first.current,
      expect.objectContaining({ label: "First" }),
    );
    highlight.mockClear();
    await fabric.dispatch(surface, "first", "topPointerLeave", {
      pointerType: "mouse",
      relatedTarget: child.current,
    });
    expect(highlight).not.toHaveBeenCalled();
    await fabric.dispatch(surface, "first", "topPointerLeave", {
      pointerType: "mouse",
      relatedTarget: null,
    });
    expect(highlight).toHaveBeenCalledTimes(1);
    expect(highlight).toHaveBeenLastCalledWith(
      undefined,
      expect.objectContaining({ label: undefined }),
    );
  } finally {
    await React.act(async () => fabric.renderer.stopSurface(surface));
    fabric.reset();
  }
});
