import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Drawer } from "@rnbase-ui/react/drawer";
import { PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, findNodeHandle, Text, View } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeBubble,
  nativePointer,
  nativePublicHost,
  placeNestedFixturePopover,
} from "#overlay-fixture";

const mockFocusDialogTarget = jest.fn();
const mockFocusPopoverTarget = jest.fn();

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const scopeName = "RnbaseHardwareKeyScope";
  const tags = new WeakMap<object, number>();
  let nextTag = 40;
  return new Proxy(native, {
    get(target, name, receiver) {
      if (name === "Platform") return { ...native.Platform, OS: "android" };
      if (name === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (viewName: string) =>
            viewName === scopeName || native.UIManager.hasViewManagerConfig(viewName),
          getViewManagerConfig: (viewName: string) =>
            viewName === scopeName
              ? { NativeProps: { dialogKeyboardMode: "String", popoverFocusTag: "number" } }
              : native.UIManager.getViewManagerConfig(viewName),
        };
      }
      if (name === "requireNativeComponent") {
        return (viewName: string) =>
          viewName === scopeName
            ? (props: Record<string, unknown>) =>
                react.createElement(native.View, { ...props, testID: "hardware-scope" })
            : native.requireNativeComponent(viewName);
      }
      if (name === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          const tag = tags.get(host) ?? ++nextTag;
          tags.set(host, tag);
          return tag;
        };
      }
      if (name === "codegenNativeCommands") {
        return (options: { supportedCommands: string[] }) => {
          if (options.supportedCommands.includes("focusDialogTarget")) {
            return { focusDialogTarget: (...args: unknown[]) => mockFocusDialogTarget(...args) };
          }
          if (options.supportedCommands.includes("focusPopoverTarget")) {
            return { focusPopoverTarget: (...args: unknown[]) => mockFocusPopoverTarget(...args) };
          }
          return native.codegenNativeCommands(options);
        };
      }
      return Reflect.get(target, name, receiver);
    },
  });
});

const scopes = () => screen.getAllByTestId("hardware-scope", { includeHiddenElements: true });

describe("Android Popover focus bridge", () => {
  it("registers the popup and requests Android input focus for its initially selected button", async () => {
    mockFocusPopoverTarget.mockClear();
    function Example({ open }: { open: boolean }) {
      return (
        <PortalHost>
          <Popover.Root open={open}>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal keepMounted>
              <Popover.Positioner testID="popover-positioner">
                <Popover.Popup testID="popover">
                  <Button testID="hide-button">Hide</Button>
                  <Input testID="editor" />
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </PortalHost>
      );
    }
    const { rerender } = await render(<Example open />);
    await placeNestedFixturePopover("Open", "popover");
    const popupTag = findNodeHandle(nativePublicHost(screen.getByTestId("popover")));
    const buttonTag = findNodeHandle(nativePublicHost(screen.getByTestId("hide-button")));
    const scope = scopes()[0]!;
    const scopeHost = nativePublicHost(scope);
    expect(scope).toHaveProp("popoverFocusTag", popupTag);
    await waitFor(() => {
      expect(mockFocusPopoverTarget).toHaveBeenCalledTimes(1);
      const [receiver, popup, target] = mockFocusPopoverTarget.mock.calls[0]!;
      expect(receiver === scopeHost).toBe(true);
      expect([popup, target]).toEqual([popupTag, buttonTag]);
    });

    await rerender(<Example open={false} />);
    expect(scopes()[0]?.props.popoverFocusTag).toBeUndefined();
    expect(mockFocusPopoverTarget).toHaveBeenCalledTimes(1);
  });
});

async function expectPlatformFocus(target: ReturnType<typeof nativePublicHost>, fallback: boolean) {
  const scope = nativePublicHost(scopes()[0]!);
  await waitFor(() => {
    expect(mockFocusDialogTarget).toHaveBeenCalledTimes(1);
    const [receiver, tag, promoted] = mockFocusDialogTarget.mock.calls[0]!;
    expect(receiver === scope).toBe(true);
    expect(tag).toBe(findNodeHandle(target));
    expect(promoted).toBe(fallback);
  });
}

