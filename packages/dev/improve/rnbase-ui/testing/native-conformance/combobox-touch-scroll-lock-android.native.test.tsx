import * as React from "react";

jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");

const { fabric, openTouchPopup, surface, touch } =
  require("#popup-touch-scroll-fixture") as typeof import("#popup-touch-scroll-fixture");
const { TurboModuleRegistry } = require("react-native") as typeof import("react-native");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");

async function panEditor(width: number) {
  const hold = jest.fn();
  const release = jest.fn();
  const nativeGet = TurboModuleRegistry.get;
  jest
    .spyOn(TurboModuleRegistry, "get")
    .mockImplementation((name) =>
      name === "RnbaseScrollHold" ? ({ hold, release } as never) : nativeGet(name),
    );
  await openTouchPopup(
    width,
    <Combobox.Root modal items={["Apple"]}>
      <Combobox.Input testID="editor" id="editor" />
      <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner testID="positioner" style={{ width }}>
          <Combobox.Popup>
            <Combobox.List testID="list">
              <Combobox.Item value="Apple">Apple</Combobox.Item>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>,
  );
  const editor = fabric.find(surface, "editor")!.tag;
  await touch("topTouchStart", 2, "editor");
  const held = hold.mock.calls.slice();
  expect(release).not.toHaveBeenCalled();
  await touch("topTouchEnd", 2, "editor");
  return { editor, held, released: release.mock.calls };
}

it("holds the Android page scroll for a contact on the editor of a full-width popup", async () => {
  const { editor, held, released } = await panEditor(380);
  expect(held).toEqual([[editor]]);
  expect(released).toEqual([[editor]]);
});

it("takes no Android scroll hold under a narrow popup", async () => {
  const { held, released } = await panEditor(240);
  expect(held).toEqual([]);
  expect(released).toEqual([]);
});
