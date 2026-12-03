import * as React from "react";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { View } from "react-native";
import { Button } from "@rnbase-ui/react/button";

type ButtonHost = React.ComponentRef<typeof Button>;
type HostElement = ReturnType<typeof screen.getByRole>;

async function sendButtonKey(button: HostElement, host: ButtonHost, key: string, shiftKey = false) {
  for (const phase of ["keyDown", "keyUp"]) {
    const event = {
      target: host,
      currentTarget: host,
      type: phase.toLowerCase(),
      nativeEvent: { key, shiftKey },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
      isDefaultPrevented() {
        return this.defaultPrevented;
      },
      stopPropagation: jest.fn(),
    };
    await fireEvent(button, phase, event);
  }
}

async function checkDisabledButton(nativeButton: boolean, canFocus: boolean) {
  const ref = React.createRef<ButtonHost>();
  const onClick = jest.fn();
  const onPressIn = jest.fn();
  const onPointerDown = jest.fn();
  const onKeyDown = jest.fn();
  const onFocus = jest.fn();
  await render(
    <Button
      ref={ref}
      disabled
      nativeButton={nativeButton}
      render={nativeButton ? undefined : <View />}
      focusableWhenDisabled={canFocus}
      onPressIn={onPressIn}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onClick={onClick}
    >
      Save
    </Button>,
  );
  const button = screen.getByRole("button", { name: "Save" });
  const host = ref.current!;
  expect(button).toBeDisabled();
  expect(button).toHaveProp("data-disabled", "");
  expect(button).toHaveProp("focusable", canFocus);
  if (canFocus) {
    host.focus();
    await fireEvent(button, "focus", { nativeEvent: { target: host }, target: host });
    expect(onFocus).toHaveBeenCalledTimes(1);
  }
  const pointer = {
    target: host,
    currentTarget: host,
    nativeEvent: { pointerType: "mouse", button: 0 },
    preventDefault: jest.fn(),
  };
  await fireEvent(button, "pointerDown", pointer);
  if (canFocus) expect(pointer.preventDefault).toHaveBeenCalledTimes(1);
  await userEvent.setup().press(button);
  await sendButtonKey(button, host, " ");
  await sendButtonKey(button, host, "Enter");
  expect(onClick).not.toHaveBeenCalled();
  expect(onPressIn).not.toHaveBeenCalled();
  expect(onPointerDown).not.toHaveBeenCalled();
  expect(onKeyDown).not.toHaveBeenCalled();
}

describe("<Button />", () => {
  describe("prop: disabled", () => {
    it("native button: uses the disabled attribute and is not focusable", async () => {
      await checkDisabledButton(true, false);
    });
    it("custom element: applies aria-disabled and is not focusable", async () => {
      await checkDisabledButton(false, false);
    });
  });
  describe("prop: nativeButton", () => {
    it("custom element: keyboard activation clicks carry modifier key state", async () => {
      const ref = React.createRef<ButtonHost>();
      const click = jest.fn();
      await render(
        <Button ref={ref} nativeButton={false} render={<View />} onClick={click}>
          Save
        </Button>,
      );
      const button = screen.getByRole("button", { name: "Save" });
      expect(button).toHaveProp("focusable", true);
      await sendButtonKey(button, ref.current!, "Enter", true);
      expect(click).toHaveBeenCalledTimes(1);
      expect(click.mock.calls[0][0].nativeEvent.shiftKey).toBe(true);
    });
  });
  describe("prop: focusableWhenDisabled", () => {
    it("native button: prevents interactions but remains focusable", async () => {
      await checkDisabledButton(true, true);
    });
    it("custom element: prevents interactions but remains focusable", async () => {
      await checkDisabledButton(false, true);
    });
    it("keeps focus and suppresses interactions after becoming disabled", async () => {
      const ref = React.createRef<ButtonHost>();
      const click = jest.fn();
      const focus = jest.fn();
      const blur = jest.fn();
      function Example() {
        const [disabled, setDisabled] = React.useState(false);
        return (
          <Button
            ref={ref}
            disabled={disabled}
            focusableWhenDisabled
            onFocus={focus}
            onBlur={blur}
            onClick={(event) => {
              click(event);
              setDisabled(true);
            }}
          >
            Save
          </Button>
        );
      }
      await render(<Example />);
      const user = userEvent.setup();
      const button = screen.getByRole("button", { name: "Save" });
      const host = ref.current!;
      host.focus();
      await fireEvent(button, "focus", { target: host, nativeEvent: { target: host } });
      expect(focus).toHaveBeenCalledTimes(1);
      await user.press(button);
      expect(click).toHaveBeenCalledTimes(1);
      expect(ref.current === host).toBe(true);
      expect(button).toBeDisabled();
      expect(button).toHaveProp("focusable", true);
      await user.press(button);
      await sendButtonKey(button, host, "Enter");
      await sendButtonKey(button, host, " ");
      expect(click).toHaveBeenCalledTimes(1);
      expect(blur).not.toHaveBeenCalled();
    });
    it("native button: allows hover handlers while blocking activation", async () => {
      const onPress = jest.fn();
      const onPointerMove = jest.fn();
      await render(
        <Button disabled focusableWhenDisabled onPress={onPress} onPointerMove={onPointerMove} />,
      );
      const button = screen.getByRole("button");
      expect(button).toHaveProp("focusable", true);
      expect(button).toHaveProp("data-disabled", "");
      expect(button).toBeDisabled();

      await fireEvent(button, "pointerMove", { nativeEvent: { pointerType: "mouse" } });
      expect(onPointerMove).toHaveBeenCalled();

      await userEvent.setup().press(button);
      expect(onPress).toHaveBeenCalledTimes(0);
    });
  });
});

describe("native Button pointer delivery", () => {
  it("delivers the original pointer event once when enabled", async () => {
    const ref = React.createRef<ButtonHost>();
    const onPointerDown = jest.fn();
    await render(
      <Button ref={ref} onPointerDown={onPointerDown}>
        Save
      </Button>,
    );
    const pointer = {
      nativeEvent: { pointerType: "mouse", button: 0 },
      target: ref.current,
      currentTarget: ref.current,
      preventDefault: jest.fn(),
    };
    await fireEvent(screen.getByRole("button", { name: "Save" }), "pointerDown", pointer);
    expect(onPointerDown).toHaveBeenCalledTimes(1);
    expect(onPointerDown.mock.calls[0][0]).toBe(pointer);
    expect(pointer.preventDefault).not.toHaveBeenCalled();
  });
});