describe("Android Dialog keyboard bridge", () => {
  beforeEach(() => mockFocusDialogTarget.mockClear());

  it("requests the mounted popup fallback and disarms the retained scope when closed", async () => {
    function UnderHost({ open }: { open: boolean }) {
      return (
        <PortalHost>
          <Dialog.Root open={open} modal="trap-focus">
            <Dialog.Portal keepMounted>
              <Dialog.Popup testID="popup">Short content</Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </PortalHost>
      );
    }
    const { rerender } = await render(<UnderHost open />);
    const popup = screen.getByTestId("popup");
    const scope = scopes()[0]!;
    expect(scope).toHaveProp("dialogKeyboardMode", "trap");
    expect(scope).toHaveProp("keyBindings", ["Escape"]);
    await expectPlatformFocus(nativePublicHost(popup), true);
    await rerender(<UnderHost open={false} />);
    expect(scopes()[0]?.props.dialogKeyboardMode).toBeUndefined();
    expect(scopes()[0]).toHaveProp("keyBindings", []);
    expect(mockFocusDialogTarget).toHaveBeenCalledTimes(1);
  });

  it("retains explicit editor focus and suppresses platform focus when requested", async () => {
    const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    function Editor({ suppress }: { suppress: boolean }) {
      const editor = React.useRef<React.ComponentRef<typeof Input>>(null);
      return (
        <Dialog.Root defaultOpen modal="trap-focus">
          <Dialog.Portal>
            <Dialog.Popup initialFocus={suppress ? false : editor}>
              <Input ref={editor} testID={suppress ? "editor-suppressed" : "editor"} />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      );
    }
    const { rerender } = await render(
      <PortalHost>
        <Editor suppress={false} />
      </PortalHost>,
    );
    const input = nativePublicHost(screen.getByTestId("editor"));
    await waitFor(() =>
      expect(
        requests.mock.calls.some(([target, event]) => target === input && event === "focus"),
      ).toBe(true),
    );
    requests.mockClear();
    await rerender(
      <PortalHost>
        <Editor key="suppressed" suppress />
      </PortalHost>,
    );
    await flushOverlayCloseFocus();
    expect(screen.getByTestId("editor-suppressed")).toBeOnTheScreen();
    expect(requests).not.toHaveBeenCalled();
    expect(mockFocusDialogTarget).not.toHaveBeenCalled();
  });

  it("requests the eligible button after native keyboard activation", async () => {
    const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    await render(
      <PortalHost>
        <Dialog.Root modal="trap-focus">
          <Dialog.Trigger testID="trigger">Open</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Popup
              testID="popup"
              ref={(host) => {
                if (host && !host.contains) {
                  // The renderer's View ref lacks Fabric's native ancestry method.
                  Object.defineProperty(host, "contains", {
                    configurable: true,
                    value: (candidate: unknown) =>
                      screen
                        .getByTestId("popup")
                        .queryAll((node) => node.props.testID === "eligible")
                        .some((node) => nativePublicHost(node) === candidate),
                  });
                }
              }}
            >
              <Button disabled>Disabled</Button>
              <Button testID="eligible">Eligible</Button>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>,
    );
    const trigger = screen.getByTestId("trigger");
    const native = nativePublicHost(trigger);
    await fireEvent(trigger, "click", {
      type: "click",
      target: native,
      currentTarget: native,
      nativeEvent: {},
    });
    const target = nativePublicHost(await screen.findByTestId("eligible"));
    await waitFor(() =>
      expect(
        requests.mock.calls.some(([host, event]) => host === target && event === "focus"),
      ).toBe(true),
    );
    await expectPlatformFocus(target, false);
  });

  it("marks a nested modal boundary and preserves the Popover keyboard policy", async () => {
    await render(
      <PortalHost>
        <Dialog.Root defaultOpen modal="trap-focus">
          <Dialog.Portal>
            <Dialog.Popup testID="outer" initialFocus={false}>
              <Popover.Root defaultOpen>
                <Popover.Portal>
                  <Popover.Positioner>
                    <Popover.Popup initialFocus={false}>
                      <Text>Popover</Text>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
              <Dialog.Root defaultOpen>
                <Dialog.Portal>
                  <Dialog.Popup initialFocus={false}>Inner</Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>,
    );
    expect(scopes().map((scope) => scope.props.dialogKeyboardMode)).toEqual([
      "trap",
      undefined,
      "modal",
    ]);
    expect(scopes().map((scope) => scope.props.keyBindings)).toEqual([
      ["Escape"],
      ["Escape"],
      ["Escape"],
    ]);
    expect(mockFocusDialogTarget).not.toHaveBeenCalled();
  });

  it("keeps modal dialog backdrops non-focusable so hardware Tab skips them", async () => {
    await render(
      <PortalHost>
        <Dialog.Root defaultOpen modal>
          <Dialog.Portal>
            <Dialog.Backdrop testID="user-backdrop" />
            <Dialog.Popup testID="popup">
              <Dialog.Close testID="close">Close</Dialog.Close>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>,
    );
    const userBackdrop = screen.getByTestId("user-backdrop", { includeHiddenElements: true });
    expect(userBackdrop).toHaveProp("focusable", false);
    const presentationBackdrops = scopes()[0]!.queryAll(
      (node) =>
        node.props.role === "presentation" && typeof node.props.onPointerUpCapture === "function",
    );
    expect(presentationBackdrops).toHaveLength(2);
    for (const backdrop of presentationBackdrops) {
      expect(backdrop).toHaveProp("focusable", false);
    }
  });

  it.each([
    ["a modal", true, "modal"],
    ["a trap-focus", "trap-focus", "trap"],
    ["a non-modal", false, undefined],
  ] as const)("arms %s Drawer scope with the matching Tab policy", async (_, modal, mode) => {
    await render(
      <PortalHost>
        <Drawer.Root defaultOpen modal={modal}>
          <Drawer.Portal>
            <Drawer.Popup>
              <Drawer.Close>Close</Drawer.Close>
            </Drawer.Popup>
          </Drawer.Portal>
        </Drawer.Root>
      </PortalHost>,
    );
    expect(scopes()[0]?.props.dialogKeyboardMode).toBe(mode);
  });

  it.each([
    ["trap-focus", "trap-focus"],
    ["modal", true],
  ] as const)(
    "recovers %s popup focus when Android pointerdown hits a Text child of a removed focused button",
    async (_, modal) => {
      function RemoveOnDown() {
        const [show, setShow] = React.useState(true);
        return (
          <PortalHost>
            <Dialog.Root defaultOpen modal={modal}>
              <Dialog.Portal>
                <Dialog.Popup testID="popup">
                  {show ? (
                    <Button testID="remove" onPointerDown={() => setShow(false)}>
                      <Text testID="remove-label">Remove</Text>
                    </Button>
                  ) : (
                    <Text>Removed</Text>
                  )}
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </PortalHost>
        );
      }
      await render(<RemoveOnDown />);
      const popup = screen.getByTestId("popup");
      const popupHost = nativePublicHost(popup);
      const remove = screen.getByTestId("remove");
      const removeHost = nativePublicHost(remove);
      const label = screen.getByTestId("remove-label");
      const labelHost = nativePublicHost(label);
      Object.defineProperty(popupHost, "contains", {
        configurable: true,
        value: (node: unknown) => node === removeHost || node === labelHost,
      });
      Object.defineProperty(removeHost, "contains", {
        configurable: true,
        value: (node: unknown) => node === labelHost,
      });
      await nativeBubble(remove, "onFocusCapture", { nativeEvent: {} });
      // Android enters touch mode and blurs the Button before pointerdown arrives on its Text child.
      await nativeBubble(remove, "onBlurCapture", { nativeEvent: {} });
      mockFocusDialogTarget.mockClear();
      Object.defineProperty(removeHost, "isConnected", { configurable: true, value: false });
      await fireEvent(popup, "pointerDown", {
        target: labelHost,
        currentTarget: popupHost,
        nativeEvent: { pointerType: "mouse", pointerId: 1 },
      });
      await fireEvent(remove, "pointerDown", {
        target: labelHost,
        currentTarget: removeHost,
        nativeEvent: { pointerType: "mouse", pointerId: 1 },
      });
      // A frame can run between the two events on a busy host, so each may request focus.
      await waitFor(() => expect(mockFocusDialogTarget).toHaveBeenCalled());
      const scope = nativePublicHost(scopes()[0]!);
      for (const [receiver, tag, promoted] of mockFocusDialogTarget.mock.calls) {
        expect(receiver === scope).toBe(true);
        expect(tag).toBe(findNodeHandle(popupHost));
        expect(promoted).toBe(true);
      }
    },
  );
});

