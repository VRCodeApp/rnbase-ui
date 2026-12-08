import * as React from "react";
import { Select } from "@rnbase-ui/react/select";
import { screen, waitFor } from "@testing-library/react-native";
import { findNodeHandle } from "react-native";
import { nativeBubble, nativePublicHost, renderUnderPortalHost } from "#overlay-fixture";

const mockFocusPopupView = jest.fn<void, [unknown, number]>();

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
            component === name
              ? {
                  NativeProps: {
                    popupViewFocus: "boolean",
                    popupArrowRoots: "Array",
                    popupEscapeRoots: "Array",
                  },
                }
              : null,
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

const popupRef = React.createRef<React.ComponentRef<typeof Select.Popup>>();
const optionRef = React.createRef<React.ComponentRef<typeof Select.Item>>();

function Example({ open, portal }: { open: boolean; portal: boolean }) {
  const popup = (
    <Select.Positioner alignItemWithTrigger={false}>
      <Select.Popup ref={popupRef}>
        <Select.Item value="one" testID="one" ref={optionRef}>
          one
        </Select.Item>
      </Select.Popup>
    </Select.Positioner>
  );
  return (
    <Select.Root open={open} multiple>
      <Select.Trigger>Pick</Select.Trigger>
      {portal ? <Select.Portal>{popup}</Select.Portal> : popup}
    </Select.Root>
  );
}

const scopes = () =>
  screen.getAllByTestId("native-keyboard-scope", { includeHiddenElements: true });
const arrowRoots = () => scopes().flatMap((scope) => scope.props.popupArrowRoots ?? []);

it.each([
  ["portaled", true],
  ["inline", false],
])("keeps Android arrow focus inside an open %s Select list", async (_, portal) => {
  const view = await renderUnderPortalHost(<Example open portal={portal} />);
  await waitFor(() => expect(arrowRoots()).toEqual([findNodeHandle(popupRef.current)]));
  await view.setProps({ open: false });
  await waitFor(() => expect(arrowRoots()).toEqual([]));
});

// A Portal mounts its own Escape scope. An inline list relies on the surrounding one.
it.each([
  ["portaled", true],
  ["inline", false],
])("routes Escape from the %s Select list to one scope", async (_, portal) => {
  const view = await renderUnderPortalHost(<Example open portal={portal} />);
  const escapeRoots = () => scopes().flatMap((scope) => scope.props.popupEscapeRoots ?? []);
  await waitFor(() => expect(arrowRoots()).toHaveLength(1));
  expect(escapeRoots()).toEqual(portal ? [] : [findNodeHandle(popupRef.current)]);
  await view.setProps({ open: false });
  await waitFor(() => expect(escapeRoots()).toEqual([]));
});

it("asks the option a mouse presses to take focus, and leaves touch alone", async () => {
  await renderUnderPortalHost(<Example open portal />);
  // The test renderer's hosts don't implement containment.
  for (const scope of scopes()) {
    Object.defineProperty(nativePublicHost(scope), "contains", {
      configurable: true,
      value: () => true,
    });
  }
  const option = screen.getByTestId("one", { includeHiddenElements: true });
  const press = (pointerType: string, button: number) =>
    nativeBubble(option, "onPointerDown", { nativeEvent: { pointerType, button } });
  mockFocusPopupView.mockClear();
  await press("touch", 0);
  await press("mouse", 2);
  expect(mockFocusPopupView).not.toHaveBeenCalled();
  await press("mouse", 0);
  expect(mockFocusPopupView.mock.calls.map(([, tag]) => tag)).toEqual([
    findNodeHandle(optionRef.current),
  ]);
});
