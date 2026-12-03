import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Linking, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { host } from "@rnbase-ui/react/host";

const mockActivate = jest.fn();
const Link = host("a");
const Span = host("span");

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const scopeName = "RnbaseHardwareKeyScope";
  function Scope(props: Record<string, unknown>) {
    return react.createElement(native.View, { ...props, testID: "button-keyboard-scope" });
  }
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
              ? { NativeProps: { buttonActivation: "boolean" } }
              : native.UIManager.getViewManagerConfig(viewName),
        };
      }
      if (name === "requireNativeComponent") {
        return (viewName: string) =>
          viewName === scopeName ? Scope : native.requireNativeComponent(viewName);
      }
      if (name === "findNodeHandle") {
        return (nativeHost: object | null) => nativeHost && 41;
      }
      if (name === "codegenNativeCommands") {
        return (options: { supportedCommands: string[] }) =>
          options.supportedCommands.includes("activateButton")
            ? { activateButton: (...args: unknown[]) => mockActivate(...args) }
            : native.codegenNativeCommands(options);
      }
      return Reflect.get(target, name, receiver);
    },
  });
});

type ButtonTarget = React.ComponentRef<typeof Button>;

function keyEvent(target: ButtonTarget, key: string, shift = false) {
  return {
    target,
    currentTarget: target,
    nativeEvent: { key, shiftKey: shift },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
    stopPropagation: jest.fn(),
  };
}

function keyboardButton() {
  const scope = screen.getByTestId("button-keyboard-scope", { includeHiddenElements: true });
  expect(scope.props.inputTag).toBe(41);
  expect(scope.props.keyBindings).toEqual(["Enter", " "]);
  return screen.getByRole("button");
}

beforeEach(() => mockActivate.mockClear());
afterEach(() => jest.restoreAllMocks());

describe("<Button />", () => {
  describe("prop: nativeButton", () => {
    it("custom link element: Space activates the link without scrolling the page", async () => {
      const ref = React.createRef<ButtonTarget>();
      const click = jest.fn();
      const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
      await render(
        <Button
          ref={ref}
          nativeButton={false}
          render={<Link href="tel:2025550100" />}
          onClick={click}
        >
          Go
        </Button>,
      );
      const button = keyboardButton();
      expect(button.props.focusable).toBe(true);
      const down = keyEvent(ref.current!, " ");
      await fireEvent(button, "keyDown", down);
      expect(down.defaultPrevented).toBe(true);
      expect(mockActivate).not.toHaveBeenCalled();
      await fireEvent(button, "keyUp", keyEvent(ref.current!, " "));
      expect(mockActivate).toHaveBeenCalledTimes(1);
      expect(mockActivate).toHaveBeenCalledWith(
        expect.anything(),
        41,
        " ",
        false,
        false,
        false,
        false,
      );
      // The renderer has no native event dispatcher. Deliver the resulting host click here.
      await fireEvent(button, "click", keyEvent(ref.current!, " "));
      expect(click).toHaveBeenCalledTimes(1);
      expect(openURL).toHaveBeenCalledWith("tel:2025550100");
    });

    it("custom element: applies button semantics and dispatches real clicks from keyboard activation", async () => {
      const ref = React.createRef<ButtonTarget>();
      const click = jest.fn();
      const renderClick = jest.fn();
      const captureClick = jest.fn();
      const ancestorClick = jest.fn();
      await render(
        <View onClick={ancestorClick}>
          <Button
            ref={ref}
            nativeButton={false}
            render={<Span onClick={renderClick} onClickCapture={captureClick} />}
            onClick={click}
          >
            Save
          </Button>
        </View>,
      );
      const button = keyboardButton();
      expect(button).toHaveProp("focusable", true);
      expect(button.props.onClickCapture).toEqual(expect.any(Function));
      await fireEvent(button, "keyDown", keyEvent(ref.current!, "Enter", true));
      await fireEvent(button, "keyDown", keyEvent(ref.current!, " "));
      await fireEvent(button, "keyUp", keyEvent(ref.current!, " "));
      expect(mockActivate.mock.calls.map(([, tag, key, , , , shift]) => [tag, key, shift])).toEqual(
        [
          [41, "Enter", true],
          [41, " ", false],
        ],
      );
      expect(click).not.toHaveBeenCalled();
      expect(renderClick).not.toHaveBeenCalled();
      for (const key of ["Enter", " "]) {
        await fireEvent(button, "click", keyEvent(ref.current!, key));
      }
      expect(renderClick).toHaveBeenCalledTimes(2);
      expect(click).toHaveBeenCalledTimes(2);
    });
  });

  it.each(["preventDefault", "preventBaseUIHandler"] as const)(
    "lets %s veto the native click command",
    async (veto) => {
      const ref = React.createRef<ButtonTarget>();
      await render(
        <Button
          ref={ref}
          nativeButton={false}
          render={<Span />}
          onKeyDown={(event) => event[veto]()}
        >
          Save
        </Button>,
      );
      const button = keyboardButton();
      for (const key of ["Enter", " "]) {
        await fireEvent(button, "keyDown", keyEvent(ref.current!, key));
        await fireEvent(button, "keyUp", keyEvent(ref.current!, key));
      }
      expect(mockActivate).not.toHaveBeenCalled();
    },
  );
});
