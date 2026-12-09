import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Popover } from "@rnbase-ui/react/popover";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, findNodeHandle } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeBubble,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

const mockFocusPopupView = jest.fn<void, [unknown, number, boolean?, boolean?]>();

jest.mock("react-native", () => {
  const native = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  const tags = new WeakMap<object, number>();
  let nextTag = 0;
  const name = "RnbaseHardwareKeyScope";
  function Scope(props: Record<string, unknown>) {
    return React.createElement(native.View, { ...props, testID: "native-keyboard-scope" });
  }
  return new Proxy(native, {
    get(target, key, receiver) {
      if (key === "Platform") return { ...native.Platform, OS: "android" };
      if (key === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (component: string) => component === name,
          getViewManagerConfig: (component: string) =>
            component === name ? { NativeProps: { popupViewFocus: "boolean" } } : null,
        };
      }
      if (key === "requireNativeComponent") {
        return (component: string) =>
          component === name ? Scope : native.requireNativeComponent(component);
      }
      if (key === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          if (!tags.has(host)) tags.set(host, ++nextTag);
          return tags.get(host);
        };
      }
      if (key === "codegenNativeCommands") {
        return (options: { supportedCommands: string[] }) =>
          options.supportedCommands.includes("focusPopupView")
            ? {
                focusPopupView: (...args: Parameters<typeof mockFocusPopupView>) =>
                  mockFocusPopupView(...args),
              }
            : native.codegenNativeCommands(options);
      }
      return Reflect.get(target, key, receiver);
    },
  });
});

afterEach(async () => {
  await flushOverlayCloseFocus();
  mockFocusPopupView.mockClear();
});

describe("<Dialog.Popup /> handoff from closing <Popover.Close />", () => {
  it("focuses the modal Dialog initialFocus target via scope without Popover stealing focus back", async () => {
    const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent").mockClear();
    function App() {
      const [dialogOpen, setDialogOpen] = React.useState(false);
      const sourceAction = React.useRef<React.ComponentRef<typeof Popover.Close>>(null);
      const childAction = React.useRef<React.ComponentRef<typeof Dialog.Close>>(null);
      return (
        <>
          <Popover.Root>
            <Popover.Trigger testID="parent-reference">Open parent</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner testID="parent-floating-positioner">
                <Popover.Popup testID="parent-floating" initialFocus={sourceAction}>
                  <Popover.Close
                    ref={sourceAction}
                    testID="parent-floating-reference"
                    onPress={() => setDialogOpen(true)}
                  >
                    Open Dialog
                  </Popover.Close>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <Dialog.Root open={dialogOpen} onOpenChange={setDialogOpen}>
            <Dialog.Portal keepMounted>
              <Dialog.Backdrop />
              <Dialog.Viewport>
                <Dialog.Popup testID="child-popup" initialFocus={childAction}>
                  <Dialog.Close ref={childAction} testID="child-reference">
                    Close Dialog
                  </Dialog.Close>
                </Dialog.Popup>
              </Dialog.Viewport>
            </Dialog.Portal>
          </Dialog.Root>
        </>
      );
    }

    await renderUnderPortalHost(<App />);
    await fireEvent.press(screen.getByTestId("parent-reference"));
    await placeNestedFixturePopover("Open parent", "parent-floating");
    await waitFor(() => expect(screen.getByTestId("parent-floating-reference")).toBeTruthy());

    const opener = screen.getByTestId("parent-floating-reference");
    const triggerHost = nativePublicHost(screen.getByTestId("parent-reference"));
    await nativeBubble(opener, "onFocusCapture", { nativeEvent: {} });
    await nativeBubble(opener, "onFocus", { nativeEvent: {} });

    requests.mockClear();
    mockFocusPopupView.mockClear();

    // The test renderer's hosts don't implement containment. Keyboard scopes contain everything and
    // the kept-mounted Dialog popup only knows that the Popover's trigger is outside it.
    for (const scope of screen.getAllByTestId("native-keyboard-scope", {
      includeHiddenElements: true,
    })) {
      Object.defineProperty(nativePublicHost(scope), "contains", {
        configurable: true,
        value: () => true,
      });
    }
    Object.defineProperty(
      nativePublicHost(screen.getByTestId("child-popup", { includeHiddenElements: true })),
      "contains",
      {
        configurable: true,
        value: (other: unknown) => (other === triggerHost ? false : undefined),
      },
    );

    await fireEvent.press(opener);
    expect(screen.queryByTestId("parent-floating")).toBeNull();
    const childAction = await screen.findByTestId("child-reference");
    const childActionHost = nativePublicHost(childAction);
    const childActionTag = findNodeHandle(childActionHost);

    await flushOverlayCloseFocus();

    // Closing the parent Popover must not steal focus back to parent-reference while Dialog is open.
    expect(requests.mock.calls.some(([target]) => target === triggerHost)).toBe(false);
    expect(mockFocusPopupView.mock.calls.some(([, tag]) => tag === childActionTag)).toBe(true);

    requests.mockClear();
    const escape = await nativeBubble(childAction, "onKeyDown", {
      key: "Escape",
      nativeEvent: { key: "Escape" },
    });
    expect(escape.defaultPrevented).toBe(true);
    await waitFor(() => expect(screen.queryByTestId("child-popup")).toBeNull());
    await waitFor(() => {
      const [target, event] = requests.mock.calls.at(-1) ?? [];
      expect(event === "focus" && target === triggerHost).toBe(true);
    });
  });
});
