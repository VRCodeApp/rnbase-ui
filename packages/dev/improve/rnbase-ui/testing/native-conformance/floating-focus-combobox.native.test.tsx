import * as React from "react";
import { registerSharedHelper } from "#shared-upstream";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, findNodeHandle, TextInput, View } from "react-native";
import {
  deliverAcceptedNativeFocus as deliverFocus,
  deliverPressEvent,
  flushOverlayCloseFocus,
  focusFixtureInput,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const name = "RnbaseHardwareKeyScope";
  const tags = new WeakMap<object, number>();
  let nextTag = 0;
  return new Proxy(native, {
    get(target, key, receiver) {
      if (key === "Platform") return { ...native.Platform, OS: "android" };
      if (key === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (component: string) => component === name,
          getViewManagerConfig: (component: string) =>
            component === name
              ? { NativeProps: { dialogKeyboardMode: "String", comboboxTabBindings: "Array" } }
              : null,
        };
      }
      if (key === "requireNativeComponent") {
        return (component: string) =>
          component === name
            ? (props: Record<string, unknown>) =>
                react.createElement(native.View, { ...props, testID: "hardware-scope" })
            : native.requireNativeComponent(component);
      }
      if (key === "codegenNativeCommands") {
        return (options: { supportedCommands: string[] }) =>
          options.supportedCommands.includes("focusDialogTarget")
            ? { focusDialogTarget: (...args: unknown[]) => mockFocusDialogTarget(...args) }
            : native.codegenNativeCommands(options);
      }
      if (key === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          if (!tags.has(host)) tags.set(host, ++nextTag);
          return tags.get(host);
        };
      }
      return Reflect.get(target, key, receiver);
    },
  });
});

const mockFocusDialogTarget = jest.fn();
const hidden = { includeHiddenElements: true };
const node = (id: string) => screen.getByTestId(id, hidden);
type Node = ReturnType<typeof node>;
type Change = Combobox.Root.ChangeEventDetails;

async function tab(from: Node, shiftKey = false) {
  const nativeEvent = { key: "Tab", shiftKey };
  const key = await nativeBubble(from, "onKeyDown", { key: "Tab", nativeEvent });
  expect(key.defaultPrevented).toBe(false);
}

async function setupCombobox(
  modal: boolean,
  initialFocus: boolean,
  controls: boolean,
  veto = false,
) {
  const changes = jest.fn<void, [boolean, Change]>((open, details) => {
    if (!open && veto) details.cancel();
  });
  const focused = jest.fn();
  const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
  mockFocusDialogTarget.mockClear();
  await renderUnderPortalHost(
    <>
      <Combobox.Root modal={modal} items={["one"]} onOpenChange={changes}>
        <Combobox.Input testID="input" onFocus={focused} />
        <Combobox.Portal>
          <Combobox.Positioner testID="positioner">
            <Combobox.Popup
              testID="floating"
              initialFocus={initialFocus}
              ref={(host) => {
                if (host && !host.contains) {
                  // Supply the rendered ancestry for the Fabric command's containment check.
                  Object.defineProperty(host, "contains", {
                    configurable: true,
                    value: (candidate: unknown) =>
                      node("floating")
                        .queryAll(({ props }) => props.testID != null)
                        .some((child) => nativePublicHost(child) === candidate),
                  });
                }
              }}
            >
              {controls ? (
                <>
                  <Button testID="one" onFocus={focused}>
                    One
                  </Button>
                  <Button testID="two" onFocus={focused}>
                    Two
                  </Button>
                </>
              ) : (
                <Combobox.List>
                  <Combobox.Item value="one" testID="one">
                    One
                  </Combobox.Item>
                </Combobox.List>
              )}
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
      <Button testID="after" onFocus={focused}>
        Outside
      </Button>
    </>,
  );
  const editor = node("input");
  const after = node("after");
  measureNestedFixtureAnchor(editor);
  let pointerId = 0;

  async function open() {
    const blurEditor = await focusFixtureInput(editor);
    await accept(editor);
    const contact = {
      pointerType: "mouse",
      pointerId: ++pointerId,
      button: 0,
      pageX: 24,
      pageY: 18,
    };
    const down = { ...contact, type: "pointerdown", buttons: 1 };
    await nativeBubble(editor, "onPointerDown", { nativeEvent: down });
    await nativeBubble(editor, "onPointerUp", {
      nativeEvent: { ...contact, type: "pointerup", buttons: 0 },
    });
    await nativeBubble(editor, "onClick", {
      nativeEvent: { ...contact, type: "click", buttons: 0 },
    });
    expect(changes.mock.lastCall?.[0]).toBe(true);
    expect(changes.mock.lastCall?.[1].event).toBe(down);
    await fireEvent.layout(node("positioner"), { x: 0, y: 0, width: 128, height: 72 });
    await flushOverlayCloseFocus();
    return { blurEditor, popup: node("floating") };
  }

  async function accept(target: Node) {
    const count = focused.mock.calls.length;
    const event = await deliverFocus(target);
    expect(focused).toHaveBeenCalledTimes(count + 1);
    expect(focused.mock.lastCall?.[0].target === nativePublicHost(target)).toBe(true);
    return event;
  }

  async function leaveEditor(blurEditor: () => Promise<void>) {
    await blurEditor();
    // Fabric can deliver the editor blur without the destination. Closure must
    // await the accepted outside host, instead of firing twice for blur and focus.
    await nativeBubble(editor, "onBlur", { nativeEvent: { type: "blur" } });
  }

  return { open, accept, leaveEditor, changes, requests, editor, after };
}

