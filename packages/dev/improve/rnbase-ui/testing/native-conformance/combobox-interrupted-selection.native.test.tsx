import { Combobox } from "@rnbase-ui/react/combobox";
import { screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { ComboboxRestorationProbe } from "#combobox-restoration-probe";

const { queryNativeRole, renderFixture } = require("#fixture");
const {
  comboboxClear,
  comboboxEditingRef,
  comboboxKeyboard,
  comboboxKeyDown,
  comboboxMousePress,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

const fruit = ["apple", "apricot", "banana"];
const capitalFruit = ["Apple", "Banana", "Cherry"];
type OpenChange = NonNullable<Combobox.Root.Props<string>["onOpenChange"]>;
type ValueChange = NonNullable<Combobox.Root.Props<string>["onValueChange"]>;

function Editor() {
  return <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />;
}

function Trigger({ showValue = false }: { showValue?: boolean }) {
  return (
    <Combobox.Trigger testID="trigger" ref={comboboxEditingRef("trigger", false)}>
      {showValue ? (
        <Text>
          <Combobox.Value placeholder="Select a fruit" />
        </Text>
      ) : (
        "Open"
      )}
    </Combobox.Trigger>
  );
}

function Suggestions({ outside = false, empty = false }: { outside?: boolean; empty?: boolean }) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner>
        <Combobox.Popup testID="popup" aria-label="Fruits">
          {!outside && <Editor />}
          {empty && <Combobox.Empty>No matches</Combobox.Empty>}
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
  );
}

function retainClose(open: boolean, details: Combobox.Root.OpenChangeEventDetails) {
  if (!open) details.preventUnmountOnClose();
}

function input() {
  return screen.getByTestId("input", { includeHiddenElements: true });
}

function popup() {
  return screen.getByTestId("popup", { includeHiddenElements: true });
}

function trigger() {
  return screen.getByTestId("trigger", { includeHiddenElements: true });
}

async function pressTrigger() {
  await comboboxMousePress(trigger(), true);
}

async function expectEnding() {
  await waitFor(() => expect(popup()).toHaveProp("data-ending-style", ""));
}

function expectOptions(names: string[]) {
  expect(screen.getAllByRole("option")).toEqual(
    names.map((name) => screen.getByRole("option", { name })),
  );
}

async function openAndFocus() {
  await pressTrigger();
  await waitFor(() => expectComboboxHostFocus(input(), true));
}

