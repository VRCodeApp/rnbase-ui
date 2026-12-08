import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.ios"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.ios"),
);

const fabric = createFabricHarness({ getBoundingClientRect: () => [12, 90, 150, 42] });
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));
const { TurboModuleRegistry, View } = require("react-native") as typeof import("react-native");

// The package asks for its key module while its host runtime loads.
const enable = jest.fn(() => true);
const realModule = TurboModuleRegistry.get;
jest
  .spyOn(TurboModuleRegistry, "get")
  .mockImplementation((name) =>
    name === "RnbaseViewKeys" ? ({ enable } as never) : realModule(name),
  );
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");

const surface = 1;

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

const send = (id: string, type: "topKeyDown" | "topKeyUp", key: string) =>
  React.act(async () => {
    await fabric.dispatchNode(fabric.find(surface, id)!, type, { key, code: key });
  });

it("declares View key events on iOS and runs the Select trigger's own key handling", async () => {
  const log: string[] = [];
  const onOpenChange = (open: boolean, details: { reason: string }) =>
    log.push(`${open} ${details.reason}`);
  const key = (name: string) => (event: { nativeEvent: object }) =>
    log.push(`${name} ${(event.nativeEvent as { key: string }).key}`);
  const view = { onKeyDown: key("parent-down"), onKeyUp: key("parent-up") };
  await React.act(async () =>
    fabric.renderer.render(
      <View testID="root" {...(view as object)}>
        <PortalHost>
          <Select.Root onOpenChange={onOpenChange}>
            <Select.Trigger testID="trigger">
              <View />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  <Select.Item value="one">
                    <View />
                  </Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </PortalHost>
      </View>,
      surface,
      null,
      true,
    ),
  );
  expect(enable).toHaveBeenCalledTimes(1);

  // Space activates a button on its release, as in a browser.
  await send("trigger", "topKeyDown", " ");
  expect(log).toEqual(["parent-down  "]);
  await send("trigger", "topKeyUp", " ");
  expect(log).toEqual(["parent-down  ", "true trigger-press", "parent-up  "]);
});