describe("FloatingFocusManager", () => {
  describe("JSDOM-only coverage: combobox, focus return, hover and tabIndex scenarios", () => {
    it("trapped combobox prevents focus moving outside floating element", async () => {
      const combo = await setupCombobox(true, true, true);
      const { blurEditor, popup } = await combo.open();
      try {
        const one = node("one");
        const two = node("two");
        const traps = screen
          .getAllByTestId("hardware-scope", hidden)
          .filter((scope) => scope.props.dialogKeyboardMode === "trap");
        expect(traps).toHaveLength(1);
        expect(traps[0]!.queryAll(({ props }) => ["one", "two"].includes(props.testID))).toEqual([
          one,
          two,
        ]);
        expect(
          traps[0]!.queryAll(({ props }) => ["input", "after"].includes(props.testID)),
        ).toHaveLength(0);
        expect(combo.requests).toHaveBeenCalledTimes(1);
        expect(combo.requests.mock.lastCall?.[0] === nativePublicHost(one)).toBe(true);
        expect(mockFocusDialogTarget).toHaveBeenCalledTimes(1);
        expect(mockFocusDialogTarget.mock.lastCall?.slice(1)).toEqual([
          findNodeHandle(nativePublicHost(one)),
          false,
        ]);
        await combo.leaveEditor(blurEditor);
        // The packed JVM counterpart supplies these actual Android destinations.
        await combo.accept(one);
        await tab(one);
        await combo.accept(two);
        await tab(two);
        await combo.accept(one);
        expect(node("floating")).toBe(popup);
        expect(combo.changes.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
          [true, "input-press"],
        ]);
      } finally {
        await blurEditor();
      }
    });

    it("untrapped combobox creates non-modal focus management", async () => {
      const combo = await setupCombobox(false, false, true);
      const { blurEditor, popup } = await combo.open();
      try {
        expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(combo.editor)).toBe(
          true,
        );
        expect(combo.requests).not.toHaveBeenCalled();
        expect(mockFocusDialogTarget).not.toHaveBeenCalled();
        const scopes = screen.getAllByTestId("hardware-scope", hidden);
        expect(scopes.some((scope) => scope.props.dialogKeyboardMode === "trap")).toBe(false);
        expect(scopes.flatMap((scope) => scope.props.comboboxTabBindings ?? [])).toEqual([
          {
            inputTag: findNodeHandle(nativePublicHost(combo.editor)),
            popupTag: findNodeHandle(nativePublicHost(popup)),
          },
        ]);
        expect(combo.after).toBeVisible();
        await tab(combo.editor);
        await combo.leaveEditor(blurEditor);
        const one = node("one");
        await combo.accept(one);
        expect(node("floating")).toBe(popup);
        await tab(one, true);
        await focusFixtureInput(combo.editor);
        await combo.accept(combo.editor);
        expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(combo.editor)).toBe(
          true,
        );
        expect(node("floating")).toBe(popup);
        expect(combo.changes).toHaveBeenCalledTimes(1);
      } finally {
        await blurEditor();
      }
    });

    it("focus is placed on element with floating props when floating element is a wrapper", async () => {
      const changes = jest.fn();
      const activated = jest.fn();
      const focused = jest.fn();
      const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
      await renderUnderPortalHost(
        <Popover.Root modal onOpenChange={changes}>
          <Popover.Trigger onClick={activated}>Open</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner testID="outer">
              <Popover.Popup testID="inner" onFocus={focused}>
                <Popover.Close
                  testID="dismiss"
                  disabled
                  render={(props) => <View {...props} focusable={false} />}
                >
                  Dismiss
                </Popover.Close>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const trigger = screen.getByRole("button", { name: "Open" });
      measureNestedFixtureAnchor(trigger);
      const contact = { pointerType: "mouse", pointerId: 1, button: 0, pageX: 24, pageY: 18 };
      await deliverPressEvent(trigger, "PointerDown", { ...contact, buttons: 1 });
      await deliverPressEvent(trigger, "PointerUp", { ...contact, buttons: 0 });
      const click = { ...contact, type: "click", buttons: 0 };
      await fireEvent.press(trigger, { nativeEvent: click });
      await fireEvent.layout(node("outer"), { x: 0, y: 0, width: 128, height: 72 });
      await waitFor(() => expect(screen.getByTestId("inner")).toBeVisible());
      await flushOverlayCloseFocus();
      const outer = node("outer");
      const inner = node("inner");
      expect(inner).toHaveProp("role", "dialog");
      expect(inner).toHaveProp("accessibilityViewIsModal", true);
      expect(node("dismiss")).toHaveProp("focusable", false);
      expect(outer.queryAll((item) => item === inner)).toHaveLength(1);
      expect(requests).toHaveBeenCalledTimes(1);
      expect(requests.mock.lastCall?.[0] === nativePublicHost(inner)).toBe(true);
      expect(changes).toHaveBeenCalledTimes(1);
      expect(activated).toHaveBeenCalledTimes(1);
      expect(changes.mock.lastCall?.[1].event).toBe(activated.mock.lastCall?.[0].nativeEvent);
      expect(changes.mock.lastCall?.[1].event).toMatchObject(click);
      await deliverFocus(inner);
      expect(focused).toHaveBeenCalledTimes(1);
      expect(focused.mock.lastCall?.[0].target === nativePublicHost(inner)).toBe(true);
      expect(node("inner")).toBe(inner);
    });

    async function verifyExits(cycles: number) {
      const combo = await setupCombobox(true, false, false);
      let previousPopup: Node | undefined;
      for (let cycle = 0; cycle < cycles; cycle += 1) {
        const { blurEditor, popup } = await combo.open();
        expect(popup).not.toBe(previousPopup);
        expect(node("input")).toBe(combo.editor);
        expect(node("after")).toBe(combo.after);
        expect(node("one")).toHaveProp("focusable", false);
        expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(combo.editor)).toBe(
          true,
        );
        expect(combo.changes).toHaveBeenCalledTimes(2 * cycle + 1);
        await tab(combo.editor);
        await combo.leaveEditor(blurEditor);
        expect(node("floating")).toBe(popup);
        expect(combo.changes).toHaveBeenCalledTimes(2 * cycle + 1);
        const focus = await combo.accept(combo.after);
        expect(combo.changes).toHaveBeenCalledTimes(2 * cycle + 2);
        expect(combo.changes.mock.lastCall?.[0]).toBe(false);
        expect(combo.changes.mock.lastCall?.[1].reason).toBe("focus-out");
        expect(combo.changes.mock.lastCall?.[1].event).toBe(focus);
        await waitFor(() => expect(screen.queryByTestId("floating", hidden)).toBeNull());
        await flushOverlayCloseFocus();
        expect(TextInput.State.currentlyFocusedInput()).toBeNull();
        expect(combo.requests).not.toHaveBeenCalled();
        expect(combo.changes).toHaveBeenCalledTimes(2 * cycle + 2);
        previousPopup = popup;
      }
    }

    it("floating element closes upon tabbing out of modal combobox", () => verifyExits(1));

    it("untrapped typeable combobox closes on second tab sequence (click -> tab -> click -> tab)", () =>
      verifyExits(2));
  });
});

