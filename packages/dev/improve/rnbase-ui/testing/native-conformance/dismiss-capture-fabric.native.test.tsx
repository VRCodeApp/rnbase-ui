import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { PointerEvent } from "react-native";
import stockKeys from "#popup-stock-ime-keys";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness();
const registry = require("react-native/Libraries/NativeComponent/NativeComponentRegistry");
registry.setRuntimeConfigProvider(() => ({ native: false, verify: false }));
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { TextInput, View } = require("react-native") as typeof import("react-native");
const surface = 1;

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

async function mount(child?: React.ReactNode) {
  const close = jest.fn();
  const stopped = jest.fn((event: PointerEvent) => {
    event.stopPropagation();
    return event.nativeEvent;
  });
  const stopKey = jest.fn((event: { stopPropagation(): void }) => event.stopPropagation());
  await React.act(async () => {
    fabric.renderer.render(
      <PortalHost>
        <View onPointerDown={stopped} onKeyDown={stopKey}>
          <View testID="outside" />
          <View testID="other" />
          <View testID="prevent-down" onPointerDown={(event) => event.preventDefault()} />
          <View testID="prevent-up" onPointerUp={(event) => event.preventDefault()} />
          <View testID="prevent-click" onClick={(event) => event.preventDefault()} />
        </View>
        <Dialog.Root
          defaultOpen
          modal={false}
          onOpenChange={(open, details) => {
            if (!open) close("parent", details.reason, details.event);
          }}
        >
          <Dialog.Portal>
            <Dialog.Popup testID="parent">
              <View testID="parent-inside" />
              <Dialog.Root
                defaultOpen
                modal={false}
                onOpenChange={(open, details) => {
                  if (!open) close("child", details.reason, details.event);
                }}
              >
                <Dialog.Portal>
                  <Dialog.Popup testID="child">{child}</Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>,
      surface,
      null,
      true,
    );
  });
  expect(fabric.find(surface, "parent")).toBeDefined();
  expect(fabric.find(surface, "child")).toBeDefined();
  return { close, stopped, stopKey };
}

function phase(id: string, type: string, pointerId = 1, button = 0) {
  return fabric.dispatch(surface, id, type, {
    pointerId,
    button,
    pointerType: "mouse",
    buttons: type === "topPointerDown" ? 1 << button : 0,
  });
}

async function click(id: string, pointerId = 1, button = 0) {
  await phase(id, "topPointerDown", pointerId, button);
  await phase(id, "topPointerUp", pointerId, button);
  await phase(id, "topClick", pointerId, button);
}

