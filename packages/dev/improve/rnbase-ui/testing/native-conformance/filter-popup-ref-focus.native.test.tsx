import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { act, screen, waitFor } from "@testing-library/react-native";
import { findNodeHandle, View } from "react-native";
import { nativePublicHost, renderUnderPortalHost } from "#overlay-fixture";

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
                // Commands are created on import, before the mock function exists.
                focusPopupView: (...args: Parameters<typeof mockFocusPopupView>) =>
                  mockFocusPopupView(...args),
              }
            : native.codegenNativeCommands(options);
      }
      return Reflect.get(target, key, receiver);
    },
  });
});

afterEach(() => mockFocusPopupView.mockClear());

describe("filterable popup ref focus", () => {
  it.each(["Menu", "Select"] as const)(
    "asks Android for focus on the %s popup View without making it a Tab stop",
    async (family) => {
      const popup = React.createRef<React.ComponentRef<typeof View>>();
      const forwarded = jest.fn();
      const ref = (host: React.ComponentRef<typeof View> | null) => {
        popup.current = host;
        forwarded(host);
      };
      const Family = family === "Menu" ? Menu : Select;
      await renderUnderPortalHost(
        <Family.FilterProvider>
          <Family.Root open modal={false}>
            <Family.Portal>
              <Family.Positioner>
                <Family.Popup ref={ref} tabIndex={-1}>
                  <Family.Input aria-label="Filter" />
                </Family.Popup>
              </Family.Positioner>
            </Family.Portal>
          </Family.Root>
        </Family.FilterProvider>,
      );
      await waitFor(() => expect(popup.current).not.toBeNull());
      // The test renderer's hosts don't implement containment.
      for (const scope of screen.getAllByTestId("native-keyboard-scope", {
        includeHiddenElements: true,
      })) {
        Object.defineProperty(nativePublicHost(scope), "contains", {
          configurable: true,
          value: () => true,
        });
      }
      mockFocusPopupView.mockClear();
      await act(async () => popup.current!.focus());
      expect(mockFocusPopupView.mock.calls.map(([, ...request]) => request)).toEqual([
        [findNodeHandle(popup.current), false, true],
      ]);
      expect(forwarded).toHaveBeenCalledWith(popup.current);
    },
  );

  it("asks Android for focus on a filterable Menu.List, Menu.Item, and Menu.LinkItem without making them Tab stops", async () => {
    const list = React.createRef<React.ComponentRef<typeof View>>();
    const item = React.createRef<React.ComponentRef<typeof View>>();
    const linkItem = React.createRef<React.ComponentRef<typeof View>>();
    const forwarded = {
      list: jest.fn(),
      item: jest.fn(),
      linkItem: jest.fn(),
    };
    await renderUnderPortalHost(
      <Menu.FilterProvider>
        <Menu.Root open modal={false}>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Input aria-label="Filter" />
                <Menu.List
                  ref={(host) => {
                    list.current = host;
                    forwarded.list(host);
                  }}
                >
                  <Menu.Item
                    ref={(host) => {
                      item.current = host;
                      forwarded.item(host);
                    }}
                  >
                    Rename
                  </Menu.Item>
                  <Menu.LinkItem
                    ref={(host) => {
                      linkItem.current = host;
                      forwarded.linkItem(host);
                    }}
                  >
                    Docs
                  </Menu.LinkItem>
                </Menu.List>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menu.FilterProvider>,
    );
    await waitFor(() => {
      expect(list.current).not.toBeNull();
      expect(item.current).not.toBeNull();
      expect(linkItem.current).not.toBeNull();
    });
    for (const scope of screen.getAllByTestId("native-keyboard-scope", {
      includeHiddenElements: true,
    })) {
      Object.defineProperty(nativePublicHost(scope), "contains", {
        configurable: true,
        value: () => true,
      });
    }
    for (const [key, ref] of [
      ["list", list],
      ["item", item],
      ["linkItem", linkItem],
    ] as const) {
      mockFocusPopupView.mockClear();
      await act(async () => ref.current!.focus());
      expect(mockFocusPopupView.mock.calls.map(([, ...request]) => request)).toEqual([
        [findNodeHandle(ref.current), false, true],
      ]);
      expect(forwarded[key]).toHaveBeenCalledWith(ref.current);
    }
  });
});
