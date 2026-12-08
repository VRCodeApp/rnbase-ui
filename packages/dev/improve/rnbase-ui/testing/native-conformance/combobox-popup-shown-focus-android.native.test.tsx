import * as React from "react";
import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { Combobox } from "@rnbase-ui/react/combobox";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { findNodeHandle, Text, TextInput } from "react-native";
import {
  nativeBubble,
  nativeClock,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

const mockFocusPopupView = jest.fn<void, [unknown, number, ...boolean[]]>();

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

// The test renderer's hosts don't implement containment.
function containEverything() {
  for (const scope of screen.getAllByTestId("native-keyboard-scope", {
    includeHiddenElements: true,
  })) {
    Object.defineProperty(nativePublicHost(scope), "contains", {
      configurable: true,
      value: () => true,
    });
  }
}

const requestedTags = () => mockFocusPopupView.mock.calls.map(([, tag]) => tag);

// A kept popup is still hidden natively when its focus request is sent.
it("asks Android's scope to focus a popup editor once it is shown", async () => {
  const editor = React.createRef<React.ComponentRef<typeof TextInput>>();
  await renderUnderPortalHost(
    <Autocomplete.Root items={["alpha"]}>
      <Autocomplete.Trigger testID="trigger">
        <Text>Open</Text>
      </Autocomplete.Trigger>
      <Autocomplete.Portal keepMounted>
        <Autocomplete.Positioner>
          <Autocomplete.Popup>
            <Autocomplete.Input ref={editor} />
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>,
  );
  containEverything();
  const trigger = screen.getByTestId("trigger", { includeHiddenElements: true });
  await nativeBubble(trigger, "onPointerDown", { nativeEvent: { pointerType: "mouse" } });
  await fireEvent.press(trigger, { nativeEvent: { pointerType: "mouse" } });

  await waitFor(() => expect(requestedTags()).toContain(findNodeHandle(editor.current)));
});

it("treats Android's bare view click as keyboard opening and focuses the popup", async () => {
  const popup = React.createRef<React.ComponentRef<typeof Combobox.Popup>>();
  await renderUnderPortalHost(
    <Combobox.Root>
      <Combobox.Trigger testID="trigger">
        <Text>Open</Text>
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup ref={popup}>
            <Combobox.List>
              <Combobox.Item value="1">
                <Text>Option 1</Text>
              </Combobox.Item>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>,
  );
  containEverything();
  await fireEvent(screen.getByTestId("trigger"), "click", {
    nativeEvent: { target: 1, timeStamp: 1 },
  });

  await waitFor(() => expect(requestedTags()).toContain(findNodeHandle(popup.current)));
});

describe("blur and press focus recovery", () => {
  nativeClock.withFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });

  // A mouse down enters touch mode, which blurs the popup View before the press is delivered.
  it("keeps the popup open when a press inside it follows its blur", async () => {
    const onOpenChange = jest.fn();
    await renderUnderPortalHost(
      <Combobox.Root defaultOpen onOpenChange={onOpenChange}>
        <Combobox.Trigger>
          <Text>Open</Text>
        </Combobox.Trigger>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup testID="popup">
              <Combobox.List>
                <Combobox.Item value="1" testID="option">
                  <Text>Option 1</Text>
                </Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );
    const popup = screen.getByTestId("popup", { includeHiddenElements: true });
    const host = nativePublicHost(popup);
    const blur = () =>
      fireEvent(popup, "blur", { target: host, currentTarget: host, nativeEvent: {} });
    const frames = () => nativeClock.tickAsync(100);

    await blur();
    await nativeBubble(screen.getByTestId("option"), "onTouchStart", { nativeEvent: {} });
    await frames();
    expect(onOpenChange).not.toHaveBeenCalled();

    // A blur that no press follows still closes the popup.
    await blur();
    await frames();
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "focus-out" }),
    );
  });

  // Upstream's popup takes focus when a press lands on a part of it that cannot.
  it("focuses the popup again after a press inside it took its focus", async () => {
    const popupRef = React.createRef<React.ComponentRef<typeof Combobox.Popup>>();
    await renderUnderPortalHost(
      <Combobox.Root defaultOpen>
        <Combobox.Trigger>
          <Text>Open</Text>
        </Combobox.Trigger>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup ref={popupRef} testID="popup">
              <Text testID="heading">Fruits</Text>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );
    containEverything();
    const popup = screen.getByTestId("popup", { includeHiddenElements: true });
    const host = nativePublicHost(popup);
    const heading = screen.getByTestId("heading");
    const frames = () => nativeClock.tickAsync(100);
    const press = async () => {
      await nativeBubble(heading, "onTouchStart", { nativeEvent: {} });
      await nativeBubble(heading, "onTouchEnd", { nativeEvent: {} });
      await frames();
    };

    await frames();
    mockFocusPopupView.mockClear();
    // A press that took no focus asks for none.
    await press();
    expect(requestedTags()).toEqual([]);

    await fireEvent(popup, "blur", { target: host, currentTarget: host, nativeEvent: {} });
    await press();
    expect(requestedTags()).toEqual([findNodeHandle(popupRef.current)]);
  });
});
