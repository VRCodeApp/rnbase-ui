import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Input } from "@rnbase-ui/react/input";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { createRef, type ComponentRef, type Ref } from "react";

const { renderFixture } = require("#fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  comboboxKeyboard,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

function Suggestions({ listRef }: { listRef?: Ref<ComponentRef<typeof Autocomplete.List>> }) {
  return (
    <Autocomplete.Portal>
      <Autocomplete.Positioner>
        <Autocomplete.Popup>
          <Autocomplete.List ref={listRef} testID="list">
            {(item: string) => (
              <Autocomplete.Item key={item} value={item}>
                {item}
              </Autocomplete.Item>
            )}
          </Autocomplete.List>
        </Autocomplete.Popup>
      </Autocomplete.Positioner>
    </Autocomplete.Portal>
  );
}

function submitEditing(input: ReturnType<typeof screen.getByTestId>, text: string) {
  let prevented = false;
  return fireEvent(input, "submitEditing", {
    nativeEvent: { text },
    preventDefault() {
      prevented = true;
    },
    isDefaultPrevented() {
      return prevented;
    },
    stopPropagation: jest.fn(),
  });
}

async function submitAfterRequestingListFocus() {
  const onFormSubmit = jest.fn();
  const listRef = createRef<ComponentRef<typeof Autocomplete.List>>();
  const { user } = await renderComboboxEditing(
    renderFixture,
    <Form onFormSubmit={onFormSubmit}>
      <Field.Root name="q">
        <Autocomplete.Root items={["alpha", "alpine"]} submitOnItemClick>
          <Autocomplete.Input testID="input" ref={comboboxEditingRef("input", true)} />
          <Suggestions listRef={listRef} />
        </Autocomplete.Root>
      </Field.Root>
    </Form>,
  );
  const input = screen.getByTestId("input");
  await user.type(input, "al", { skipBlur: true });
  await comboboxKeyboard("{ArrowDown}");
  expect(await screen.findByRole("option", { name: "alpha" })).toHaveProp("data-highlighted", "");
  expect(listRef.current).toBeTruthy();

  await act(() => listRef.current?.focus());
  expectComboboxHostFocus(input, true);
  await submitEditing(input, "al");

  expect(onFormSubmit).toHaveBeenCalledTimes(1);
  expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ q: "alpha" });
}

describe("<Autocomplete.Root />", () => {
  describe("prop: submitOnItemClick", () => {
    it("submits the form of the input when only the input is inside the form", async () => {
      const onFormSubmit = jest.fn();
      const user = userEvent.setup();
      await render(
        <Autocomplete.Root items={["alpha"]} name="q" submitOnItemClick>
          <Form onFormSubmit={onFormSubmit}>
            <Autocomplete.Input />
          </Form>
          <Suggestions />
        </Autocomplete.Root>,
      );

      await user.type(screen.getByRole("combobox"), "a", { skipBlur: true });
      await user.press(await screen.findByRole("option", { name: "alpha" }));

      expect(onFormSubmit).toHaveBeenCalledTimes(1);
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ q: "alpha" });
    });

    it("submits its own form when an unscoped control in another form owns the validation ref", async () => {
      const onFormSubmit = jest.fn();
      const onOtherSubmit = jest.fn();
      const user = userEvent.setup();
      await render(
        <>
          <Form onFormSubmit={onFormSubmit}>
            <Autocomplete.Root items={["alpha"]} submitOnItemClick>
              <Autocomplete.Input />
              <Suggestions />
            </Autocomplete.Root>
          </Form>
          <Form onFormSubmit={onOtherSubmit}>
            <Input aria-label="Unrelated input" />
          </Form>
        </>,
      );

      await user.type(screen.getByRole("combobox"), "a", { skipBlur: true });
      await user.press(await screen.findByRole("option", { name: "alpha" }));

      expect(onFormSubmit).toHaveBeenCalledTimes(1);
      expect(onOtherSubmit).not.toHaveBeenCalled();
    });

    it(
      "focusing the listbox should keep the input focused and maintain functionality",
      submitAfterRequestingListFocus,
    );
  });

  describe("Form", () => {
    it(
      "pressing Enter in the List when it has focus submits the owning form",
      submitAfterRequestingListFocus,
    );

    it("submits the highlighted item when the List directly receives Enter", async () => {
      const onFormSubmit = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="q">
            <Autocomplete.Root items={["alpha", "alpine"]} submitOnItemClick>
              <Autocomplete.Input testID="input" ref={comboboxEditingRef("input", true)} />
              <Suggestions listRef={comboboxEditingRef("list", false)} />
            </Autocomplete.Root>
          </Field.Root>
        </Form>,
      );
      const input = screen.getByTestId("input");
      await user.type(input, "al", { skipBlur: true });
      await comboboxKeyboard("{ArrowDown}");
      expect(await screen.findByRole("option", { name: "alpha" })).toHaveProp(
        "data-highlighted",
        "",
      );

      const list = screen.getByTestId("list");
      await focusComboboxHost(list);
      expectComboboxHostFocus(list, true);
      expect(screen.getByRole("option", { name: "alpha" })).toHaveProp("data-highlighted", "");
      await comboboxKeyDown(list, { key: "Enter" });

      expect(onFormSubmit).toHaveBeenCalledTimes(1);
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ q: "alpha" });
    });
  });

  describe("Field", () => {
    it("prop: validationMode=onSubmit", async () => {
      const user = userEvent.setup();
      await render(
        <Form>
          <Field.Root validate={(value) => (value === "one" ? "error" : null)}>
            <Autocomplete.Root required>
              <Autocomplete.Input testID="input" />
              <Autocomplete.Portal>
                <Autocomplete.Positioner>
                  <Autocomplete.Popup>
                    <Autocomplete.List>
                      <Autocomplete.Item value="one">Option 1</Autocomplete.Item>
                      <Autocomplete.Item value="two">Option 2</Autocomplete.Item>
                    </Autocomplete.List>
                  </Autocomplete.Popup>
                </Autocomplete.Positioner>
              </Autocomplete.Portal>
            </Autocomplete.Root>
          </Field.Root>
          <Button type="submit">submit</Button>
        </Form>,
      );
      const input = screen.getByTestId("input");
      expect(input).not.toHaveProp("aria-invalid");

      await user.press(screen.getByRole("button", { name: "submit" }));
      await waitFor(() => expect(input).toHaveProp("aria-invalid", true));

      await user.type(input, "two");
      expect(input).not.toHaveProp("aria-invalid");

      await user.clear(input);
      await user.type(input, "one");
      expect(input).toHaveProp("aria-invalid", true);

      await user.clear(input);
      await user.type(input, "three");
      expect(input).not.toHaveProp("aria-invalid");
    });
  });
});