function WrappedPopup({
  trap,
  contents,
  open,
}: {
  trap?: boolean;
  contents: boolean;
  open?: boolean;
}) {
  return (
    <PortalHost>
      <Button testID="outside-before">Outside before</Button>
      <Dialog.Root open={open} defaultOpen={trap} modal={trap ? "trap-focus" : false}>
        {!trap && <Dialog.Trigger testID="trigger">Open</Dialog.Trigger>}
        <Dialog.Portal>
          <View style={contents ? { display: "contents" } : { padding: 4 }}>
            <Dialog.Popup testID="dialog-popup">
              <Input testID={trap ? "first-input" : "dialog-input"} />
              <Button testID="second-button">{trap ? "Second" : "Close"}</Button>
            </Dialog.Popup>
          </View>
        </Dialog.Portal>
      </Dialog.Root>
      <Button testID="outside-after">Outside after</Button>
    </PortalHost>
  );
}

async function openWithMouse() {
  const trigger = screen.getByTestId("trigger");
  await nativePointer(trigger, "pointerDown", { pointerType: "mouse", button: 0, buttons: 1 });
  await fireEvent.press(trigger, { nativeEvent: { pointerType: "mouse" } });
}

async function expectFocusRequest(
  id: string,
  requests: jest.SpiedFunction<typeof AccessibilityInfo.sendAccessibilityEvent>,
) {
  const host = nativePublicHost(await screen.findByTestId(id));
  await waitFor(() => {
    expect(requests.mock.calls.map(([target, event]) => [target === host, event])).toEqual([
      [true, "focus"],
    ]);
  });
}

