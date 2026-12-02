import * as React from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { host } from "@rnbase-ui/react/host";
import { CompositeItem, CompositeRoot } from "@rnbase-ui/react/internals/composite";
import { useButton } from "@rnbase-ui/react/internals/use-button";
import { cancellablePressEvent, nativeKeyEvent } from "#events";

describe("Button on React Native", () => {
  // Button.test.tsx — disabled, rendered attributes, and event delivery.
  it("delivers press handlers once and forwards the native host ref", async () => {
    const onClick: NonNullable<Button.Props["onClick"]> = jest.fn();
    const onPress = jest.fn();
    const ref = React.createRef<React.ComponentRef<typeof View>>();
    await render(
      <Button ref={ref} onClick={onClick} onPress={onPress}>
        Save
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Save" });
    await userEvent.setup().press(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(typeof ref.current?.measure).toBe("function");
    expect(ref.current).not.toBeNull();
  });

  it.each([false, true])(
    "blocks disabled activation when focusableWhenDisabled=%s",
    async (focusableWhenDisabled) => {
      const onClick = jest.fn();
      const onPress = jest.fn();
      await render(
        <View>
          <Button
            disabled
            focusableWhenDisabled={focusableWhenDisabled}
            onClick={onClick}
            onPress={onPress}
          >
            Save
          </Button>
        </View>,
      );
      const button = screen.getByRole("button", { name: "Save" });
      expect(button).toBeDisabled();
      expect(button).toHaveProp("focusable", focusableWhenDisabled);
      await userEvent.setup().press(button);
      expect(onClick).not.toHaveBeenCalled();
      expect(onPress).not.toHaveBeenCalled();
    },
  );

  it("preserves click cancellation through a native render function", async () => {
    const onClick = jest.fn();
    const state = jest.fn<void, [Button.State]>();
    await render(
      <Button
        onClick={onClick}
        render={(props, currentState) => {
          state(currentState);
          return (
            <Pressable
              {...props}
              accessibilityRole="button"
              onPress={(event) => {
                event.preventDefault();
                props.onPress?.(event);
              }}
            >
              <Text>Save</Text>
            </Pressable>
          );
        }}
      />,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Save" }), cancellablePressEvent());
    expect(state).toHaveBeenCalledWith({ disabled: false });
    expect(onClick).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "activates once per hardware key gesture with nativeButton=%s",
    async (nativeButton) => {
      const onPress = jest.fn();
      const onClick = jest.fn();
      await render(
        <Button nativeButton={nativeButton} onPress={onPress} onClick={onClick}>
          Save
        </Button>,
      );
      const button = screen.getByRole("button", { name: "Save" });
      await fireEvent(button, "keyDown", nativeKeyEvent("Enter", { shiftKey: true }));
      await fireEvent(button, "keyDown", nativeKeyEvent("Enter", { repeat: true }));
      await fireEvent(button, "keyUp", nativeKeyEvent("Enter"));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClick.mock.calls[0][0].nativeEvent.shiftKey).toBe(true);
      await fireEvent(button, "keyDown", nativeKeyEvent(" "));
      await fireEvent(button, "keyDown", nativeKeyEvent(" ", { repeat: true }));
      expect(onClick).toHaveBeenCalledTimes(1);
      await fireEvent(button, "keyUp", nativeKeyEvent(" "));
      await fireEvent(button, "keyUp", nativeKeyEvent(" "));
      expect(onClick).toHaveBeenCalledTimes(2);
      expect(onPress).toHaveBeenCalledTimes(2);
    },
  );

  it("lets a key handler cancel activation and drops a pending Space on blur", async () => {
    const onClick = jest.fn();
    await render(
      <Button
        onClick={onClick}
        onKeyDown={(event) => {
          if (event.nativeEvent.key === "Enter") {
            event.preventBaseUIHandler();
          }
        }}
      >
        Save
      </Button>,
    );
    const button = screen.getByRole("button");
    await fireEvent(button, "keyDown", nativeKeyEvent("Enter"));
    await fireEvent(button, "keyDown", nativeKeyEvent(" "));
    await fireEvent(button, "blur");
    await fireEvent(button, "keyUp", nativeKeyEvent(" "));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("handles iOS accessibility taps and Android activate actions once", async () => {
    const onClick = jest.fn();
    const onAction = jest.fn();
    const onTap = jest.fn();
    const element = (
      <Button onClick={onClick} onAccessibilityAction={onAction} onAccessibilityTap={onTap}>
        Save
      </Button>
    );
    const { rerender } = await render(element);
    await fireEvent(screen.getByRole("button"), "accessibilityTap");
    expect(onTap).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
    const platform = jest.replaceProperty(Platform, "OS", "android");
    try {
      await rerender(React.cloneElement(element));
      const button = screen.getByRole("button");
      expect(button).toHaveProp("accessibilityActions", [{ name: "activate" }]);
      await fireEvent(button, "accessibilityAction", {
        ...cancellablePressEvent(),
        nativeEvent: { actionName: "activate" },
      });
      expect(onAction).toHaveBeenCalledTimes(1);
      expect(onClick).toHaveBeenCalledTimes(2);
      await fireEvent(button, "accessibilityAction", {
        ...cancellablePressEvent(),
        nativeEvent: { actionName: "increment" },
      });
      expect(onAction).toHaveBeenCalledTimes(2);
      expect(onClick).toHaveBeenCalledTimes(2);
    } finally {
      platform.restore();
    }
  });
});

describe("useButton on native hosts", () => {
  const NativeButton = host("button");

  it("leaves Android Enter activation to a single Pressable press", async () => {
    const platform = jest.replaceProperty(Platform, "OS", "android");
    const events: string[] = [];
    const onPress = jest.fn(() => events.push("press"));
    const onClick = jest.fn<void, [React.SyntheticEvent]>().mockImplementation(() => {
      events.push("click");
    });
    const onKeyDown = jest.fn(() => events.push("keydown"));
    const onKeyUp = jest.fn(() => events.push("keyup"));
    function Fixture() {
      const { getButtonProps, buttonRef } = useButton({ composite: true });
      return (
        <NativeButton ref={buttonRef} {...getButtonProps({ onPress, onClick, onKeyDown, onKeyUp })}>
          Save
        </NativeButton>
      );
    }

    try {
      await render(<Fixture />);
      const button = screen.getByRole("button");
      const key = nativeKeyEvent("Enter");
      await fireEvent(button, "keyDown", key);
      await fireEvent(button, "keyUp", nativeKeyEvent("Enter"));
      expect(key.isDefaultPrevented()).toBe(false);
      expect(events).toEqual(["keydown", "keyup"]);

      // The stock Android host owns the Enter click. Model its single Pressable delivery.
      await fireEvent.press(button, cancellablePressEvent());
      expect(events).toEqual(["keydown", "keyup", "press", "click"]);

      events.length = 0;
      const persist = jest.fn();
      const space = Object.setPrototypeOf(nativeKeyEvent(" "), { persist });
      await fireEvent(button, "keyDown", space);
      await fireEvent(button, "keyDown", nativeKeyEvent(" ", { repeat: true }));
      await fireEvent(button, "keyUp", nativeKeyEvent(" "));
      expect(events).toEqual(["keydown", "press", "click", "keydown", "keyup"]);
      expect(onClick.mock.lastCall?.[0]?.nativeEvent).toBe(space.nativeEvent);
      onClick.mock.lastCall?.[0]?.persist();
      expect(persist).toHaveBeenCalledTimes(1);
    } finally {
      platform.restore();
    }
  });

  it("discards Space armed on a previous native ref", async () => {
    const onClick = jest.fn();
    const refs = new Map<string, React.ComponentRef<typeof View>>();
    function Fixture({ id }: { id: string }) {
      const { getButtonProps, buttonRef } = useButton();
      return (
        <NativeButton
          key={id}
          ref={(node) => {
            if (node) refs.set(id, node);
            if (typeof buttonRef === "function") buttonRef(node);
            else if (buttonRef) buttonRef.current = node;
          }}
          {...getButtonProps({ testID: id, onClick })}
        >
          Save
        </NativeButton>
      );
    }

    const { rerender } = await render(<Fixture id="before" />);
    const event = (id: string) => ({
      ...nativeKeyEvent(" "),
      target: refs.get(id),
      currentTarget: refs.get(id),
    });
    await fireEvent(screen.getByTestId("before"), "keyDown", event("before"));
    await rerender(<Fixture id="after" />);
    const after = screen.getByTestId("after");
    expect(refs.get("after")).not.toBe(refs.get("before"));
    await fireEvent(after, "keyUp", event("after"));
    expect(onClick).not.toHaveBeenCalled();
    await fireEvent(after, "keyDown", event("after"));
    await fireEvent(after, "keyUp", event("after"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("respects an explicit composite opt-out on a disabled focusable button", async () => {
    const onHighlightedIndexChange = jest.fn();
    const onKeyDown = jest.fn();
    function Fixture() {
      const { getButtonProps } = useButton({
        composite: false,
        disabled: true,
        focusableWhenDisabled: true,
      });
      return <NativeButton {...getButtonProps({ onKeyDown, testID: "disabled-button" })} />;
    }

    await render(
      <CompositeRoot highlightedIndex={0} onHighlightedIndexChange={onHighlightedIndexChange}>
        <CompositeItem />
        <Fixture />
        <CompositeItem />
      </CompositeRoot>,
    );
    await fireEvent(screen.getByTestId("disabled-button"), "keyDown", nativeKeyEvent("ArrowDown"));
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(onHighlightedIndexChange).not.toHaveBeenCalled();
  });
});
