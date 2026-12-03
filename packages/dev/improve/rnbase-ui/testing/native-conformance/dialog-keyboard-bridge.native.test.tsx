import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, findNodeHandle, Text } from "react-native";
import { flushOverlayCloseFocus, nativePublicHost } from "#overlay-fixture";

const mockFocusDialogTarget = jest.fn();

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
              ? { NativeProps: { dialogKeyboardMode: "String" } }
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
        return (options: { supportedCommands: string[] }) =>
          options.supportedCommands.includes("focusDialogTarget")
            ? { focusDialogTarget: (...args: unknown[]) => mockFocusDialogTarget(...args) }
            : native.codegenNativeCommands(options);
      }
      return Reflect.get(target, name, receiver);
    },
  });
});

const scopes = () => screen.getAllByTestId("hardware-scope", { includeHiddenElements: true });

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
});
