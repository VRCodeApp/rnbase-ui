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

const fabric = createFabricHarness({ getBoundingClientRect: () => [0, 0, 100, 40] });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { PointerPopupFixture } =
  require("#private-pointer-popup-fixture") as typeof import("#private-pointer-popup-fixture");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Select } = require("@rnbase-ui/react/select") as typeof import("@rnbase-ui/react/select");
const surface = 1;

const find = (id: string) => fabric.find(surface, id);
const dispatch = (id: string, phase: string, payload?: object) =>
  fabric.dispatch(surface, id, phase, payload);
const mount = (element: React.ReactElement) =>
  React.act(async () => fabric.renderer.render(element, surface, null, true));
const tick = (ms: number) => React.act(() => jest.advanceTimersByTimeAsync(ms));

function pointer(
  id: string,
  phase: "topPointerDown" | "topPointerUp" | "topPointerCancel" | "topClick",
  {
    pointerType = "mouse",
    pointerId = 1,
    button = 0,
    isPrimary = true,
    x = 20,
    timestamp = Date.now(),
  } = {},
) {
  return dispatch(id, phase, {
    pointerId,
    timestamp,
    pointerType,
    isPrimary,
    button,
    buttons: phase === "topPointerDown" ? (button === 2 ? 2 : 1) : 0,
    pageX: x,
    pageY: 15,
    clientX: x,
    clientY: 15,
    screenX: x,
    screenY: 15,
    pressure: phase === "topPointerDown" ? 0.5 : 0,
    width: 1,
    height: 1,
  });
}

function responder(id: string, phase: "topTouchStart" | "topTouchEnd" | "topTouchCancel", x = 20) {
  const contact = {
    target: find(id)?.tag,
    identifier: 0,
    locationX: x,
    locationY: 15,
    pageX: x,
    pageY: 15,
    timestamp: Date.now(),
  };
  return dispatch(id, phase, {
    ...contact,
    touches: phase === "topTouchStart" ? [contact] : [],
    changedTouches: [contact],
  });
}

beforeEach(() => jest.useFakeTimers({ doNotFake: ["queueMicrotask"] }));
afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  jest.useRealTimers();
});

describe("useClick", () => {
  it("opens from the mousedown event path", async () => {
    const changes = jest.fn();
    await mount(
      <PointerPopupFixture directClick click={{ event: "mousedown" }} onOpenChange={changes} />,
    );
    expect(find("floating")).toBeUndefined();

    await pointer("reference", "topPointerDown");
    expect(find("floating")).toBeDefined();
    expect(changes).toHaveBeenCalledWith(
      true,
      expect.objectContaining({
        event: expect.objectContaining({ pointerType: "mouse", buttons: 1 }),
        reason: "trigger-press",
      }),
    );
    await pointer("reference", "topPointerUp");
    await pointer("reference", "topClick");
    expect(find("floating")).toBeDefined();
    expect(changes).toHaveBeenCalledTimes(1);

    await pointer("reference", "topPointerDown");
    await pointer("reference", "topPointerCancel");
    await pointer("reference", "topClick");
    expect(find("floating")).toBeUndefined();
    expect(changes.mock.calls.map(([open]) => open)).toEqual([true, false]);
  });

  it("closes from the mousedown event path", async () => {
    const changes = jest.fn();
    await mount(
      <PointerPopupFixture initialOpen click={{ event: "mousedown" }} onOpenChange={changes} />,
    );
    await responder("reference", "topTouchStart");
    await pointer("reference", "topPointerDown");
    expect(find("floating")).toBeUndefined();

    await pointer("reference", "topPointerUp", { x: 22 });
    // Pressability can also route an untyped responder activation for the same mouse contact.
    await responder("reference", "topTouchEnd", 22);
    await pointer("reference", "topClick", { x: 22 });
    expect(find("floating")).toBeUndefined();
    expect(changes.mock.calls.map(([open]) => open)).toEqual([false]);
    expect(changes.mock.calls[0]?.[1].event.buttons).toBe(1);
  });

  it("ignores the click event after mousedown when event is mousedown-only", async () => {
    const changes = jest.fn();
    await mount(
      <PointerPopupFixture
        directClick
        click={{ event: "mousedown-only" }}
        onOpenChange={changes}
      />,
    );

    await pointer("reference", "topPointerDown");
    await pointer("reference", "topPointerUp");
    await pointer("reference", "topClick");
    expect(find("floating")).toBeDefined();
    await pointer("reference", "topClick", { pointerId: 2 });
    expect(find("floating")).toBeDefined();
    expect(changes.mock.calls.map(([open]) => open)).toEqual([true]);
  });

  it("delays touch opening from the deferred mousedown event path", async () => {
    const touch = { pointerType: "touch", pointerId: 2 };
    const changes = jest.fn();
    await mount(
      <PointerPopupFixture
        click={{ event: "mousedown", touchOpenDelay: 100 }}
        onOpenChange={changes}
      />,
    );
    await pointer("reference", "topPointerDown", touch);
    await responder("reference", "topTouchStart");
    await tick(100);
    expect(find("floating")).toBeUndefined();
    await pointer("reference", "topPointerCancel", touch);
    await responder("reference", "topTouchCancel");
    await tick(100);
    expect(changes).not.toHaveBeenCalled();

    await pointer("reference", "topPointerDown", touch);
    await responder("reference", "topTouchStart");
    await pointer("reference", "topPointerUp", touch);
    await responder("reference", "topTouchEnd");
    await tick(99);
    expect(find("floating")).toBeUndefined();
    await tick(1);
    expect(find("floating")).toBeDefined();
    expect(changes.mock.calls[0]?.[1].event.changedTouches).toHaveLength(1);

    await pointer("reference", "topPointerDown", touch);
    await responder("reference", "topTouchStart");
    await pointer("reference", "topPointerUp", touch);
    await responder("reference", "topTouchEnd");
    expect(find("floating")).toBeUndefined();
    await pointer("reference", "topPointerDown");
    expect(find("floating")).toBeDefined();
    expect(changes.mock.calls.map(([open]) => open)).toEqual([true, false, true]);
  });
});