describe("<Combobox.Root />", () => {
  describe("input inside popup composition", () => {
    it("selects with the keyboard, restores focus, and resets the query on reopen", async () => {
      const onValueChange = jest.fn<void, Parameters<ValueChange>>();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root items={capitalFruit} onValueChange={onValueChange}>
          <Trigger showValue />
          <Suggestions />
        </Combobox.Root>,
      );
      await openAndFocus();
      await user.type(input(), "ban", { skipBlur: true });
      await comboboxKeyboard("{ArrowDown}");
      const enter = await comboboxKeyDown(input(), { key: "Enter" });

      await waitFor(() => expect(queryNativeRole("queryByRole", "dialog")).toBeNull());
      expectComboboxHostFocus(trigger(), true);
      expect(trigger()).toHaveTextContent("Banana");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        "Banana",
        expect.objectContaining({ reason: "item-press", event: enter.nativeEvent }),
      );

      await pressTrigger();

      expect(input()).toHaveDisplayValue("");
      const banana = await screen.findByRole("option", { name: "Banana" });
      expect(banana).toHaveProp("data-selected", "");
      await waitFor(() => expect(banana).toHaveProp("data-highlighted", ""));
    });

    it("clears a single-select query and restores the selection when reopening during the close animation", async () => {
      const onItemHighlighted = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root
          items={["Apple", "Banana"]}
          defaultValue="Banana"
          onOpenChange={retainClose}
          onItemHighlighted={onItemHighlighted}
        >
          <Trigger />
          <ComboboxRestorationProbe />
          <Suggestions empty />
        </Combobox.Root>,
      );
      await openAndFocus();
      await comboboxClear(input());
      await user.type(input(), "banana", { skipBlur: true });
      await comboboxKeyboard("{Escape}");
      await expectEnding();
      onItemHighlighted.mockClear();

      await pressTrigger();

      await waitFor(() => expect(popup()).not.toHaveProp("data-ending-style"));
      expect(input()).toHaveDisplayValue("");
      expect(screen.getByRole("option", { name: "Apple" })).toBeOnTheScreen();
      await waitFor(() =>
        expect(screen.getByRole("option", { name: "Banana" })).toHaveProp("data-highlighted", ""),
      );
      const banana = screen.getByRole("option", { name: "Banana" });
      expect(input()).toHaveProp("aria-activedescendant", banana.props.nativeID);
      expect(screen.getByTestId("selected-index")).toHaveTextContent(/^1$/);
      expect(onItemHighlighted).toHaveBeenCalledWith(
        "Banana",
        expect.objectContaining({ index: 1 }),
      );
    });

    it("preserves a typed query when input reopens single-select during the close animation", async () => {
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root items={["Apple", "Banana"]} onOpenChange={retainClose}>
          <Trigger />
          <Suggestions empty />
        </Combobox.Root>,
      );
      await openAndFocus();
      await user.type(input(), "ap", { skipBlur: true });
      await comboboxKeyboard("{Escape}");
      await expectEnding();

      await focusComboboxHost(input());
      await comboboxKeyboard("b");

      await waitFor(() => expect(popup()).not.toHaveProp("data-ending-style"));
      expect(input()).toHaveDisplayValue("apb");
      expect(queryNativeRole("getByRole", "status")).toHaveTextContent("No matches");
      expect(screen.queryByRole("option")).toBeNull();
    });
  });

  describe("reopening during the close animation", () => {
    it("shows every item when a controlled reopen interrupts a canceled mirrored-selection clear", async () => {
      const onInputClear = jest.fn();
      function App() {
        const [open, setOpen] = useState(false);
        const [inputValue, setInputValue] = useState("");
        return (
          <>
            <Pressable testID="open" role="button" onPress={() => setOpen(true)}>
              <Text>Open</Text>
            </Pressable>
            <Combobox.Root
              items={fruit}
              open={open}
              onOpenChange={(next, details) => {
                retainClose(next, details);
                setOpen(next);
              }}
              onValueChange={(value: string | null) => setInputValue(value ?? "")}
              inputValue={inputValue}
              onInputValueChange={(value, details) => {
                if (details.reason === "input-clear") {
                  details.cancel();
                  onInputClear(value, details);
                } else {
                  setInputValue(value);
                }
              }}
            >
              <Suggestions />
            </Combobox.Root>
          </>
        );
      }
      const { user } = await renderComboboxEditing(renderFixture, <App />);
      await user.press(screen.getByTestId("open"));
      await user.type(input(), "ap", { skipBlur: true });
      await user.press(await screen.findByRole("option", { name: "apple" }));
      await expectEnding();

      await user.press(screen.getByTestId("open"));

      await waitFor(() => expect(popup()).not.toHaveProp("data-ending-style"));
      expect(input()).toHaveDisplayValue("apple");
      await waitFor(() => expectOptions(fruit));
      expect(onInputClear).toHaveBeenCalledWith(
        "",
        expect.objectContaining({
          reason: "input-clear",
          isCanceled: true,
        }),
      );
    });

    it("opens blank when the input only mirrors the selection (single, input inside popup)", async () => {
      function App() {
        const [value, setValue] = useState<string | null>(null);
        const [inputValue, setInputValue] = useState("");
        return (
          <Combobox.Root
            items={fruit}
            value={value}
            onValueChange={(next) => {
              setValue(next);
              setInputValue(next ?? "");
            }}
            inputValue={inputValue}
            onInputValueChange={setInputValue}
            onOpenChange={retainClose}
          >
            <Trigger />
            <Suggestions />
          </Combobox.Root>
        );
      }
      const { user } = await renderComboboxEditing(renderFixture, <App />);
      await openAndFocus();
      await user.type(input(), "ap", { skipBlur: true });
      await waitFor(() => expectOptions(["apple", "apricot"]));
      await user.press(screen.getByRole("option", { name: "apple" }));
      await expectEnding();

      await pressTrigger();

      await waitFor(() => expect(input()).toHaveDisplayValue(""));
      await waitFor(() => expectOptions(fruit));
    });

    it("keeps an input value set in the same batch as a controlled reopen (input inside popup)", async () => {
      const onInputValueChange = jest.fn();
      function App() {
        const [open, setOpen] = useState(false);
        const [inputValue, setInputValue] = useState("");
        return (
          <>
            <Pressable
              testID="preset"
              role="button"
              onPress={() => {
                setInputValue("banana");
                setOpen(true);
              }}
            >
              <Text>preset</Text>
            </Pressable>
            <Combobox.Root
              items={fruit}
              open={open}
              onOpenChange={(next, details) => {
                retainClose(next, details);
                setOpen(next);
              }}
              inputValue={inputValue}
              onInputValueChange={(value, details) => {
                onInputValueChange(value, details.reason);
                setInputValue(value);
              }}
            >
              <Trigger />
              <Suggestions />
            </Combobox.Root>
          </>
        );
      }
      const { user } = await renderComboboxEditing(renderFixture, <App />);
      await openAndFocus();
      await user.type(input(), "ap", { skipBlur: true });
      await waitFor(() => expectOptions(["apple", "apricot"]));
      await comboboxKeyboard("{Escape}");
      await expectEnding();
      onInputValueChange.mockClear();

      await user.press(screen.getByTestId("preset"));

      await waitFor(() => expect(input()).toHaveDisplayValue("banana"));
      expect(onInputValueChange).not.toHaveBeenCalledWith("", "input-clear");
    });

    it("shows every item when selection reopens the popup", async () => {
      const onOpenChange = jest.fn<void, Parameters<OpenChange>>(retainClose);
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root items={fruit} onOpenChange={onOpenChange}>
          <Editor />
          <Trigger />
          <Suggestions outside />
        </Combobox.Root>,
      );
      await user.type(input(), "ap", { skipBlur: true });
      await user.press(screen.getByRole("option", { name: "apple" }));
      await expectEnding();

      await pressTrigger();

      expect(input()).toHaveDisplayValue("apple");
      await waitFor(() => expectOptions(fruit));
      expect(onOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
        [true, "input-press"],
        [false, "item-press"],
        [true, "trigger-press"],
      ]);
    });
  });
});