describe("native Combobox focus transitions", () => {
  it("reports a single canceled focus-out and leaves the accepted outside control focused", async () => {
    const combo = await setupCombobox(true, false, false, true);
    const { blurEditor, popup } = await combo.open();
    await tab(combo.editor);
    await combo.leaveEditor(blurEditor);
    const focus = await combo.accept(combo.after);
    await flushOverlayCloseFocus();
    expect(combo.changes).toHaveBeenCalledTimes(2);
    expect(combo.changes.mock.lastCall?.[1].event).toBe(focus);
    expect(combo.changes.mock.lastCall?.[1].isCanceled).toBe(true);
    expect(node("floating")).toBe(popup);
    expect(combo.requests).not.toHaveBeenCalled();
  });
});

const droppedMarkKey = require("#combobox-dropped-mark-key") as {
  focusedTag: number;
  key: string;
};

registerSharedHelper(
  "src/combobox/root/ComboboxRoot.test.tsx",
  "popupConformanceTests",
  { Combobox },
  {
    nativeOnly: true,
    nativeFile: "floating-focus-combobox.native.test.tsx",
    registerNative({
      createComponent,
      render,
    }: {
      createComponent(props: {
        root: { defaultOpen: boolean; onOpenChange: (open: boolean, details: Change) => void };
        trigger: { "data-testid": string };
        popup: { "data-testid": string };
      }): React.ReactElement;
      render(element: React.ReactElement): Promise<unknown>;
    }) {
      describe("Popup conformance", () => {
        describe("IME dismissal", () => {
          it("dismisses after a composition is dropped without compositionend", async () => {
            const changes = jest.fn();
            await render(
              createComponent({
                root: { defaultOpen: true, onOpenChange: changes },
                trigger: { "data-testid": "trigger" },
                popup: { "data-testid": "popup" },
              }),
            );
            const editor = node("trigger");
            const blur = await focusFixtureInput(editor);
            try {
              const tag = findNodeHandle(nativePublicHost(editor));
              const scopes = screen
                .getAllByTestId("hardware-scope", hidden)
                .filter((scope) => scope.props.inputTag === tag);
              expect(scopes).toHaveLength(1);
              expect(scopes[0]).toHaveProp("keyBindings", expect.arrayContaining(["Escape"]));
              expect(TextInput.State.currentlyFocusedInput() === nativePublicHost(editor)).toBe(
                true,
              );
              expect(node("popup")).toBeVisible();
              expect(changes).not.toHaveBeenCalled();

              // PopupImeEscapeTest obtains this release from the stock input connection and
              // key scope after the mark drops. Only the surface-local React tag changes.
              const nativeEvent = { ...droppedMarkKey, focusedTag: tag };
              await act(() => scopes[0]!.props.onHardwareKey({ nativeEvent }));
              expect(changes.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
                [false, "escape-key"],
              ]);
              expect(changes.mock.calls[0]![1].event).toBe(nativeEvent);
              await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
            } finally {
              await blur();
            }
          });
        });
      });
    },
  },
);

