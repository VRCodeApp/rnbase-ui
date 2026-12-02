import * as React from "react";
import { expect, jest, test } from "@jest/globals";
import { Pressable, TextInput, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Input } from "@rnbase-ui/react/input";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";

jest.unmock("react-native/Libraries/Components/TextInput/TextInput");

test("generates working RN Pressable and View render overrides and combines refs", async () => {
  const press = jest.fn((event) => event.preventDefault());
  const click = jest.fn();
  const childRef = React.createRef();
  const rootRef = React.createRef();
  const functionRef = React.createRef();

  await render(
    <>
      <Button
        ref={rootRef}
        onClick={click}
        render={<Pressable ref={childRef} onPress={press} testID="pressable" />}
      >
        Cancel
      </Button>
      <Button
        nativeButton={false}
        onClick={click}
        ref={functionRef}
        render={(props) => <View {...props} testID="view" />}
      >
        Save
      </Button>
    </>,
  );

  const user = userEvent.setup();
  await fireEvent.press(screen.getByTestId("pressable"), {
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  });
  expect(press).toHaveBeenCalledTimes(1);
  expect(click).toHaveBeenCalledTimes(0);
  expect(rootRef.current).toBe(childRef.current);
  expect(rootRef.current).toBeTruthy();

  await user.press(screen.getByRole("button", { name: "Save" }));
  expect(click).toHaveBeenCalledTimes(1);
  expect(functionRef.current).toBeTruthy();
});

test("generates a working RN TextInput render override with both refs and callbacks", async () => {
  const onChangeText = jest.fn();
  const onValueChange = jest.fn();
  const inputRef = React.createRef();
  const childRef = React.createRef();
  await render(
    <Input
      ref={inputRef}
      onValueChange={onValueChange}
      render={<TextInput ref={childRef} testID="custom-input" onChangeText={onChangeText} />}
    />,
  );

  expect(typeof inputRef.current?.focus).toBe("function");
  expect(inputRef.current).toBe(childRef.current);
  await fireEvent(screen.getByTestId("custom-input"), "change", {
    nativeEvent: { text: "Ada", eventCount: 1 },
  });
  expect(onChangeText).toHaveBeenCalledTimes(1);
  expect(onChangeText).toHaveBeenCalledWith("Ada");
  expect(onValueChange).toHaveBeenCalledTimes(1);
});
