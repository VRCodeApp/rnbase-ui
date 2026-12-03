import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/Text/Text");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness();
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { NumberField } =
  require("@rnbase-ui/react/number-field") as typeof import("@rnbase-ui/react/number-field");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { View, Text } = require("react-native") as typeof import("react-native");
const surface = 1;
const find = (id: string) => fabric.find(surface, id);

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
});

async function mount() {
  const commit = jest.fn();
  const close = jest.fn();
  const change = jest.fn();
  const click = jest.fn();
  await React.act(async () => {
    fabric.renderer.render(
      <PortalHost>
        <View testID="outside" onClick={(event) => click(event.nativeEvent)} />
        <Dialog.Root
          defaultOpen
          modal={false}
          onOpenChange={(open, details) => {
            if (!open) close(details.reason, details.event);
          }}
        >
          <Dialog.Trigger>Open</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup testID="dialog">
              <NumberField.Root
                defaultValue={100}
                onValueChange={(value, details) => change(value, details.reason)}
                onValueCommitted={(value, details) => commit(value, details.reason, details.event)}
              >
                <NumberField.ScrubArea testID="scrub">
                  <Text>Amount</Text>
                </NumberField.ScrubArea>
                <NumberField.Input testID="editor" accessibilityLabel="Amount" />
              </NumberField.Root>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>,
      surface,
      null,
      true,
    );
  });
  return { commit, close, click, change };
}

function touch(id: string, phase: "topTouchStart" | "topTouchMove" | "topTouchEnd", x = 20) {
  const contact = {
    identifier: 0,
    target: find(id)?.tag,
    pageX: x,
    pageY: 15,
    locationX: x,
    locationY: 15,
    timestamp: Date.now(),
  };
  return fabric.dispatch(surface, id, phase, {
    ...contact,
    touches: phase === "topTouchEnd" ? [] : [contact],
    changedTouches: [contact],
  });
}

function mouse(id: string, phase: "topPointerDown" | "topPointerUp" | "topClick") {
  return fabric.dispatch(surface, id, phase, {
    pointerType: "mouse",
    pointerId: 1,
    button: 0,
    buttons: phase === "topPointerDown" ? 1 : 0,
  });
}

describe("<Dialog.Root />", () => {
  // The upstream callback mounts the contained-trigger fixture for each parameter.
  describe.each([
    { name: "contained triggers" },
    { name: "detached triggers" },
    { name: "multiple detached triggers" },
  ])("when using $name", () => {
    describe("pointerdown removal", () => {
      it("dismisses on first outside click after NumberField scrub interaction (pointer lock path)", async () => {
        const { commit, close, click, change } = await mount();
        const dialogTag = find("dialog")?.tag;
        expect(dialogTag).toBeDefined();
        await mouse("scrub", "topPointerDown");
        await touch("scrub", "topTouchStart");
        expect(fabric.setIsJSResponder).toHaveBeenCalledWith(
          expect.objectContaining({ tag: find("scrub")?.tag }),
          true,
          true,
        );
        await mouse("outside", "topPointerUp");
        await touch("outside", "topTouchEnd");
        expect(commit.mock.calls).toEqual([
          [100, "scrub", expect.objectContaining({ target: find("outside")?.tag })],
        ]);
        expect(change).not.toHaveBeenCalled();
        expect(close).not.toHaveBeenCalled();
        expect(find("dialog")?.tag).toBe(dialogTag);
        await fabric.dispatch(surface, "outside", "topClick", {});
        expect(close).toHaveBeenCalledTimes(1);
        expect(close.mock.calls[0][0]).toBe("outside-press");
        expect(close.mock.calls[0][1]).toBe(click.mock.calls[0][0]);
        expect(find("dialog")).toBeUndefined();
      });
    });
  });
});

it("commits the scrub across host boundaries and ignores its pointer-backed compatibility click", async () => {
  const { commit, close, click, change } = await mount();
  await mouse("scrub", "topPointerDown");
  await touch("scrub", "topTouchStart");
  await touch("outside", "topTouchMove", 40);
  await mouse("outside", "topPointerUp");
  await touch("outside", "topTouchEnd", 40);
  expect(change).toHaveBeenCalledTimes(1);
  const [[value, reason]] = change.mock.calls;
  expect(value).toBeGreaterThan(100);
  expect(reason).toBe("scrub");
  expect(commit.mock.calls).toEqual([
    [value, "scrub", expect.objectContaining({ target: find("outside")?.tag })],
  ]);
  await mouse("outside", "topClick");
  expect(close).not.toHaveBeenCalled();
  expect(find("dialog")).toBeDefined();
  await fabric.dispatch(surface, "outside", "topClick", {});
  expect(close.mock.calls).toEqual([["outside-press", click.mock.lastCall?.[0]]]);
  expect(find("dialog")).toBeUndefined();
});