it("retains legacy responder and keyboard activation while ignoring secondary mouse down", async () => {
  const changes = jest.fn();
  await mount(<PointerPopupFixture click={{ event: "mousedown" }} onOpenChange={changes} />);
  await pointer("reference", "topPointerDown", { button: 2 });
  await pointer("reference", "topPointerUp", { button: 2 });
  await pointer("reference", "topPointerDown", { isPrimary: false });
  await pointer("reference", "topPointerUp", { isPrimary: false });
  expect(changes).not.toHaveBeenCalled();

  await dispatch("reference", "topPointerDown", { pointerType: "mouse", button: 0, buttons: 0 });
  expect(changes).not.toHaveBeenCalled();
  await responder("reference", "topTouchStart");
  await dispatch("reference", "topPointerUp", {
    pointerType: "mouse",
    button: 0,
    pageX: 20,
    pageY: 15,
  });
  await responder("reference", "topTouchEnd");
  expect(changes).toHaveBeenCalledTimes(1);
  expect(changes.mock.calls[0]?.[1].event.changedTouches).toHaveLength(1);

  await dispatch("reference", "topClick", { key: "Enter" });
  expect(changes.mock.calls.map(([open]) => open)).toEqual([true, false]);

  await mount(
    <PointerPopupFixture
      key="legacy"
      directClick
      click={{ event: "mousedown-only" }}
      onOpenChange={changes}
    />,
  );
  await dispatch("reference", "topClick", { pointerType: "mouse", pointerId: 2, button: 0 });
  expect(changes.mock.calls.map(([open]) => open)).toEqual([true, false, true]);
});

it("keeps the Select, Menu and Combobox trigger opening contacts owned by their public components", async () => {
  const changes = jest.fn();
  const components = [
    <Select.Root key="select" modal={false} onOpenChange={changes}>
      <Select.Trigger testID="trigger">Select</Select.Trigger>
    </Select.Root>,
    <Menu.Root key="menu" modal={false} onOpenChange={changes}>
      <Menu.Trigger testID="trigger">Menu</Menu.Trigger>
    </Menu.Root>,
    <Combobox.Root key="combobox" onOpenChange={changes}>
      <Combobox.Trigger testID="trigger">Combobox</Combobox.Trigger>
    </Combobox.Root>,
  ];
  for (const component of components) {
    changes.mockClear();
    await mount(<PortalHost>{component}</PortalHost>);
    await pointer("trigger", "topPointerDown");
    expect(changes).toHaveBeenCalledTimes(1);
    expect(changes).toHaveBeenLastCalledWith(
      true,
      expect.objectContaining({
        reason: "trigger-press",
        event: expect.objectContaining({ buttons: 1 }),
      }),
    );
    await responder("trigger", "topTouchStart");
    await pointer("trigger", "topPointerUp");
    await responder("trigger", "topTouchEnd");
    await pointer("trigger", "topClick");
    expect(changes.mock.calls.map(([open]) => open)).toEqual([true]);

    await pointer("trigger", "topPointerDown");
    expect(changes.mock.calls.map(([open]) => open)).toEqual([true]);
    await responder("trigger", "topTouchStart");
    await pointer("trigger", "topPointerUp");
    await responder("trigger", "topTouchEnd");
    await pointer("trigger", "topClick");
    expect(changes.mock.calls.map(([open]) => open)).toEqual([true, false]);
  }
});

