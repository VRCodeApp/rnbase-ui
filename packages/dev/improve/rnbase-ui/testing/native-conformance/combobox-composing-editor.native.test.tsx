import { Combobox } from "@rnbase-ui/react/combobox";
import { fireEvent, render, screen } from "@testing-library/react-native";
import changes from "#combobox-composing-edits";

jest.mock("react-native/Libraries/Utilities/Platform", () =>
  jest.requireActual("react-native/Libraries/Utilities/Platform.android"),
);
jest.unmock("react-native/Libraries/Components/TextInput/TextInput");

describe("<Combobox.Input /> on Android", () => {
  it("propagates changes during Android composition", async () => {
    const onInputValueChange = jest.fn();
    await render(
      <Combobox.Root onInputValueChange={onInputValueChange}>
        <Combobox.Input />
      </Combobox.Root>,
    );
    const editor = screen.getByRole("combobox");
    expect(editor.type).toBe("AndroidTextInput");
    expect(onInputValueChange).not.toHaveBeenCalled();

    // Each batch was captured before finishComposingText on the stock Android editor.
    expect(changes).toHaveLength(2);
    for (const [index, marked] of ["a", "ab"].entries()) {
      const batch = changes[index]!;
      const callsBefore = onInputValueChange.mock.calls.length;
      for (const nativeEvent of batch) {
        await fireEvent(editor, "change", { nativeEvent });
      }
      const calls = onInputValueChange.mock.calls.slice(callsBefore);
      expect(calls).toContainEqual([marked, expect.objectContaining({ reason: "input-change" })]);
      expect(batch).toContain(calls.at(-1)?.[1].event);
      expect(editor).toHaveProp("text", marked);
    }
  });
});
