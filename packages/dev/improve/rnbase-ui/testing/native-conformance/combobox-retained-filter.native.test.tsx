import { Combobox } from "@rnbase-ui/react/combobox";
import { screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";

const { queryNativeRole, renderFixture } = require("#fixture");
const {
  comboboxClear,
  comboboxEditingRef,
  comboboxKeyDown,
  comboboxMousePress,
  expectComboboxHostFocus,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

type InputChange = NonNullable<Combobox.Root.Props<string, true>["onInputValueChange"]>;
const fruit = ["apple", "apricot", "banana"];
const twoItems = ["apple", "banana"];

function RetainedFilter({
  inputOutside = false,
  clearOnClose = false,
  showEmpty = false,
  items = fruit,
  onInputValueChange,
}: {
  inputOutside?: boolean;
  clearOnClose?: boolean;
  showEmpty?: boolean;
  items?: string[];
  onInputValueChange?: InputChange;
}) {
  const [query, setQuery] = useState("");
  const editor = <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />;
  return (
    <Combobox.Root
      multiple
      items={items}
      {...(clearOnClose ? { inputValue: query } : {})}
      onInputValueChange={(value, details) => {
        onInputValueChange?.(value, details);
        if (clearOnClose && !details.isCanceled) setQuery(value);
      }}
      onOpenChange={(open, details) => {
        if (!open) {
          details.preventUnmountOnClose();
          if (clearOnClose) setQuery("");
        }
      }}
    >
      {inputOutside && editor}
      <Combobox.Trigger testID="trigger" ref={comboboxEditingRef("trigger", false)}>
        Open
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup testID="popup">
            {!inputOutside && editor}
            {showEmpty && <Combobox.Empty>No matches</Combobox.Empty>}
            <Combobox.List>
              {(item: string) => (
                <Combobox.Item key={item} value={item}>
                  {item}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

function editorHost() {
  return screen.getByTestId("input", { includeHiddenElements: true });
}

function popupHost() {
  return screen.getByTestId("popup", { includeHiddenElements: true });
}

async function toggleFromTrigger() {
  await comboboxMousePress(screen.getByTestId("trigger", { includeHiddenElements: true }), true);
}

async function closeWithEscape() {
  await comboboxKeyDown(editorHost(), { key: "Escape" });
  await waitFor(() => expect(popupHost()).toHaveProp("data-ending-style", ""));
}

describe("<Combobox.Root />", () => {
  describe("prop: multiple", () => {
    it('clears the pending filter with the "input-clear" reason when reopening interrupts the close animation', async () => {
      const onInputValueChange = jest.fn<void, Parameters<InputChange>>((_, details) => {
        if (details.isItemPress) details.cancel();
      });
      const { user } = await renderComboboxEditing(
        renderFixture,
        <RetainedFilter onInputValueChange={onInputValueChange} />,
      );
      await toggleFromTrigger();
      await waitFor(() => expectComboboxHostFocus(editorHost(), true));
      await user.type(editorHost(), "app", { skipBlur: true });
      await closeWithEscape();
      const callsBeforeReopen = onInputValueChange.mock.calls.length;

      await toggleFromTrigger();

      await waitFor(() => expect(editorHost()).toHaveDisplayValue(""));
      const cleanupCalls = onInputValueChange.mock.calls
        .slice(callsBeforeReopen)
        .filter(([value]) => value === "");
      expect(cleanupCalls).toHaveLength(1);
      const details = cleanupCalls[0][1];
      expect(details.reason).toBe("input-clear");
      expect(details.isItemPress).toBeUndefined();
      expect(details.event).toEqual(expect.objectContaining({ type: "base-ui" }));
    });

    it("releases the frozen query when reopening during the close animation with the input outside the popup", async () => {
      const { user } = await renderComboboxEditing(renderFixture, <RetainedFilter inputOutside />);
      await user.type(editorHost(), "app", { skipBlur: true });
      await closeWithEscape();

      await toggleFromTrigger();

      await waitFor(() => expect(editorHost()).toHaveDisplayValue(""));
      expect(await screen.findByRole("option", { name: "banana" })).toBeOnTheScreen();
    });

    it("keeps filtered popup content stable when input changes during the close animation", async () => {
      const { user } = await renderComboboxEditing(renderFixture, <RetainedFilter />);
      await toggleFromTrigger();
      await user.type(editorHost(), "ap", { skipBlur: true });
      await closeWithEscape();

      await comboboxClear(editorHost());

      expect(editorHost()).toHaveDisplayValue("");
      expect(screen.getByText("apple", { includeHiddenElements: true })).toBeOnTheScreen();
      expect(screen.getByText("apricot", { includeHiddenElements: true })).toBeOnTheScreen();
      expect(screen.queryByText("banana", { includeHiddenElements: true })).toBeNull();
    });

    it("clears the deferred popup input when reopening during close animation", async () => {
      const { user } = await renderComboboxEditing(renderFixture, <RetainedFilter showEmpty />);
      await toggleFromTrigger();
      await user.type(editorHost(), "zz", { skipBlur: true });
      expect(await queryNativeRole("findByRole", "status")).toHaveTextContent("No matches");
      await closeWithEscape();

      await toggleFromTrigger();

      await waitFor(() => expect(popupHost()).not.toHaveProp("data-ending-style"));
      expect(editorHost()).toHaveDisplayValue("");
      expect(screen.getByText("apple")).toBeOnTheScreen();
      expect(screen.getByText("banana")).toBeOnTheScreen();
    });

    it("does not emit another clear when controlled input is already empty on interrupted close", async () => {
      const onInputValueChange = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <RetainedFilter clearOnClose items={twoItems} onInputValueChange={onInputValueChange} />,
      );
      await toggleFromTrigger();
      await user.type(editorHost(), "zz", { skipBlur: true });
      await closeWithEscape();
      expect(editorHost()).toHaveDisplayValue("");
      const callsBeforeReopen = onInputValueChange.mock.calls.length;

      await toggleFromTrigger();

      await waitFor(() => expect(popupHost()).not.toHaveProp("data-ending-style"));
      expect(editorHost()).toHaveDisplayValue("");
      expect(onInputValueChange).toHaveBeenCalledTimes(callsBeforeReopen);
    });
  });
});
