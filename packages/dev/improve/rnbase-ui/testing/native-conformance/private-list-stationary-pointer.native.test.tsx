import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Text/Text");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness({ viewFocus: true });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { NavigationFixture } =
  require("#private-list-navigation-fixture") as typeof import("#private-list-navigation-fixture");
const surface = 1;
const node = (id: string) => fabric.find(surface, id);
const mouse = (id: string, x: number, y: number, pointerId = 1) =>
  fabric.dispatch(surface, id, "topPointerMove", {
    pointerType: "mouse",
    pointerId,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
  });
function expectSelected(index: number, selected: boolean) {
  expect(node("item-" + index)?.props).toMatchObject({ accessibilityState: { selected } });
}

async function keyboardOpen(sampleReference = true) {
  const onNavigate = jest.fn();
  await React.act(async () => {
    fabric.renderer.render(
      <NavigationFixture onNavigate={onNavigate} pointerLeavesToPopup />,
      surface,
      null,
      true,
    );
  });
  // Stock Fabric supplies window coordinates. Two samples can identify a
  // stationary mouse even though neither sample contains movementX/movementY.
  if (sampleReference) await mouse("reference", 30, 20);
  await fabric.dispatch(surface, "reference", "topKeyDown", { key: "ArrowDown" });
  expectSelected(0, true);
  expect(fabric.dispatchCommand.mock.calls.map(([host, cmd]) => [host.tag, cmd])).toContainEqual([
    node("item-0")?.tag,
    "focus",
  ]);
  await fabric.dispatch(surface, "item-0", "topFocus");
  onNavigate.mockClear();
  fabric.dispatchCommand.mockClear();
  return onNavigate;
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  fabric.dispatchCommand.mockClear();
});

describe("useListNavigation (WebKit)", () => {
  it("ignores stationary mousemove events fired when the list scrolls beneath the pointer", async () => {
    const onNavigate = await keyboardOpen();
    await mouse("item-1", 30, 20);
    expectSelected(0, true);
    expectSelected(1, false);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(fabric.dispatchCommand).not.toHaveBeenCalled();
    await mouse("item-1", 40, 30);
    expect(onNavigate.mock.calls).toEqual([[1]]);
    expectSelected(1, true);
    expect(fabric.dispatchCommand.mock.calls.map(([host, cmd]) => [host.tag, cmd])).toEqual([
      [node("item-1")?.tag, "focus"],
    ]);
  });

  it("keeps keyboard modality when a stationary pointermove fires on the floating element", async () => {
    const onNavigate = await keyboardOpen();
    await mouse("floating", 30, 20);
    await mouse("item-1", 30, 20);
    await fabric.dispatch(surface, "item-0", "topPointerLeave", {
      pointerType: "mouse",
      pointerId: 1,
      relatedTarget: node("floating")?.tag,
    });
    expectSelected(0, true);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(fabric.dispatchCommand).not.toHaveBeenCalled();
  });
});

it("lets a mouse with no previous sample take focus on its first item move", async () => {
  const onNavigate = await keyboardOpen(false);
  await mouse("item-1", 30, 20);
  expect(onNavigate.mock.calls).toEqual([[1]]);
  expectSelected(1, true);
});

it("keeps different mouse pointer IDs independent at the same coordinates", async () => {
  const onNavigate = await keyboardOpen();
  await mouse("item-1", 30, 20, 2);
  expect(onNavigate.mock.calls).toEqual([[1]]);
  expectSelected(1, true);
});

it("preserves the public Menu keyboard highlight when a stationary move changes targets", async () => {
  const { Menu } = require("@rnbase-ui/react/menu") as typeof import("@rnbase-ui/react/menu");
  const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
  const highlighted = jest.fn();
  await React.act(async () => {
    fabric.renderer.render(
      <PortalHost>
        <Menu.Root modal={false} onItemHighlighted={(item) => highlighted(item?.id)}>
          <Menu.Trigger testID="trigger">Actions</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup testID="menu">
                <Menu.Item id="one" testID="one">
                  One
                </Menu.Item>
                <Menu.Item id="two" testID="two">
                  Two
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
  await mouse("trigger", 30, 20);
  await fabric.dispatch(surface, "trigger", "topKeyDown", { key: "ArrowDown" });
  expect(node("one")).toBeDefined();
  expect(highlighted.mock.calls).toContainEqual(["one"]);
  highlighted.mockClear();
  await mouse("two", 30, 20);
  expect(highlighted).not.toHaveBeenCalled();
  await mouse("two", 40, 30);
  expect(highlighted.mock.calls).toEqual([["two"]]);
});
