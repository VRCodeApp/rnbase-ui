import { Combobox } from "@rnbase-ui/react/combobox";
import { screen } from "@testing-library/react-native";
import { TextInput } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

describe("<Combobox.Trigger />", () => {
  describe("interaction behavior", () => {
    it("does not open on ArrowDown/ArrowUp when reference is a textarea", async () => {
      const onOpenChange = jest.fn();
      const onItemHighlighted = jest.fn();
      const onKeyDown = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root onOpenChange={onOpenChange} onItemHighlighted={onItemHighlighted}>
          <Combobox.Trigger testID="trigger" ref={comboboxEditingRef("trigger", false)}>
            Open
          </Combobox.Trigger>
          <Combobox.Input
            testID="notes"
            aria-label="notes"
            render={<TextInput multiline />}
            ref={comboboxEditingRef("notes", true)}
            onKeyDown={onKeyDown}
          />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Item value="alpha">Alpha</Combobox.Item>
                  <Combobox.Item value="beta">Beta</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );
      const notes = screen.getByTestId("notes");
      const trigger = screen.getByTestId("trigger");
      expect(notes).toHaveProp("multiline", true);
      await focusComboboxHost(notes);
      expectComboboxHostFocus(notes, true);

      for (const key of ["ArrowDown", "ArrowUp"]) {
        const arrow = await comboboxKeyDown(notes, { key }, true);
        expect(onKeyDown.mock.lastCall?.[0].nativeEvent).toBe(arrow.nativeEvent);
        expect(arrow.defaultPrevented).toBe(false);
        expectComboboxHostFocus(notes, true);
        expect(queryNativeRole("queryByRole", "list")).toBeNull();
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(onItemHighlighted).not.toHaveBeenCalled();
      }
      expect(onKeyDown).toHaveBeenCalledTimes(2);

      await focusComboboxHost(trigger);
      const open = await comboboxKeyDown(trigger, { key: "ArrowDown" });
      expect(onOpenChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "list-navigation", event: open.nativeEvent })],
      ]);
      expect(queryNativeRole("getByRole", "list")).toBeOnTheScreen();
      expectComboboxHostFocus(notes, true);
      const activeOption = notes.props["aria-activedescendant"];
      onItemHighlighted.mockClear();
      const up = await comboboxKeyDown(notes, { key: "ArrowUp" }, true);
      expect(up.defaultPrevented).toBe(false);
      expect(onItemHighlighted).not.toHaveBeenCalled();
      expect(notes.props["aria-activedescendant"]).toBe(activeOption);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
    });
  });
});