describe("useDismiss", () => {
  describe("default options", () => {
    it("outsidePress ignored for third party elements", async () => {
      const activated = jest.fn();
      const closed = jest.fn();
      async function render(withThirdParty: boolean) {
        await React.act(async () => {
          fabric.renderer.render(
            <View>
              <PortalHost>
                <Dialog.Root
                  defaultOpen
                  onOpenChange={(open, details) => {
                    if (!open) closed(details.reason);
                  }}
                >
                  <Dialog.Portal>
                    <Dialog.Backdrop testID="own-backdrop" />
                    <Dialog.Popup testID="modal" />
                  </Dialog.Portal>
                </Dialog.Root>
                {withThirdParty && (
                  <View testID="late-underlay" onClick={() => activated("underlay")} />
                )}
              </PortalHost>
              {withThirdParty && (
                <PortalHost>
                  <View testID="late-sibling" onClick={() => activated("sibling")} />
                </PortalHost>
              )}
            </View>,
            surface,
            null,
            true,
          );
        });
      }
      await render(false);
      const originalTag = fabric.find(surface, "modal")?.tag;
      expect(originalTag).toBeDefined();
      expect(fabric.find(surface, "late-sibling")).toBeUndefined();
      await render(true);
      await click("late-sibling");
      await click("late-underlay", 2);
      expect(activated.mock.calls).toEqual([["sibling"], ["underlay"]]);
      expect(closed).not.toHaveBeenCalled();
      expect(fabric.find(surface, "modal")?.tag).toBe(originalTag);
      await render(false);
      expect(fabric.find(surface, "late-sibling")).toBeUndefined();
      await fabric.dispatch(surface, "own-backdrop", "topClick", {});
      expect(closed.mock.calls).toEqual([["outside-press"]]);
      expect(fabric.find(surface, "modal")).toBeUndefined();
    });
  });

  describe("prop: capture", () => {
    describe("prop: capture.outsidePress", () => {
      it("when true", async () => {
        const { close, stopped } = await mount();
        await click("parent-inside");
        expect(close.mock.calls.map(([id, reason]) => [id, reason])).toEqual([
          ["child", "outside-press"],
        ]);
        expect(fabric.find(surface, "child")).toBeUndefined();
        expect(fabric.find(surface, "parent")).toBeDefined();
        await click("outside", 2);
        expect(stopped).toHaveBeenCalledTimes(1);
        expect(close).toHaveBeenCalledTimes(2);
        expect(close.mock.lastCall?.slice(0, 2)).toEqual(["parent", "outside-press"]);
        expect(close.mock.lastCall?.[2]).toBe(stopped.mock.results[0]?.value);
        expect(fabric.find(surface, "parent")).toBeUndefined();
      });
    });

    describe("prop: capture.escapeKey", () => {
      it("when false", async () => {
        const { close, stopKey } = await mount();
        const key = (id: string) => fabric.dispatch(surface, id, "topKeyDown", { key: "Escape" });
        await key("outside");
        expect(stopKey).toHaveBeenCalledTimes(1);
        expect(close).not.toHaveBeenCalled();
        await key("child");
        expect(close.mock.calls.map(([id, reason]) => [id, reason])).toEqual([
          ["child", "escape-key"],
        ]);
        expect(fabric.find(surface, "child")).toBeUndefined();
        expect(fabric.find(surface, "parent")).toBeDefined();
        await key("parent");
        expect(close.mock.calls.map(([id, reason]) => [id, reason])).toEqual([
          ["child", "escape-key"],
          ["parent", "escape-key"],
        ]);
        expect(fabric.find(surface, "parent")).toBeUndefined();
      });
    });
  });
});

it("keeps the layer open for canceled, secondary and retargeted stopped presses", async () => {
  const { close } = await mount();
  await click("parent-inside");
  close.mockClear();
  for (const target of ["prevent-down", "prevent-up", "prevent-click"]) await click(target);
  await click("outside", 2, 2);
  await phase("outside", "topPointerDown");
  await phase("other", "topPointerUp");
  await phase("outside", "topClick");
  await phase("outside", "topPointerDown");
  await phase("outside", "topPointerCancel");
  await phase("outside", "topClick");
  expect(close).not.toHaveBeenCalled();
  expect(fabric.find(surface, "parent")).toBeDefined();
  await click("outside", 3);
  expect(close).toHaveBeenCalledTimes(1);
  expect(fabric.find(surface, "parent")).toBeUndefined();
});

it("preserves nested Dialogs for a delivered process-key Escape then dismisses the child on ordinary Escape", async () => {
  const { close } = await mount(<TextInput testID="child-editor" />);
  const editor = fabric.find(surface, "child-editor")!;
  const lastChannel = { ...stockKeys.lastChannel, target: editor.tag };
  const ordinary = { ...stockKeys.escapeAfterFinish, target: editor.tag };
  await fabric.dispatchNode(editor, "topKeyDown", lastChannel);
  expect(close).not.toHaveBeenCalled();
  await fabric.dispatchNode(editor, "topKeyDown", {
    ...ordinary,
    isComposing: false,
    keyCode: 229,
  });
  expect(close).not.toHaveBeenCalled();
  expect(fabric.find(surface, "child")).toBeDefined();
  expect(fabric.find(surface, "parent")).toBeDefined();
  await fabric.dispatchNode(editor, "topKeyDown", ordinary);
  expect(close.mock.calls.map(([id, reason]) => [id, reason])).toEqual([["child", "escape-key"]]);
  expect(close.mock.calls[0]?.[2]).toMatchObject(ordinary);
  expect(fabric.find(surface, "child")).toBeUndefined();
  expect(fabric.find(surface, "parent")).toBeDefined();
});
