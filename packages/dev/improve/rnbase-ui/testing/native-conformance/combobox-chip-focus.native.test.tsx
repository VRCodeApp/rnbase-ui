import { Combobox } from "@rnbase-ui/react/combobox";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { createRef, type ComponentRef } from "react";

function focusEvent(type: "focus" | "blur", target: object | null) {
  return { type, target, currentTarget: target, nativeEvent: { type } };
}

describe("<Combobox.Chip />", () => {
  describe("interaction behavior", () => {
    it("closes the popup when a chip receives focus", async () => {
      const chip = createRef<ComponentRef<typeof Combobox.Chip>>();
      const input = createRef<ComponentRef<typeof Combobox.Input>>();
      const onOpenChange = jest.fn();
      await render(
        <Combobox.Root
          multiple
          defaultOpen
          defaultValue={["apple", "banana"]}
          onOpenChange={onOpenChange}
        >
          <Combobox.Input ref={input} testID="input" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List testID="list">
                  <Combobox.Item value="a">a</Combobox.Item>
                  <Combobox.Item value="b">b</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
          <Combobox.Chips>
            <Combobox.Chip ref={chip} testID="chip-apple">
              apple
            </Combobox.Chip>
            <Combobox.Chip testID="chip-banana">banana</Combobox.Chip>
          </Combobox.Chips>
        </Combobox.Root>,
      );

      expect(screen.getByTestId("list")).toHaveProp("role", "list");
      const editor = screen.getByTestId("input");
      await userEvent.setup().press(editor);
      await fireEvent(editor, "focus", focusEvent("focus", input.current));
      expect(screen.getByTestId("list")).toBeOnTheScreen();
      expect(onOpenChange).not.toHaveBeenCalled();

      const apple = screen.getByTestId("chip-apple");
      expect(chip.current).toBeTruthy();
      await act(() => chip.current?.focus());
      await fireEvent(editor, "blur", focusEvent("blur", input.current));
      const focus = focusEvent("focus", chip.current);
      await fireEvent(apple, "focus", focus);

      await waitFor(() =>
        expect(screen.queryByTestId("list", { includeHiddenElements: true })).toBeNull(),
      );
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "focus-out", event: focus.nativeEvent }),
      );
    });
  });
});
