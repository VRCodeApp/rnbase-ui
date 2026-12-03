import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";
import { isHiddenFromAccessibility, render, screen } from "@testing-library/react-native";
import type * as React from "react";

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const scopeName = "RnbaseHardwareKeyScope";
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
      return Reflect.get(target, name, receiver);
    },
  });
});

function Scenario({ modal = true, editorOutside = false }) {
  const input = <Combobox.Input testID="input" />;
  return (
    <PortalHost>
      <Combobox.Root defaultOpen modal={modal}>
        {editorOutside && input}
        <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup testID="popup">
              {!editorOutside && input}
              <Button testID="extra">Extra control</Button>
              <Combobox.List>
                <Combobox.Item value="apple">Apple</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </PortalHost>
  );
}

function hardwareScope() {
  return screen.getByTestId("hardware-scope", { includeHiddenElements: true });
}

describe("<Combobox.Root />", () => {
  it("wraps modal focus from popup controls back to the input", async () => {
    await render(<Scenario />);
    const input = screen.getByRole("combobox");
    const extra = screen.getByRole("button", { name: "Extra control" });
    const popup = screen.getByTestId("popup");
    const scope = hardwareScope();

    expect(scope).toHaveProp("dialogKeyboardMode", "trap");
    expect(scope.queryAll((node) => node === popup)).toHaveLength(1);
    expect(popup.children[1] === input).toBe(true);
    expect(popup.children[2] === extra).toBe(true);
    expect(input).not.toHaveProp("focusable", false);
    expect(extra).toHaveProp("focusable", true);
    expect(screen.getByRole("option", { name: "Apple" })).toHaveProp("focusable", false);
    for (const dismiss of screen.getAllByRole("button", { name: "Dismiss" })) {
      expect(dismiss).toHaveProp("focusable", false);
    }
    expect(
      isHiddenFromAccessibility(screen.getByTestId("trigger", { includeHiddenElements: true })),
    ).toBe(true);
  });
});

it("does not trap a nonmodal popup or a popup with an external editor", async () => {
  const { rerender } = await render(<Scenario key="nonmodal" modal={false} />);
  expect(hardwareScope()).not.toHaveProp("dialogKeyboardMode");

  await rerender(<Scenario key="external" editorOutside />);

  expect(hardwareScope()).not.toHaveProp("dialogKeyboardMode");
  expect(screen.getByTestId("input")).toBeOnTheScreen();
  expect(screen.getByRole("option", { name: "Apple" })).toBeOnTheScreen();
});
