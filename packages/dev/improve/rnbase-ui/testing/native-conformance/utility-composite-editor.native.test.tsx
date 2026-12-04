import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.unmock("react-native/Libraries/NativeComponent/NativeComponentRegistry");
jest.unmock("react-native/Libraries/ReactNative/RendererProxy");
jest.mock("react-native/Libraries/NativeComponent/BaseViewConfig", () =>
  jest.requireActual("react-native/Libraries/NativeComponent/BaseViewConfig.android"),
);

const fabric = createFabricHarness({ viewFocus: true });
require("react-native/Libraries/NativeComponent/NativeComponentRegistry").setRuntimeConfigProvider(
  () => ({ native: false, verify: false }),
);
const { TextInput, View } = require("react-native") as typeof import("react-native");
const { Toolbar } =
  require("@rnbase-ui/react/toolbar") as typeof import("@rnbase-ui/react/toolbar");
const surface = 1;

async function mount(editor: React.ReactElement) {
  await React.act(async () =>
    fabric.renderer.render(
      <Toolbar.Root orientation="horizontal">
        <Toolbar.Button testID="first" />
        <View testID="wrapper">{editor}</View>
        <Toolbar.Button testID="second" />
      </Toolbar.Root>,
      surface,
      null,
      true,
    ),
  );
}

function node(id: string) {
  const host = fabric.find(surface, id);
  if (!host) throw new Error(`Missing mounted host ${id}`);
  return host;
}

function focusRequests() {
  return fabric.dispatchCommand.mock.calls
    .filter(([, command]) => command === "focus")
    .map(([host]) => host.tag);
}

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  fabric.dispatchCommand.mockClear();
});

describe("Composite › list", () => {
  it("keeps native input behavior when the native target differs from the synthetic target", async () => {
    await mount(<Toolbar.Input testID="editor" defaultValue="abcd" />);
    expect(node("editor").props).toMatchObject({ text: "abcd", selectTextOnFocus: true });
    await fabric.dispatch(surface, "first", "topFocus");
    const keyFromEditor = () =>
      fabric.dispatch(surface, "wrapper", "topKeyDown", {
        key: "ArrowRight",
        target: node("editor").tag,
      });
    const select = (caret: number) =>
      fabric.dispatch(surface, "editor", "topSelectionChange", {
        selection: { start: caret, end: caret },
      });

    await select(1);
    fabric.dispatchCommand.mockClear();
    await keyFromEditor();
    expect(focusRequests()).toEqual([]);
    await select(4);
    await keyFromEditor();
    expect(focusRequests()).toEqual([node("second").tag]);
  });
});

it("leaves arrow keys with an unregistered stock editor inside a toolbar", async () => {
  await mount(<TextInput testID="editor" defaultValue="abcd" />);
  await fabric.dispatch(surface, "editor", "topFocus");
  await fabric.dispatch(surface, "editor", "topSelectionChange", {
    selection: { start: 1, end: 1 },
  });
  fabric.dispatchCommand.mockClear();
  await fabric.dispatch(surface, "editor", "topKeyDown", { key: "ArrowRight" });
  expect(focusRequests()).toEqual([]);
  await fabric.dispatch(surface, "wrapper", "topKeyDown", {
    key: "ArrowRight",
    target: node("editor").tag,
  });
  expect(focusRequests()).toEqual([]);
  await fabric.dispatch(surface, "first", "topFocus");
  await fabric.dispatch(surface, "first", "topKeyDown", { key: "ArrowRight" });
  expect(focusRequests()).toEqual([node("second").tag]);
});
