import { Combobox } from "@rnbase-ui/react/combobox";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";

const { collectionKeyEvent } = require("#collection-fixture");
const { queryNativeRole, renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  comboboxRawKeyDown,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

function Editor() {
  return <Combobox.Input testID="editor" ref={comboboxEditingRef("editor", true)} />;
}

function Options() {
  return (
    <Combobox.Portal>
      <Combobox.Positioner>
        <Combobox.Popup>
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

function editor() {
  return screen.getByTestId("editor");
}

function expectHighlight(name: string) {
  const option = screen.getByRole("option", { name });
  expect(option).toHaveProp("data-highlighted", "");
  expect(editor()).toHaveProp("aria-activedescendant", option.props.nativeID);
}

async function commitText(text: string) {
  const event = collectionKeyEvent({ text, eventCount: 1 });
  event.type = event.nativeEvent.type = "change";
  await fireEvent(editor(), "change", event);
  return event.nativeEvent;
}

describe("<Combobox.Input />", () => {
  describe("interaction behavior", () => {
    it("closes on an empty composition update when input clicks do not open the popup", async () => {
      const onOpenChange = jest.fn();
      const onInputValueChange = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root
          defaultOpen
          defaultInputValue="x"
          filter={null}
          items={["apple"]}
          openOnInputClick={false}
          onInputValueChange={onInputValueChange}
          onOpenChange={onOpenChange}
        >
          <Editor />
          <Options />
        </Combobox.Root>,
      );
      expect(editor()).toHaveDisplayValue("x");
      expect(queryNativeRole("getByRole", "list")).toBeOnTheScreen();

      onInputValueChange.mockClear();
      const nativeEvent = await commitText("");

      await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
      expect(editor()).toHaveDisplayValue("");
      expect(
        onInputValueChange.mock.calls.map(([value, details]) => [
          value,
          details.reason,
          details.event === nativeEvent,
        ]),
      ).toEqual([
        ["", "input-change", true],
        ["", "input-clear", true],
      ]);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "input-clear" }),
      );
      expect(onOpenChange.mock.lastCall?.[1].event === nativeEvent).toBe(true);
    });

    it("clears the highlight on an empty composition update while staying open", async () => {
      const onOpenChange = jest.fn();
      const onItemHighlighted = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root
          defaultOpen
          defaultInputValue="x"
          filter={null}
          items={["apple"]}
          onOpenChange={onOpenChange}
          onItemHighlighted={onItemHighlighted}
        >
          <Editor />
          <Options />
        </Combobox.Root>,
      );
      await focusComboboxHost(editor());
      await comboboxKeyDown(editor(), { key: "ArrowDown" });
      expectHighlight("apple");
      onItemHighlighted.mockClear();

      const nativeEvent = await commitText("");

      expect(queryNativeRole("getByRole", "list")).toBeOnTheScreen();
      expect(editor()).toHaveDisplayValue("");
      expect(editor()).not.toHaveProp("aria-activedescendant");
      expect(screen.getByRole("option", { name: "apple" })).not.toHaveProp("data-highlighted");
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(onItemHighlighted).toHaveBeenCalledWith(
        undefined,
        expect.objectContaining({ reason: "none" }),
      );
      expect(onItemHighlighted.mock.lastCall?.[1].event === nativeEvent).toBe(true);
    });
  });
});

describe("<Combobox.Root />", () => {
  describe("IME composition", () => {
    it("does not move the highlight with arrow keys that pick an IME candidate", async () => {
      const onItemHighlighted = jest.fn();
      const onValueChange = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root
          items={["a", "b", "c"]}
          onItemHighlighted={onItemHighlighted}
          onValueChange={onValueChange}
        >
          <Editor />
          <Options />
        </Combobox.Root>,
      );
      await focusComboboxHost(editor());
      await comboboxKeyDown(editor(), { key: "ArrowDown" });
      expectHighlight("a");
      onItemHighlighted.mockClear();

      for (const fields of [
        { key: "ArrowDown", keyCode: 229, which: 229 },
        { key: "ArrowDown", keyCode: 229 },
        { key: "Enter", isComposing: true },
      ]) {
        const candidate = await comboboxKeyDown(editor(), fields);
        expectHighlight("a");
        expect(candidate.defaultPrevented).toBe(false);
      }
      expect(onItemHighlighted).not.toHaveBeenCalled();
      expect(onValueChange).not.toHaveBeenCalled();
      expectComboboxHostFocus(editor(), true);

      const arrow = await comboboxKeyDown(editor(), { key: "ArrowDown" });
      expectHighlight("b");
      expect(onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(onItemHighlighted).toHaveBeenCalledWith(
        "b",
        expect.objectContaining({ reason: "keyboard", index: 1 }),
      );
      expect(onItemHighlighted.mock.lastCall?.[1].event === arrow.nativeEvent).toBe(true);
      const enter = await comboboxKeyDown(editor(), { key: "Enter" });
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        "b",
        expect.objectContaining({ reason: "item-press" }),
      );
      expect(onValueChange.mock.lastCall?.[1].event === enter.nativeEvent).toBe(true);
    });
  });

  describe("prop: autoHighlight", () => {
    it("highlights the first matching item after IME composition", async () => {
      const onOpenChange = jest.fn();
      const onItemHighlighted = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root
          items={["apple", "banana", "cherry"]}
          autoHighlight
          openOnInputClick={false}
          onOpenChange={onOpenChange}
          onItemHighlighted={onItemHighlighted}
        >
          <Editor />
          <Options />
        </Combobox.Root>,
      );
      expect(queryNativeRole("queryByRole", "list")).toBeNull();
      await focusComboboxHost(editor());

      const nativeEvent = await commitText("ch");

      await screen.findByRole("option", { name: "cherry" });
      expectHighlight("cherry");
      expect(onOpenChange).toHaveBeenCalledWith(
        true,
        expect.objectContaining({ reason: "input-change" }),
      );
      expect(onOpenChange.mock.lastCall?.[1].event === nativeEvent).toBe(true);
      expect(onItemHighlighted).toHaveBeenCalledWith(
        "cherry",
        expect.objectContaining({ reason: "none", index: 0 }),
      );
    });
  });
});

describe("<Combobox.Chip />", () => {
  describe("prop: disabled", () => {
    it("should prevent keyboard navigation when disabled", async () => {
      const nextKey = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root multiple disabled defaultValue={["apple", "banana"]}>
          <Editor />
          <Combobox.Chips>
            <Combobox.Chip testID="apple" ref={comboboxEditingRef("apple", false)}>
              apple
            </Combobox.Chip>
            <Combobox.Chip
              testID="banana"
              ref={comboboxEditingRef("banana", false)}
              onFocus={nextKey}
            >
              banana
            </Combobox.Chip>
          </Combobox.Chips>
        </Combobox.Root>,
      );
      const apple = screen.getByTestId("apple");
      nativePublicHost(apple).focus();
      expectComboboxHostFocus(apple, true);

      await act(() => comboboxRawKeyDown(apple, { key: "ArrowRight" }));

      expectComboboxHostFocus(apple, true);
      expectComboboxHostFocus(screen.getByTestId("banana"), false);
      expect(nextKey).not.toHaveBeenCalled();
    });
  });
});
