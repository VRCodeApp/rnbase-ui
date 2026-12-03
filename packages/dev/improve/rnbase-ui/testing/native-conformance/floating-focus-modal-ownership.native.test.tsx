import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import {
  fireEvent,
  isHiddenFromAccessibility,
  render,
  screen,
} from "@testing-library/react-native";
import { View } from "react-native";
import { flushOverlayCloseFocus } from "#overlay-fixture";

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

const includeHidden = { includeHiddenElements: true };
const mounted = (id: string) => screen.getByTestId(id, includeHidden);

describe("FloatingFocusManager", () => {
  describe("JSDOM-only coverage", () => {
    describe("prop: modal", () => {
      it("wraps focus within the same frame as the Tab", async () => {
        await render(
          <PortalHost>
            <Dialog.Root modal="trap-focus">
              <Dialog.Trigger testID="reference">Open</Dialog.Trigger>
              <Dialog.Portal keepMounted>
                <Dialog.Popup testID="floating" initialFocus={false}>
                  <Button testID="one">One</Button>
                  <Button testID="two">Two</Button>
                  <Dialog.Close testID="three">Three</Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
            <Button testID="last">Last</Button>
          </PortalHost>,
        );
        expect(mounted("hardware-scope")).not.toHaveProp("dialogKeyboardMode", "trap");
        await fireEvent.press(screen.getByTestId("reference"));
        await flushOverlayCloseFocus();

        // The JS renderer checks registration and topology. The JVM replay in
        // android-focus-scope drives Tab through the shipped native handler.
        const scope = screen.getByTestId("hardware-scope");
        expect(scope).toHaveProp("dialogKeyboardMode", "trap");
        expect(
          scope.queryAll(({ props }) => ["one", "two", "three"].includes(props.testID)),
        ).toEqual(["one", "two", "three"].map((id) => screen.getByTestId(id)));
        expect(scope.queryAll(({ props }) => props.testID === "last")).toHaveLength(0);
        await fireEvent.press(screen.getByTestId("three"));
        await flushOverlayCloseFocus();
        expect(mounted("hardware-scope")).not.toHaveProp("dialogKeyboardMode", "trap");
        expect(screen.getByTestId("last")).toBeVisible();
      });

      it("true - keeps supplied inside elements outside the floating node exposed to assistive tech", async () => {
        await render(
          <PortalHost>
            <Dialog.Root>
              <Dialog.Trigger testID="reference">Open</Dialog.Trigger>
              <Dialog.Portal testID="portal">
                <Dialog.Popup testID="floating" initialFocus={false}>
                  Dialog content
                </Dialog.Popup>
                <Dialog.Close testID="dismiss">Dismiss</Dialog.Close>
              </Dialog.Portal>
            </Dialog.Root>
            <View testID="outside-wrapper">
              <Button testID="outside-button">Outside</Button>
            </View>
          </PortalHost>,
        );
        const outside = screen.getByTestId("outside-wrapper");
        expect(isHiddenFromAccessibility(outside)).toBe(false);
        await fireEvent.press(screen.getByTestId("reference"));
        await flushOverlayCloseFocus();

        const popup = mounted("floating");
        const dismiss = mounted("dismiss");
        expect(popup.queryAll(({ props }) => props.testID === "dismiss")).toHaveLength(0);
        expect(isHiddenFromAccessibility(popup)).toBe(false);
        expect(isHiddenFromAccessibility(dismiss)).toBe(false);
        expect(isHiddenFromAccessibility(outside)).toBe(true);
        expect(isHiddenFromAccessibility(mounted("outside-button"))).toBe(true);
        expect(mounted("portal")).toHaveProp("accessibilityViewIsModal", true);

        await fireEvent.press(screen.getByRole("button", { name: "Dismiss" }));
        await flushOverlayCloseFocus();
        expect(screen.queryByTestId("floating")).toBeNull();
        expect(screen.getByTestId("outside-wrapper")).toBe(outside);
        expect(isHiddenFromAccessibility(outside)).toBe(false);
      });
    });
  });
});
