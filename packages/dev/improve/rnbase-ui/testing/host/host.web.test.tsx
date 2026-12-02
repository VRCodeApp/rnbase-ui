// @vitest-environment jsdom

import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { host } from "@-/dev.improve.rnbase-ui.host/_web";

const Button = host("button");
const Form = host("form");
const Input = host("input");
const Label = host("label");
const Viewport = host("div");

afterEach(cleanup);

test("keeps host identity and preserves native HTML semantics", () => {
  expect(host("button")).toBe(Button);
  expect(host("div")).not.toBe(Button);
  const ref = React.createRef<HTMLInputElement>();
  const submitted = vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault());
  const onScroll = vi.fn();

  render(
    <Form onSubmit={submitted} data-testid="form">
      <Label htmlFor="name">Name</Label>
      <Input id="name" name="name" defaultValue="Ada" required ref={ref} />
      <Button type="submit" aria-disabled="true">
        Save
      </Button>
      <Viewport
        role="button"
        tabIndex={3}
        onScroll={onScroll}
        className="viewport"
        style={{ overflow: "auto", "--edge": "12px" } as React.CSSProperties}
      >
        Overflow
      </Viewport>
    </Form>,
  );

  const input = screen.getByLabelText("Name");
  expect(ref.current).toBe(input);
  input.focus();
  expect(document.activeElement).toBe(input);
  expect(new FormData(screen.getByTestId<HTMLFormElement>("form")).get("name")).toBe("Ada");
  const button = screen.getByRole<HTMLButtonElement>("button", { name: "Save" });
  expect(button.disabled).toBe(false);
  expect(button.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(button);
  expect(submitted).toHaveBeenCalledTimes(1);

  const viewport = screen.getByRole("button", { name: "Overflow" });
  expect(viewport.tagName).toBe("DIV");
  expect(viewport.tabIndex).toBe(3);
  expect(viewport.className).toBe("viewport");
  expect(viewport.style.getPropertyValue("--edge")).toBe("12px");
  expect(viewport.style.overflow).toBe("auto");
  fireEvent.scroll(viewport);
  expect(onScroll).toHaveBeenCalledTimes(1);
});

test("converts native accessibility, style, and callbacks through React Native Web", () => {
  const onClick = vi.fn();
  const onPress = vi.fn();
  const onChange = vi.fn();
  const onChangeText = vi.fn();
  const cancelPress = (event: { preventDefault(): void }) => event.preventDefault();
  const { rerender } = render(
    <>
      <Button
        testID="save"
        accessibilityLabel="Save changes"
        accessibilityHint="Applies settings"
        onClick={onClick}
        onPress={onPress}
        style={[{ marginHorizontal: 8 }, false, { transform: [{ scale: 2 }] }]}
      >
        Save
      </Button>
      <Input testID="name" nativeID="name-input" onChange={onChange} onChangeText={onChangeText} />
    </>,
  );

  const button = screen.getByRole("button", { name: "Save changes" });
  expect(button).toBe(screen.getByTestId("save"));
  expect(button.getAttribute("aria-description")).toBe("Applies settings");
  expect(button.style.marginLeft).toBe("8px");
  expect(button.style.transform).toBe("scale(2)");
  fireEvent.click(button);
  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onClick).toHaveBeenCalledTimes(1);

  const input = screen.getByTestId("name");
  expect(input.id).toBe("name-input");
  fireEvent.change(input, { target: { value: "Ada" } });
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChangeText).toHaveBeenCalledExactlyOnceWith("Ada");

  rerender(
    <Button onPress={cancelPress} onClick={onClick} style={false}>
      Cancel
    </Button>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onClick).toHaveBeenCalledTimes(1);
});
