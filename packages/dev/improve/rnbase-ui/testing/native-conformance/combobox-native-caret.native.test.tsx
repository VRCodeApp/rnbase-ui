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
  focusComboboxHost,
  renderComboboxEditing,
  setComboboxSelection,
} = require("#combobox-editing-fixture");

async function mountEditor(text: string, style?: React.ComponentProps<typeof TextInput>["style"]) {
  const inputRef = createRef<ComponentRef<typeof TextInput>>();
  const onKeyDown = jest.fn();
  const onChangeText = jest.fn();
  const onSelectionChange = jest.fn();
  const { user } = await renderComboboxEditing(
    renderFixture,
    <Combobox.Root>
      <Combobox.Input
        testID="caret"
        style={style}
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
  await focusComboboxHost(input);
  await user.type(input, text, { skipBlur: true });
  expect(input).toHaveDisplayValue(text);
  return { input, inputRef, onKeyDown, onChangeText, onSelectionChange, text };
}

async function expectNativeCaretDefault(
  editor: Awaited<ReturnType<typeof mountEditor>>,
  key: "Home" | "End",
) {
  const { input, inputRef, onKeyDown, onChangeText, onSelectionChange, text } = editor;
  for (const callback of [onKeyDown, onChangeText, onSelectionChange]) callback.mockClear();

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

async function expectDefaultWithSelectedText(
  editor: Awaited<ReturnType<typeof mountEditor>>,
  key: "Home" | "End",
) {
  await setComboboxSelection(editor.input, 2, 3);
  expect(editor.onSelectionChange.mock.lastCall?.[0].nativeEvent.selection).toEqual({
    start: 2,
    end: 3,
  });
  await expectNativeCaretDefault(editor, key);
}

describe("<Combobox.Input />", () => {
  describe("interaction behavior", () => {
    it("pressing Home moves caret to start", async () => {
      const editor = await mountEditor("banana");
      await expectNativeCaretDefault(editor, "Home");
      await expectDefaultWithSelectedText(editor, "Home");
    });

    it("pressing End moves caret to end", async () => {
      const editor = await mountEditor("apple");
      await expectNativeCaretDefault(editor, "End");
      await expectDefaultWithSelectedText(editor, "End");
    });

    it("scrolls to the start and end when pressing Home/End on overflowing input", async () => {
      const text = "this is a very long combobox value";
      const style = { width: 64, fontSize: 20 };
      const editor = await mountEditor(text, style);
      expect(editor.input).toHaveStyle(style);
      await setComboboxSelection(editor.input, text.length, text.length);
      expect(editor.onSelectionChange.mock.lastCall?.[0].nativeEvent.selection).toEqual({
        start: text.length,
        end: text.length,
      });

      await expectNativeCaretDefault(editor, "Home");
      // Supply the OS notification before the next key. The renderer has no native viewport.
      await setComboboxSelection(editor.input, 0, 0);
      expect(editor.onSelectionChange.mock.lastCall?.[0].nativeEvent.selection).toEqual({
        start: 0,
        end: 0,
      });
      await expectNativeCaretDefault(editor, "End");
    });
  });
});
