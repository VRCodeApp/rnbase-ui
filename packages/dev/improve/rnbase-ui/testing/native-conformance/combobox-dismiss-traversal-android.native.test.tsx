import * as React from "react";
import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";
import { screen, waitFor } from "@testing-library/react-native";
import { findNodeHandle, Text } from "react-native";
import { renderFixture } from "#fixture";
import { nativePublicHost } from "#overlay-fixture";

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
                    skipKeyboardTab: "boolean",
                    accessibilityTraversalBeforeTag: "number",
                    accessibilityTraversalAfterTag: "number",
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
      return Reflect.get(target, key, receiver);
    },
  });
});

async function checkTraversal(editorOutside: boolean) {
  const inputRef = React.createRef<React.ComponentRef<typeof Combobox.Input>>();
  const popupRef = React.createRef<React.ComponentRef<typeof Combobox.Popup>>();
  const input = <Combobox.Input ref={inputRef} aria-label="Combobox input" />;
  await renderFixture(
    <PortalHost>
      <Combobox.Root items={["Apple", "Banana"]} defaultOpen modal={!editorOutside}>
        {editorOutside ? input : <Combobox.Trigger>Open</Combobox.Trigger>}
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup ref={popupRef} testID="popup" aria-label="Demo">
              {editorOutside ? null : input}
              <Combobox.List>
                {(item: string) => (
                  <Combobox.Item key={item} value={item}>
                    <Text>{item}</Text>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </PortalHost>,
  );

  const buttons = await screen.findAllByRole("button", { name: "Dismiss" });
  expect(buttons).toHaveLength(2);
  const [startDismiss, endDismiss] = buttons;
  const inputTag = findNodeHandle(inputRef.current);
  const popupTag = findNodeHandle(popupRef.current);
  expect(typeof inputTag).toBe("number");
  expect(typeof popupTag).toBe("number");

  await waitFor(() => {
    const scopes = screen.getAllByTestId("native-keyboard-scope", { includeHiddenElements: true });
    const startScope = scopes.find(
      (node) => node.props.inputTag === findNodeHandle(nativePublicHost(startDismiss)),
    );
    const endScope = scopes.find(
      (node) => node.props.inputTag === findNodeHandle(nativePublicHost(endDismiss)),
    );
    expect(startScope?.props.accessibilityTraversalBeforeTag).toBe(inputTag);
    expect(startScope?.props.accessibilityTraversalAfterTag).toBe(-1);
    expect(endScope?.props.accessibilityTraversalBeforeTag).toBe(-1);
    expect(endScope?.props.accessibilityTraversalAfterTag).toBe(popupTag);
  });
}

it("orders Android internal dismiss buttons before the popup-hosted input and after the popup", () =>
  checkTraversal(false));

it("orders Android internal dismiss buttons around an outside input and popup", () =>
  checkTraversal(true));
