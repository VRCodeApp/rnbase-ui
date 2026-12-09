import * as React from "react";
import { createFabricHarness } from "@-/dev.improve.rnbase-ui.testing.native";
import type { KeyDownEvent, TextInputProps } from "react-native";

jest.unmock("react-native/Libraries/Components/View/View");
jest.unmock("react-native/Libraries/Components/View/ViewNativeComponent");
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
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
const { TextInput, TurboModuleRegistry, View } =
  require("react-native") as typeof import("react-native");
const { Dialog } = require("@rnbase-ui/react/dialog") as typeof import("@rnbase-ui/react/dialog");
const { Input } = require("@rnbase-ui/react/input") as typeof import("@rnbase-ui/react/input");
const { PortalHost } = require("@rnbase-ui/react/host") as typeof import("@rnbase-ui/react/host");
const { Combobox } =
  require("@rnbase-ui/react/combobox") as typeof import("@rnbase-ui/react/combobox");
const StockEditor = TextInput as React.ComponentType<
  TextInputProps & { onKeyDown?: (event: KeyDownEvent) => void }
>;
const runtime = globalThis as typeof globalThis & { RN$Bridgeless?: boolean };
const surface = 1;
const originalBridgeless = runtime.RN$Bridgeless;
const realModule = TurboModuleRegistry.get;
const prepare = jest.fn(() => "test-presenter");
const bindEditor = jest.fn();

beforeEach(() => {
  runtime.RN$Bridgeless = true;
  jest
    .spyOn(TurboModuleRegistry, "get")
    .mockImplementation((name) =>
      name === "RnbasePopupEditorEscape" ? ({ prepare, bindEditor } as never) : realModule(name),
    );
});

afterEach(async () => {
  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  runtime.RN$Bridgeless = originalBridgeless;
});

function mount(node: React.ReactNode) {
  return React.act(async () => fabric.renderer.render(node, surface, null, true));
}

function scopeTags() {
  const scopes: (string | null)[] = [];
  type Node = NonNullable<ReturnType<typeof fabric.find>>;
  function visit(node: Node) {
    if (node.name === "RnbasePopupEditorEscapeScope") scopes.push(node.props?.nativeID ?? null);
    node.children.forEach(visit);
  }
  visit(fabric.find(surface, "root")!);
  return scopes;
}

const send = (id: string, data = {}) =>
  fabric.dispatchNode(fabric.find(surface, id)!, "topKeyDown", {
    key: "Escape",
    rnbasePopupEditorEscape: true,
    ...data,
  });

it("routes from the original editor through popup veto and separate close attempts", async () => {
  const order: string[] = [];
  let veto = "editor";
  await mount(
    <View testID="root">
      <PortalHost>
        <Dialog.Root
          open
          onOpenChange={(_, details) => {
            order.push(details.reason);
            details.cancel();
          }}
        >
          <Dialog.Portal>
            <Dialog.Popup
              onKeyDown={(event) => {
                order.push("popup");
                if (veto === "popup") event.preventBaseUIHandler();
              }}
            >
              <StockEditor
                testID="editor"
                onKeyDown={(event) => {
                  order.push("editor");
                  if (veto === "editor") event.preventDefault();
                }}
              />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>
      <StockEditor testID="outside" onKeyDown={() => order.push("outside")} />
    </View>,
  );
  expect(scopeTags()).toEqual(["test-presenter|trap"]);
  await send("editor");
  expect(order).toEqual(["editor", "popup"]);
  veto = "popup";
  await send("editor");
  expect(order.splice(0)).toEqual(["editor", "popup", "editor", "popup"]);
  veto = "";
  await send("editor", { isComposing: true });
  await send("editor", { shiftKey: true });
  expect(order.splice(0)).toEqual(["editor", "popup", "editor", "popup"]);
  await send("editor");
  await send("editor");
  await send("outside");
  expect(order).toEqual([
    "editor",
    "popup",
    "escape-key",
    "editor",
    "popup",
    "escape-key",
    "outside",
  ]);
});

it("arms an external Combobox editor and calls its own handler before dismissal", async () => {
  const order: string[] = [];
  let veto = true;
  await mount(
    <View testID="root">
      <Combobox.Root
        open
        items={["Apple"]}
        onOpenChange={(_, details) => order.push(details.reason)}
      >
        <Combobox.Input
          testID="combo"
          onKeyDown={(event) => {
            order.push("editor");
            if (veto) event.preventDefault();
          }}
        />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>{() => null}</Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </View>,
  );
  expect(bindEditor).toHaveBeenCalledWith(expect.any(String), fabric.find(surface, "combo")!.tag);
  await send("combo");
  expect(order).toEqual(["editor"]);
  veto = false;
  await send("combo");
  expect(order).toEqual(["editor", "editor", "escape-key"]);
});