function editorScopes(editor: Node) {
  const tag = findNodeHandle(nativePublicHost(editor));
  return screen
    .queryAllByTestId("hardware-scope", hidden)
    .filter((scope) => scope.props.inputTag === tag);
}

async function pressEditorSpace(editor: Node) {
  const scopes = editorScopes(editor);
  expect(scopes).toHaveLength(1);
  expect(scopes[0]).toHaveProp("keyBindings", expect.arrayContaining(["EmptyEditor+Space"]));
  await nativeBubble(scopes[0], "onHardwareKey", {
    nativeEvent: {
      focusedTag: findNodeHandle(nativePublicHost(editor)),
      key: " ",
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      repeat: false,
    },
  });
}

it("keeps Android Space in an empty open Combobox from changing text without a highlight", async () => {
  const select = jest.fn();
  const changeText = jest.fn();
  const changeOpen = jest.fn();
  const root = await renderUnderPortalHost<React.ComponentProps<typeof Combobox.Root>>(
    <Combobox.Root
      open
      inputValue=""
      items={["one"]}
      onValueChange={select}
      onInputValueChange={changeText}
      onOpenChange={changeOpen}
    >
      <Combobox.Input testID="input" />
      <Combobox.List>
        <Combobox.Item value="one">One</Combobox.Item>
      </Combobox.List>
    </Combobox.Root>,
  );
  const editor = node("input");
  const blur = await focusFixtureInput(editor);
  const keys = () => editorScopes(editor).flatMap((scope) => scope.props.keyBindings as string[]);
  try {
    expect(editor.props["aria-activedescendant"]).toBeUndefined();
    await pressEditorSpace(editor);
    expect(select).not.toHaveBeenCalled();
    expect(changeText).not.toHaveBeenCalled();
    expect(changeOpen).not.toHaveBeenCalled();
    expect(editor).toHaveProp("value", "");
    await root.setProps({ open: true, inputValue: "o" });
    expect(keys()).toContain("Escape");
    expect(keys()).not.toContain("EmptyEditor+Space");
    await root.setProps({ open: true, inputValue: "", readOnly: true });
    expect(keys()).not.toContain("EmptyEditor+Space");
    await root.setProps({ open: false, inputValue: "" });
    expect(keys()).not.toContain("EmptyEditor+Space");
  } finally {
    await blur();
  }
});

registerSharedHelper(
  "src/combobox/root/ComboboxRoot.test.tsx",
  "popupListConformanceTests",
  { Combobox, pressEditorSpace },
  { nativeFile: "floating-focus-combobox.native.test.tsx" },
);
