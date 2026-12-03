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

async function checkClosedControlledPage(keepMounted: boolean) {
  const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
  const { ScrollView, View } = require("react-native") as typeof import("react-native");
  const commits: number[] = [];
  const arrays: string[][] = [];
  const positionerRef = jest.fn();
  const openChange = jest.fn();
  let secondCommit!: () => void;
  const rerendered = new Promise<void>((resolve) => {
    secondCommit = resolve;
  });
  function Controlled() {
    const [revision, setRevision] = React.useState(0);
    const value: string[] = [];
    React.useLayoutEffect(() => {
      commits.push(revision);
      arrays.push(value);
      if (revision === 1) secondCommit();
    });
    React.useEffect(() => setRevision(1), []);
    return (
      <Combobox.Root multiple value={value} onOpenChange={openChange}>
        <Combobox.Input id="editor" testID="editor" />
        <Combobox.Portal keepMounted={keepMounted}>
          <Combobox.Positioner ref={positionerRef} testID="positioner" />
        </Combobox.Portal>
      </Combobox.Root>
    );
  }

  // The first passive effect must schedule a distinct native commit, as in the source.
  fabric.renderer.render(
    <PortalHost>
      <ScrollView nativeID="page" testID="page">
        <View testID="page-surface" />
        <Controlled />
      </ScrollView>
    </PortalHost>,
    surface,
    null,
    true,
  );
  await rerendered;
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect(commits).toEqual([0, 1]);
  expect(arrays).toEqual([[], []]);
  expect(arrays[0]).not.toBe(arrays[1]);
  expect(positionerRef.mock.calls.some(([host]) => host != null)).toBe(keepMounted);
  const doc = fabric.renderer.getPublicInstanceFromRootTag(surface);
  expect(doc.getElementById("page")?.contains(doc.getElementById("editor")!)).toBe(true);
  expect(fabric.find(surface, "page")?.props).not.toEqual(
    expect.objectContaining({ scrollEnabled: false }),
  );
  await touch("topTouchStart", 1, "page-surface");
  await touch("topTouchCancel", 1, "page-surface");
  expect(
    fabric.setIsJSResponder.mock.calls.filter(([, enabled, block]) => enabled && block),
  ).toEqual([]);
  expect(openChange).not.toHaveBeenCalled();
}

describe("<Combobox.Positioner />", () => {
  it("should not lock body scroll when controlled value={[]} triggers a re-render", async () => {
    await checkClosedControlledPage(false);
  });
});

it("leaves the enclosing ScrollView free when the closed controlled positioner is kept mounted", async () => {
  await checkClosedControlledPage(true);
});