it("binds list arrows only to the open editable single-line Combobox and honors caller cancellation", async () => {
  const bindListEditor = jest.fn();
  jest
    .mocked(TurboModuleRegistry.get)
    .mockImplementation((name) =>
      name === "RnbasePopupEditorEscape"
        ? ({ prepare, bindEditor, bindListEditor } as never)
        : realModule(name),
    );
  const keyDown = jest.fn();
  const show = (open: boolean, multiline: boolean, readOnly: boolean, veto: boolean) =>
    mount(
      <View testID="root">
        <Combobox.Root open={open} readOnly={readOnly} items={["Apple", "Banana"]}>
          <Combobox.Input
            testID="combo"
            multiline={multiline}
            onKeyPress={(event) => {
              if (veto) event.preventDefault();
            }}
            onKeyDown={keyDown}
          />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>{() => null}</Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </View>,
    );
  await show(true, false, false, true);
  const editor = fabric.find(surface, "combo")!;
  expect(bindListEditor).toHaveBeenCalledWith(expect.any(String), editor.tag);
  const press = () => fabric.dispatchNode(editor, "topKeyPress", { key: "ArrowDown" });
  await press();
  expect(keyDown).toHaveBeenCalledTimes(0);
  await show(true, false, false, false);
  await press();
  expect(keyDown).toHaveBeenCalledTimes(1);
  expect(keyDown.mock.calls[0][0].key).toBe("ArrowDown");
  bindListEditor.mockClear();
  bindEditor.mockClear();
  await show(true, true, false, false);
  expect(bindEditor).toHaveBeenCalledWith(expect.any(String), null);
  await show(true, true, true, false);
  await show(true, false, true, false);
  await show(false, false, true, false);
  await show(false, false, false, false);
  expect(bindListEditor).toHaveBeenCalledTimes(0);
});

it("binds list arrows to a Combobox editor inside its popup and closes once per Escape", async () => {
  const bindListEditor = jest.fn();
  jest
    .mocked(TurboModuleRegistry.get)
    .mockImplementation((name) =>
      name === "RnbasePopupEditorEscape"
        ? ({ prepare, bindEditor, bindListEditor } as never)
        : realModule(name),
    );
  const changes: string[] = [];
  const keyDown = jest.fn();
  await mount(
    <View testID="root">
      <PortalHost>
        <Combobox.Root
          open
          items={["Apple", "Banana"]}
          onOpenChange={(_, details) => changes.push(details.reason)}
        >
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Input testID="combo" onKeyDown={keyDown} />
                <Combobox.List>{() => null}</Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </PortalHost>
    </View>,
  );
  const editor = fabric.find(surface, "combo")!;
  expect(bindListEditor).toHaveBeenCalledWith(expect.any(String), editor.tag);
  await fabric.dispatchNode(editor, "topKeyPress", { key: "ArrowDown" });
  expect(keyDown.mock.calls.map(([event]) => event.key)).toEqual(["ArrowDown"]);
  await send("combo");
  expect(changes).toEqual(["escape-key"]);
});

it("closes an external editor's popup on its Tab binding unless the caller cancels", async () => {
  const changes: string[] = [];
  let veto = true;
  await mount(
    <View testID="root">
      <Combobox.Root
        open
        items={["Apple", "Banana"]}
        onOpenChange={(_, details) => changes.push(details.reason)}
      >
        <Combobox.Input
          testID="combo"
          onKeyPress={(event) => {
            if (veto) event.preventDefault();
          }}
        />
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.List>{() => null}</Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </View>,
  );
  const editor = fabric.find(surface, "combo")!;
  const press = (payload: object) => fabric.dispatchNode(editor, "topKeyPress", payload);
  await press({ key: "Tab", rnbasePopupEditorTab: true });
  expect(changes).toEqual([]);
  veto = false;
  // Only the binding's key replaces UIKit's default action.
  await press({ key: "Tab" });
  expect(changes).toEqual([]);
  await press({ key: "Tab", rnbasePopupEditorTab: true });
  expect(changes).toEqual(["focus-out"]);
});

it("closes a popup editor's popup on Tab and Shift+Tab", async () => {
  const changes: string[] = [];
  const shifted: boolean[] = [];
  await mount(
    <View testID="root">
      <PortalHost>
        <Combobox.Root
          open
          items={["Apple", "Banana"]}
          onOpenChange={(_, details) => changes.push(details.reason)}
        >
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Input
                  testID="combo"
                  onKeyDown={(event) =>
                    shifted.push((event as unknown as { shiftKey: boolean }).shiftKey)
                  }
                />
                <Combobox.List>{() => null}</Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </PortalHost>
    </View>,
  );
  const editor = fabric.find(surface, "combo")!;
  const press = (shiftKey: boolean) =>
    fabric.dispatchNode(editor, "topKeyPress", {
      key: "Tab",
      shiftKey,
      rnbasePopupEditorTab: true,
    });
  await press(false);
  await press(true);
  expect(shifted).toEqual([false, true]);
  expect(changes).toEqual(["focus-out", "focus-out"]);
});