describe("<Dialog.Popup />", () => {
  describe("display: contents ancestors", () => {
    beforeEach(flushOverlayCloseFocus);

    it("keeps initial focus working when the popup is wrapped by a display: contents ancestor", async () => {
      const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
      await render(<WrappedPopup contents />);
      expect(screen.queryByTestId("dialog-popup")).toBeNull();
      expect(requests).toHaveBeenCalledTimes(0);

      await openWithMouse();
      const popup = await screen.findByTestId("dialog-popup");
      expect(popup.parent).toHaveStyle({ display: "contents" });
      await expectFocusRequest("dialog-input", requests);
    });

    it("keeps trap-focus tab cycling inside the popup when wrapped by a display: contents ancestor", async () => {
      const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
      await render(<WrappedPopup trap contents />);

      const popup = screen.getByTestId("dialog-popup");
      expect(popup.parent).toHaveStyle({ display: "contents" });
      const trap = scopes().find((scope) => scope.props.dialogKeyboardMode === "trap");
      expect(trap).toBeDefined();
      const descendants = trap!.queryAll((node) => node.props.testID != null);
      expect(descendants.map((node) => node.props.testID)).toEqual(
        expect.arrayContaining(["dialog-popup", "first-input", "second-button"]),
      );
      expect(descendants.some((node) => node.props.testID.startsWith("outside-"))).toBe(false);
      await expectFocusRequest("first-input", requests);
    });

    it("keeps first editor focus inside a native layout-only ancestor", async () => {
      const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
      await render(<WrappedPopup contents={false} />);
      await openWithMouse();
      const popup = await screen.findByTestId("dialog-popup");
      expect(popup.parent).toHaveStyle({ padding: 4 });
      await expectFocusRequest("dialog-input", requests);
    });

    it("does not reapply initially open editor focus on a programmatic reopen", async () => {
      const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
      const { rerender } = await render(<WrappedPopup trap contents open />);
      await expectFocusRequest("first-input", requests);

      await rerender(<WrappedPopup trap contents open={false} />);
      await waitFor(() => expect(screen.queryByTestId("dialog-popup")).toBeNull());
      await flushOverlayCloseFocus();
      requests.mockClear();

      await rerender(<WrappedPopup trap contents open />);
      await expectFocusRequest("dialog-popup", requests);
    });
  });
});
