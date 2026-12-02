import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Input } from "@rnbase-ui/react/input";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vite-plus/test";

afterEach(cleanup);

test("composes React Native Button props with Base UI behavior on the web", () => {
  const onClick = vi.fn();
  const onPress = vi.fn();
  const buttonRef = React.createRef<HTMLButtonElement>();
  const { rerender } = render(
    <Button
      ref={buttonRef}
      className="save"
      testID="save"
      accessibilityLabel="Save changes"
      onClick={onClick}
      onPress={onPress}
      style={[{ marginHorizontal: 8 }, { opacity: 0.5 }]}
    >
      Save
    </Button>,
  );

  const button = screen.getByRole("button", { name: "Save changes" });
  expect(button).toBe(screen.getByTestId("save"));
  expect(buttonRef.current).toBe(button);
  expect(button.className).toBe("save");
  expect(button.style.marginLeft).toBe("8px");
  expect(button.style.opacity).toBe("0.5");
  fireEvent.click(button);
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onClick).toHaveBeenCalledTimes(1);

  rerender(
    <Button onClick={onClick} onPress={(event) => event.preventDefault()}>
      Cancel
    </Button>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onClick).toHaveBeenCalledTimes(1);

  rerender(
    <Button disabled onClick={onClick} onPress={onPress}>
      Disabled
    </Button>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Disabled" }));
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onPress).toHaveBeenCalledTimes(1);
});

test("delivers React Native Input text alongside Base UI change events on the web", () => {
  const onChange = vi.fn();
  const onChangeText = vi.fn();
  const onValueChange = vi.fn();
  const inputRef = React.createRef<HTMLInputElement>();
  render(
    <Input
      ref={inputRef}
      aria-label="Name"
      name="name"
      onChange={onChange}
      onChangeText={onChangeText}
      onValueChange={onValueChange}
    />,
  );

  const input = screen.getByRole("textbox", { name: "Name" });
  expect(inputRef.current).toBe(input);
  fireEvent.change(input, { target: { value: "Ada" } });
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onValueChange).toHaveBeenCalledTimes(1);
  expect(onChangeText).toHaveBeenCalledExactlyOnceWith("Ada");
});
