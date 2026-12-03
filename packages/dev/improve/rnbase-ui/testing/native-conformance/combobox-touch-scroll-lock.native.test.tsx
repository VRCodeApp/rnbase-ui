import * as React from "react";
import { fabric, openTouchPopup, surface, touch } from "#popup-touch-scroll-fixture";

jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");

function mount(width: number, modal = true) {
  return openTouchPopup(
    width,
    <Combobox.Root modal={modal} items={["Apple"]}>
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
}

async function checkEditorPan(width: number, modal: boolean, held: boolean) {
  const boundary = await mount(width, modal);
  const editor = fabric.renderer.getPublicInstanceFromRootTag(surface).getElementById("editor");
  expect(editor?.tagName).toBe("RN:TextInput");
  await touch("topTouchStart", 2, "editor");
  const holds = fabric.setIsJSResponder.mock.calls.filter(([, enable, block]) => enable && block);
  expect(holds.map(([node]) => node.tag)).toEqual(held ? [boundary] : []);
  await touch("topTouchCancel", 2, "editor");
  if (held) expect(fabric.setIsJSResponder).toHaveBeenCalledWith(holds[0]![0], false, true);
  expect(fabric.find(surface, "list")).toBeDefined();
}

describe("<Combobox.Root />", () => {
  describe("scroll locking", () => {
    describe("touch scroll lock", () => {
      it("applies scroll lock when a touch-opened popup covers the viewport width", async () => {
        await checkEditorPan(380, true, true);
      });
      it("does not apply scroll lock when a touch-opened popup is narrower than the viewport", async () => {
        await checkEditorPan(240, true, false);
      });
    });
  });
});

it("leaves a wide nonmodal Combobox editor free to pan", async () => {
  await checkEditorPan(380, false, false);
});
