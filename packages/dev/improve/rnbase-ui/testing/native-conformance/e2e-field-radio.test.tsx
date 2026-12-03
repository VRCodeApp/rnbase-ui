import * as React from "react";
import { Text } from "react-native";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { Field } from "@rnbase-ui/react/field";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";
import { Select } from "@rnbase-ui/react/select";
import { nativeBubble, nativePublicHost, renderUnderPortalHost } from "#overlay-fixture";

function expectNoErrors(...messages: string[]) {
  for (const message of messages) expect(screen.queryByText(message)).toBeNull();
}

const items = [
  { label: "select", value: null },
  { label: "one", value: "one" },
  { label: "two", value: "two" },
  { label: "three", value: "three" },
  { label: "four", value: "four" },
];

describe("e2e", () => {
  describe("<Field />", () => {
    describe("validationMode=onChange", () => {
      it("<Field.Control />", async () => {
        const errors = ["valueMissing error", "tooShort error", "custom error"];
        await render(
          <Field.Root
            validationMode="onChange"
            validate={(val) => (val === "abcd" ? "custom error" : null)}
          >
            <Field.Control required minLength={3} defaultValue="" testID="input" />
            <Field.Error match="valueMissing">valueMissing error</Field.Error>
            <Field.Error match="tooShort">tooShort error</Field.Error>
            <Field.Error match="customError" />
          </Field.Root>,
        );
        const input = screen.getByTestId("input");
        let eventCount = 0;
        const edit = (text: string) =>
          fireEvent(input, "change", {
            nativeEvent: { text, eventCount: ++eventCount },
          });

        expectNoErrors(...errors);
        await edit("a");
        expect(screen.getByText(errors[1])).toBeVisible();
        await edit("");
        expect(screen.getByText(errors[0])).toBeVisible();

        for (const text of ["a", "ab", "abc"]) await edit(text);
        expect(input).toHaveDisplayValue("abc");
        expectNoErrors(...errors);

        await edit("abcd");
        expect(input).toHaveDisplayValue("abcd");
        expect(screen.getByText(errors[2])).toBeVisible();

        await edit("abc");
        expect(input).toHaveDisplayValue("abc");
        expectNoErrors(...errors);

        await edit("ab");
        expect(input).toHaveDisplayValue("ab");
        expect(screen.getByText(errors[1])).toBeVisible();

        await edit("a");
        await edit("");
        expect(input).toHaveDisplayValue("");
        expect(screen.getByText(errors[0])).toBeVisible();
      });

      it("<Select />", async () => {
        const errors = ["valueMissing error", "error one", "error three"];
        await renderUnderPortalHost(
          <Field.Root
            validationMode="onChange"
            validate={(value) => (value === "one" || value === "three" ? `error ${value}` : null)}
          >
            <Select.Root items={items} required>
              <Select.Trigger testID="select-trigger">
                <Select.Value />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner sideOffset={8}>
                  <Select.Popup testID="select-popup">
                    <Select.ScrollUpArrow />
                    <Select.List>
                      {items.map(({ label, value }) => (
                        <Select.Item key={label} value={value} testID={`option-${label}`}>
                          <Select.ItemText>{label}</Select.ItemText>
                        </Select.Item>
                      ))}
                    </Select.List>
                    <Select.ScrollDownArrow />
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
            <Field.Error match="valueMissing">valueMissing error</Field.Error>
            <Field.Error match="customError" />
          </Field.Root>,
        );

        const trigger = screen.getByTestId("select-trigger");
        const choose = async (label: string) => {
          await fireEvent.press(trigger);
          const popup = screen.getByTestId("select-popup");
          await fireEvent.press(within(popup).getByTestId(`option-${label}`));
          expect(within(trigger).getByText(label, { exact: true })).toBeVisible();
        };
        expectNoErrors(...errors);
        expect(within(trigger).getByText("select", { exact: true })).toBeVisible();

        await choose("one");
        expect(screen.getByText(errors[1])).toBeVisible();
        await choose("two");
        expectNoErrors(...errors);
        await choose("select");
        expect(screen.getByText(errors[0])).toBeVisible();
        await choose("three");
        expect(screen.getByText(errors[2])).toBeVisible();
        await choose("four");
        expectNoErrors(...errors);
      });
    });
  });

  describe("<Radio />", () => {
    it("loops focus by default", async () => {
      await render(
        <RadioGroup aria-labelledby="apples-caption" defaultValue="fuji-apple">
          <Text nativeID="apples-caption">Best apple</Text>
          {[
            ["one", "fuji-apple", "Fuji"],
            ["two", "gala-apple", "Gala"],
            ["three", "granny-smith-apple", "Granny Smith"],
          ].map(([id, value, label]) => (
            <Radio.Root key={id} testID={id} value={value} accessibilityLabel={label}>
              <Radio.Indicator />
            </Radio.Root>
          ))}
        </RadioGroup>,
      );
      const one = screen.getByTestId("one");
      const two = screen.getByTestId("two");
      const three = screen.getByTestId("three");
      const commands = new Map(
        [one, two, three].map((node) => {
          const focus = jest.fn();
          Object.defineProperty(nativePublicHost(node), "focus", {
            configurable: true,
            value: focus,
          });
          return [node, focus];
        }),
      );

      // The renderer has no OS Tab traversal. Check the initial composite selection and deliver focus to the first radio.
      expect(one).toHaveProp("focusable", true);
      expect(one).toBeChecked();
      expect(two).not.toBeChecked();
      expect(three).not.toBeChecked();
      await nativeBubble(one, "onFocus", { nativeEvent: {} });
      expect(one).toHaveProp("data-composite-highlighted", "");
      const move = async (from: typeof one, to: typeof one, key: string) => {
        for (const command of commands.values()) command.mockClear();
        const event = await nativeBubble(from, "onKeyDown", { key, nativeEvent: { key } });
        expect(event.defaultPrevented).toBe(true);
        for (const [node, command] of commands)
          expect(command).toHaveBeenCalledTimes(node === to ? 1 : 0);
        await nativeBubble(from, "onBlur", { nativeEvent: {} });
        await nativeBubble(to, "onFocus", { nativeEvent: {} });
        expect(to).toHaveProp("data-composite-highlighted", "");
        expect(to).toBeChecked();
        expect(from).not.toHaveProp("data-composite-highlighted");
      };

      await move(one, two, "ArrowRight");
      await move(two, one, "ArrowLeft");
      await move(one, three, "ArrowLeft");
    });
  });
});
