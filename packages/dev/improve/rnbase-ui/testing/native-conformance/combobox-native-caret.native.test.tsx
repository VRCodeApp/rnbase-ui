import { Combobox } from "@rnbase-ui/react/combobox";
import { screen } from "@testing-library/react-native";
import { createRef, type ComponentRef } from "react";
import type { TextInput } from "react-native";

const { renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  expectComboboxHostFocus,
  renderComboboxEditing,
  setComboboxSelection,
} = require("#combobox-editing-fixture");

async function expectNativeCaretDefault(key: "Home" | "End", text: string) {
  const inputRef = createRef<ComponentRef<typeof TextInput>>();
  const onKeyDown = jest.fn();
  const onChangeText = jest.fn();
  const onSelectionChange = jest.fn();
  const { user } = await renderComboboxEditing(
    renderFixture,
    <Combobox.Root>
      <Combobox.Input
        testID="caret"
        ref={(host) => {
          inputRef.current = host;
          comboboxEditingRef("caret", true)(host);
        }}
        onKeyDown={onKeyDown}
        onChangeText={onChangeText}
        onSelectionChange={onSelectionChange}
      />
    </Combobox.Root>,
  );
  const input = screen.getByTestId("caret");
  expect(input.type).toBe("TextInput");
  expect(inputRef.current === nativePublicHost(input)).toBe(true);
  await user.type(input, text, { skipBlur: true });
  expect(input).toHaveDisplayValue(text);
  await setComboboxSelection(input, 2, 3);
  expect(onSelectionChange.mock.lastCall?.[0].nativeEvent.selection).toEqual({ start: 2, end: 3 });
  onKeyDown.mockClear();
  onChangeText.mockClear();
  onSelectionChange.mockClear();

  const delivered = await comboboxKeyDown(input, { key });

  expect(onKeyDown).toHaveBeenCalledTimes(1);
  expect(onKeyDown.mock.lastCall?.[0].nativeEvent === delivered.nativeEvent).toBe(true);
  expect(delivered.nativeEvent.target === inputRef.current).toBe(true);
  expect(delivered.defaultPrevented).toBe(false);
  expect(delivered.baseUIHandlerPrevented).toBe(true);
  expect(input).toHaveDisplayValue(text);
  expect(input).not.toHaveProp("selection");
  expectComboboxHostFocus(input, true);
  expect(onChangeText).not.toHaveBeenCalled();
  expect(onSelectionChange).not.toHaveBeenCalled();
}

describe("<Combobox.Input />", () => {
  describe("interaction behavior", () => {
    it("pressing Home moves caret to start", () => expectNativeCaretDefault("Home", "banana"));

    it("pressing End moves caret to end", () => expectNativeCaretDefault("End", "apple"));
  });
});