it("uses the down phase of a real mouse contact on a public Menu.SubmenuTrigger", async () => {
  const changes = jest.fn();
  await mount(
    <PortalHost>
      <Menu.Root defaultOpen modal={false}>
        <Menu.Trigger>Actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup>
              <Menu.SubmenuRoot onOpenChange={changes}>
                <Menu.SubmenuTrigger openOnHover={false} testID="submenu-trigger">
                  More
                </Menu.SubmenuTrigger>
              </Menu.SubmenuRoot>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </PortalHost>,
  );
  await pointer("submenu-trigger", "topPointerDown");
  expect(changes).toHaveBeenCalledWith(
    true,
    expect.objectContaining({
      event: expect.objectContaining({ pointerType: "mouse", buttons: 1 }),
    }),
  );
  await pointer("submenu-trigger", "topPointerUp");
  await pointer("submenu-trigger", "topClick");
  expect(changes.mock.calls.map(([open]) => open)).toEqual([true]);
  await pointer("submenu-trigger", "topPointerDown");
  expect(changes.mock.calls.map(([open]) => open)).toEqual([true, false]);
});

it("uses mouse down on the mounted Combobox.Input and preserves Pressability touch", async () => {
  const changes = jest.fn();
  await mount(
    <Combobox.Root onOpenChange={changes}>
      <Combobox.Input testID="editor" />
    </Combobox.Root>,
  );
  await pointer("editor", "topPointerDown");
  expect(changes).toHaveBeenCalledWith(
    true,
    expect.objectContaining({
      reason: "input-press",
      event: expect.objectContaining({ pointerType: "mouse", buttons: 1 }),
    }),
  );
  await responder("editor", "topTouchStart");
  await pointer("editor", "topPointerUp");
  await responder("editor", "topTouchEnd");
  await pointer("editor", "topClick");
  expect(changes).toHaveBeenCalledTimes(1);

  await mount(
    <Combobox.Root key="touch" onOpenChange={changes}>
      <Combobox.Input testID="editor" />
    </Combobox.Root>,
  );
  await pointer("editor", "topPointerDown", { pointerType: "touch" });
  expect(changes).toHaveBeenCalledTimes(1);
  await responder("editor", "topTouchStart");
  expect(changes).toHaveBeenCalledTimes(2);
  expect(changes.mock.calls[1]?.[1].reason).toBe("input-press");
  await responder("editor", "topTouchEnd");
  expect(changes).toHaveBeenCalledTimes(2);
});

it("honors a canceled Combobox.Input request when its responder arrives before mouse down", async () => {
  const changes = jest.fn<
    void,
    Parameters<NonNullable<React.ComponentProps<typeof Combobox.Root>["onOpenChange"]>>
  >((_open, details) => details.cancel());
  await mount(
    <Combobox.Root onOpenChange={changes}>
      <Combobox.Input testID="editor" />
    </Combobox.Root>,
  );

  // Android can dispatch both payloads from the same MotionEvent, with touch first.
  await responder("editor", "topTouchStart");
  expect(changes).toHaveBeenCalledTimes(1);
  await pointer("editor", "topPointerDown", { pointerId: 0 });
  await pointer("editor", "topPointerUp", { pointerId: 0 });
  await responder("editor", "topTouchEnd");
  expect(changes).toHaveBeenCalledTimes(1);

  await tick(1);
  await pointer("editor", "topPointerDown", { pointerId: 0 });
  await responder("editor", "topTouchStart");
  expect(changes).toHaveBeenCalledTimes(2);
  await pointer("editor", "topPointerUp", { pointerId: 0 });
  await responder("editor", "topTouchEnd");
});