it("arms only the innermost open popup and rearms the parent after a separate close", async () => {
  const changes: string[] = [];
  function Nested() {
    const [innerOpen, setInnerOpen] = React.useState(true);
    return (
      <Dialog.Root open onOpenChange={() => changes.push("parent")}>
        <Dialog.Portal>
          <Dialog.Popup>
            <StockEditor testID="parent" />
            <Dialog.Root
              open={innerOpen}
              onOpenChange={(next) => {
                changes.push("inner");
                setInnerOpen(next);
              }}
            >
              <Dialog.Portal>
                <Dialog.Popup>
                  <StockEditor testID="inner" />
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  await mount(
    <View testID="root">
      <PortalHost>
        <Nested />
      </PortalHost>
    </View>,
  );
  expect(scopeTags()).toEqual([null, "test-presenter|trap"]);
  await send("parent");
  expect(changes).toEqual([]);
  await send("inner");
  expect(changes).toEqual(["inner"]);
  await send("parent");
  expect(changes).toEqual(["inner", "parent"]);
});

it("keeps the stock tree on a binary without the escape view", async () => {
  jest
    .mocked(TurboModuleRegistry.get)
    .mockImplementation((name) => (name === "RnbasePopupEditorEscape" ? null : realModule(name)));
  const accessible = jest.fn();
  await mount(
    <View testID="root">
      <PortalHost>
        <Dialog.Root open>
          <Dialog.Portal>
            <Dialog.Popup>
              <StockEditor testID="editor" onAccessibilityEscape={accessible} />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>
    </View>,
  );
  expect(scopeTags()).toEqual([]);
  await fabric.dispatchNode(fabric.find(surface, "editor")!, "topAccessibilityEscape");
  expect(accessible).toHaveBeenCalledTimes(1);
});

const tab = (id: string, shiftKey = false) =>
  fabric.dispatchNode(fabric.find(surface, id)!, "topKeyDown", { key: "Tab", shiftKey });

async function focusEditor(id: string) {
  await fabric.dispatchNode(fabric.find(surface, id)!, "topFocus", {});
  await React.act(async () => TextInput.State.focusTextInput(refs.get(id)!));
  fabric.dispatchCommand.mockClear();
}

const focused = () =>
  fabric.dispatchCommand.mock.calls
    .filter(([, name]) => name === "focus")
    .map(([node]) => (node as unknown as { props: { testID?: string } }).props.testID);

const refs = new Map<string, React.ComponentRef<typeof TextInput>>();
const editorRef = (id: string) => (node: React.ComponentRef<typeof TextInput> | null) => {
  if (node) refs.set(id, node);
};

function TrapExample({ modal, veto }: { modal: boolean | "trap-focus"; veto?: boolean }) {
  return (
    <View testID="root">
      <PortalHost>
        <Dialog.Root open modal={modal}>
          <Dialog.Portal>
            <Dialog.Popup initialFocus={false}>
              <Input testID="first" ref={editorRef("first") as never} />
              <Input
                testID="second"
                ref={editorRef("second") as never}
                onKeyDown={(event) => veto && event.preventDefault()}
              />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>
    </View>
  );
}

it.each([true, "trap-focus"] as const)(
  "cycles Tab and Shift+Tab inside a Dialog with modal=%s",
  async (modal) => {
    await mount(<TrapExample modal={modal} />);
    expect(scopeTags()).toEqual(["test-presenter|trap"]);
    for (const [from, shiftKey, to] of [
      ["first", false, "second"],
      ["second", false, "first"],
      ["first", true, "second"],
      ["second", true, "first"],
    ] as const) {
      await focusEditor(from);
      await tab(from, shiftKey);
      expect(focused()).toEqual([to]);
    }
  },
);

it("leaves Tab alone in a nonmodal Dialog and after the editor cancels it", async () => {
  await mount(<TrapExample modal={false} />);
  expect(scopeTags()).toEqual(["test-presenter"]);
  await focusEditor("first");
  await tab("first");
  expect(focused()).toEqual([]);

  await React.act(async () => fabric.renderer.stopSurface(surface));
  fabric.reset();
  await mount(<TrapExample modal veto />);
  await focusEditor("second");
  await tab("second");
  expect(focused()).toEqual([]);
});
