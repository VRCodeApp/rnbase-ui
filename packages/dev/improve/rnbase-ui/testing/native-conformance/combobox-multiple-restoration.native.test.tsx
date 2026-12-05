import { Combobox } from "@rnbase-ui/react/combobox";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { Pressable, Text } from "react-native";
import { ComboboxRestorationProbe } from "#combobox-restoration-probe";

const { queryNativeRole, renderFixture } = require("#fixture");
const {
  comboboxClear,
  comboboxEditingRef,
  comboboxKeyboard,
  comboboxMousePress,
  comboboxPointer,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

type Root = Combobox.Root.Props<string, true>;

function MultiplePopupCombobox({
  defaultValue = ["apple", "banana"],
  onItemHighlighted,
}: Pick<Root, "defaultValue" | "onItemHighlighted">) {
  return (
    <Combobox.Root
      items={["apple", "banana", "cherry"]}
      multiple
      defaultValue={defaultValue}
      onItemHighlighted={onItemHighlighted}
    >
      <ComboboxRestorationProbe />
      <Combobox.Trigger testID="trigger" ref={comboboxEditingRef("trigger", false)}>
        Open
      </Combobox.Trigger>
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
            <Combobox.List>
              {(item: string) => (
                <Combobox.Item
                  key={item}
                  value={item}
                  testID={item}
                  ref={comboboxEditingRef(item, false)}
                >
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

async function open(props?: Pick<Root, "defaultValue" | "onItemHighlighted">) {
  const result = await renderComboboxEditing(renderFixture, <MultiplePopupCombobox {...props} />);
  await pressTrigger();
  return result;
}

async function pressTrigger() {
  await comboboxMousePress(screen.getByTestId("trigger", { includeHiddenElements: true }), true);
}

function input() {
  return screen.getByTestId("input");
}

function option(name: string) {
  return screen.getByRole("option", { name });
}

function expectIndex(index: number | null) {
  expect(screen.getByTestId("active-index")).toHaveTextContent(new RegExp(`^${index}$`));
}

function expectValues(value: string | string[] | null) {
  expect(screen.getByTestId("selected-values").props.children).toEqual(JSON.stringify(value));
}

function expectOrder(...names: string[]) {
  expect(screen.getAllByRole("option")).toEqual(names.map(option));
}

function expectActive(name: string, index: number) {
  const item = option(name);
  expect(item).toHaveProp("data-highlighted", "");
  expect(input()).toHaveProp("aria-activedescendant", item.props.nativeID);
  expectIndex(index);
}

function expectSelected(name: string, selected: boolean) {
  expect(option(name)).toHaveProp("accessibilityState", expect.objectContaining({ selected }));
}

async function clickOption(name: string) {
  const item = option(name);
  await comboboxPointer(item);
  await comboboxMousePress(item);
}

describe("<Combobox.Root />", () => {
  describe("selection behavior", () => {
    describe("multiple", () => {
      it("opens with an empty input and highlights the first selected item (input inside popup)", async () => {
        const onItemHighlighted = jest.fn();
        await open({ onItemHighlighted });

        expect(input()).toHaveDisplayValue("");
        expectSelected("apple", true);
        expectSelected("banana", true);
        expectOrder("apple", "banana", "cherry");
        expectValues(["apple", "banana"]);
        await waitFor(() => expectActive("apple", 0));
        expect(onItemHighlighted).toHaveBeenCalledWith(
          "apple",
          expect.objectContaining({ reason: "none", index: 0 }),
        );
      });

      it("restores the anchor rather than the toggled item when deselecting while filtering", async () => {
        const onItemHighlighted = jest.fn();
        const { user } = await open({ onItemHighlighted });
        await user.type(input(), "banana", { skipBlur: true });
        expect(screen.queryByRole("option", { name: "apple" })).toBeNull();
        onItemHighlighted.mockClear();

        await clickOption("banana");

        await waitFor(() => expect(input()).toHaveDisplayValue(""));
        await waitFor(() => expectActive("apple", 0));
        expectOrder("apple", "banana", "cherry");
        expectValues(["apple"]);
        expectSelected("banana", false);
        expect(option("banana")).not.toHaveProp("data-highlighted");
        expect(onItemHighlighted).toHaveBeenLastCalledWith(
          "apple",
          expect.objectContaining({ index: 0 }),
        );
      });

      it("restores the highlight to the first selected item when clearing (input inside popup)", async () => {
        const onItemHighlighted = jest.fn();
        const { user } = await open({ onItemHighlighted });
        await user.type(input(), "banana", { skipBlur: true });
        expect(screen.queryByRole("option", { name: "apple" })).toBeNull();
        onItemHighlighted.mockClear();

        await comboboxClear(input());

        await waitFor(() => expectActive("apple", 0));
        expect(input()).toHaveDisplayValue("");
        expectOrder("apple", "banana", "cherry");
        expectValues(["apple", "banana"]);
        expect(onItemHighlighted).toHaveBeenCalledTimes(1);
        expect(onItemHighlighted).toHaveBeenCalledWith(
          "apple",
          expect.objectContaining({ reason: "none", index: 0 }),
        );
      });

      it("keeps the popup open and highlights the newly selected item after clearing its query", async () => {
        const onItemHighlighted = jest.fn();
        const { user } = await open({ onItemHighlighted, defaultValue: ["apple"] });
        await user.type(input(), "cherry", { skipBlur: true });
        const cherry = await screen.findByRole("option", { name: "cherry" });
        onItemHighlighted.mockClear();

        await clickOption("cherry");

        await waitFor(() => expect(input()).toHaveDisplayValue(""));
        expect(queryNativeRole("getByRole", "list")).toBeOnTheScreen();
        expectSelected("apple", true);
        await waitFor(() => expectSelected("cherry", true));
        expectOrder("apple", "banana", "cherry");
        expectValues(["apple", "cherry"]);
        expect(option("cherry")).toBe(cherry);
        await waitFor(() => expectActive("cherry", 2));
        expect(onItemHighlighted).toHaveBeenCalledWith(
          "cherry",
          expect.objectContaining({ reason: "none", index: 2 }),
        );
      });

      it("keeps the toggled item highlighted when deselecting a selected item", async () => {
        const onItemHighlighted = jest.fn();
        await open({ onItemHighlighted });
        await waitFor(() => expectActive("apple", 0));
        onItemHighlighted.mockClear();

        await clickOption("banana");

        await waitFor(() => expectSelected("banana", false));
        expect(queryNativeRole("getByRole", "list")).toBeOnTheScreen();
        expectSelected("apple", true);
        expect(option("apple")).not.toHaveProp("data-highlighted");
        expectOrder("apple", "banana", "cherry");
        expectValues(["apple"]);
        expectActive("banana", 1);
        expect(onItemHighlighted).toHaveBeenLastCalledWith(
          "banana",
          expect.objectContaining({ index: 1 }),
        );
      });

      it("clears the highlight when filtering deselects the only selected item", async () => {
        const { user } = await open({ defaultValue: ["banana"] });
        await user.type(input(), "banana", { skipBlur: true });
        const banana = await screen.findByRole("option", { name: "banana" });

        await clickOption("banana");

        await waitFor(() => expect(input()).toHaveDisplayValue(""));
        await waitFor(() => expectSelected("banana", false));
        expect(option("banana")).toBe(banana);
        expect(input()).not.toHaveProp("aria-activedescendant");
        expectIndex(null);
        expectValues([]);
        expectOrder("apple", "banana", "cherry");
        for (const item of screen.getAllByRole("option")) {
          expect(item).not.toHaveProp("data-highlighted");
        }
      });

      it("clears a closing query and restores the first selected item on reopen", async () => {
        const onItemHighlighted = jest.fn();
        const { user } = await open({ onItemHighlighted });
        await user.type(input(), "cherry", { skipBlur: true });
        expect(screen.queryByRole("option", { name: "banana" })).toBeNull();
        await comboboxKeyboard("{Escape}");
        await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
        onItemHighlighted.mockClear();

        await pressTrigger();

        expect(input()).toHaveDisplayValue("");
        await waitFor(() => expectActive("apple", 0));
        expectOrder("apple", "banana", "cherry");
        expectValues(["apple", "banana"]);
        expect(onItemHighlighted).toHaveBeenCalledWith(
          "apple",
          expect.objectContaining({ reason: "none", index: 0 }),
        );
      });
    });

    describe("single", () => {
      it("does not navigate kept-mounted items while controlled closed", async () => {
        const onItemHighlighted = jest.fn();
        const { user } = await renderComboboxEditing(
          renderFixture,
          <Combobox.Root
            items={["apple", "banana"]}
            open={false}
            autoHighlight
            onItemHighlighted={onItemHighlighted}
          >
            <ComboboxRestorationProbe />
            <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
            <Combobox.Portal keepMounted>
              <Combobox.Positioner>
                <Combobox.Popup>
                  <Combobox.List testID="list">
                    {(item: string) => (
                      <Combobox.Item key={item} value={item}>
                        {item}
                      </Combobox.Item>
                    )}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>,
        );
        expect(screen.getByTestId("list", { includeHiddenElements: true })).toBeOnTheScreen();
        expect(queryNativeRole("queryByRole", "list")).toBeNull();

        await user.type(input(), "banana", { skipBlur: true });

        expect(input()).toHaveDisplayValue("banana");
        expect(input()).not.toHaveProp("aria-activedescendant");
        expect(
          screen.getByRole("option", { name: "banana", includeHiddenElements: true }),
        ).not.toHaveProp("data-highlighted");
        expect(onItemHighlighted).not.toHaveBeenCalled();
        expectIndex(null);
      });

      it("consumes a query-clear restore when the selected item is absent", async () => {
        const onItemHighlighted = jest.fn();
        function App() {
          const [query, setQuery] = useState("");
          const [includeSelected, setIncludeSelected] = useState(true);
          const items = query
            ? ["apple"]
            : includeSelected
              ? ["apple", "banana", "cherry"]
              : ["apple", "cherry"];
          return (
            <Combobox.Root
              inputValue={query}
              onInputValueChange={setQuery}
              defaultValue="banana"
              defaultOpen
              autoHighlight
              onItemHighlighted={onItemHighlighted}
            >
              <ComboboxRestorationProbe />
              <Combobox.Portal>
                <Combobox.Positioner>
                  <Combobox.Popup>
                    <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
                    <Pressable
                      role="button"
                      testID="remove-selected"
                      onPress={() => setIncludeSelected(false)}
                    >
                      <Text>Remove selected item</Text>
                    </Pressable>
                    <Combobox.List>
                      {items.map((item) => (
                        <Combobox.Item key={item} value={item}>
                          {item}
                        </Combobox.Item>
                      ))}
                    </Combobox.List>
                  </Combobox.Popup>
                </Combobox.Positioner>
              </Combobox.Portal>
            </Combobox.Root>
          );
        }
        const { user } = await renderComboboxEditing(renderFixture, <App />);
        await user.type(input(), "a", { skipBlur: true });
        await waitFor(() => expectActive("apple", 0));
        expect(onItemHighlighted).toHaveBeenCalledWith(
          "apple",
          expect.objectContaining({ index: 0 }),
        );

        await fireEvent.press(screen.getByTestId("remove-selected"));
        onItemHighlighted.mockClear();
        await comboboxClear(input());

        await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(2));
        expect(input()).not.toHaveProp("aria-activedescendant");
        expect(option("apple")).not.toHaveProp("data-highlighted");
        expect(option("cherry")).not.toHaveProp("data-highlighted");
        expect(onItemHighlighted.mock.calls.some(([value]) => value === "banana")).toBe(false);
        expectIndex(null);
        expectValues("banana");
        expectOrder("apple", "cherry");
      });
    });
  });
});
