import type * as React from "react";
import { screen } from "@testing-library/react-native";
import { findNodeHandle } from "react-native";
import { nativeBubble, nativePublicHost } from "#overlay-fixture";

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

export const mockFocusDialogTarget = jest.fn();
const hidden = { includeHiddenElements: true };
type Node = ReturnType<typeof screen.getByTestId>;

export function editorScopes(editor: Node) {
  const tag = findNodeHandle(nativePublicHost(editor));
  return screen
    .queryAllByTestId("hardware-scope", hidden)
    .filter((scope) => scope.props.inputTag === tag);
}

export async function pressEditorSpace(editor: Node) {
  const scopes = editorScopes(editor);
  expect(scopes).toHaveLength(1);
  expect(scopes[0]).toHaveProp("keyBindings", expect.arrayContaining(["EmptyEditor+Space"]));
  await deliverEditorKey(scopes[0], editor, " ");
}

export async function deliverEditorKey(scope: Node, editor: Node, key: string) {
  await nativeBubble(scope, "onHardwareKey", {
    nativeEvent: {
      focusedTag: findNodeHandle(nativePublicHost(editor)),
      key,
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      repeat: false,
    },
  });
}
