import { ComboboxRestorationProbe } from "#combobox-restoration-probe";
import { Combobox } from "@rnbase-ui/react/combobox";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { dirname, resolve } from "node:path";
import { useReducer, useState } from "react";
import { Pressable, Text } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const {
  comboboxClear,
  comboboxEditingRef,
  comboboxKeyboard,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");
const {
  useComboboxRootContext,
}: {
  useComboboxRootContext: () => {
    context: { setIndices(indices: { activeIndex: null }): void };
  };
} = require(
  resolve(
    dirname(require.resolve("@rnbase-ui/react/combobox")),
    "../../combobox/root/ComboboxRootContext.js",
  ),
);

const choices = ["apple", "banana", "cherry"];
type Highlight = NonNullable<Combobox.Root.Props<string>["onItemHighlighted"]>;

function inputHost() {
  return screen.getByTestId("input");
}

function list() {
  return queryNativeRole("getByRole", "list");
}

function Items({ values }: { values?: string[] }) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner>
        <Combobox.Popup testID="popup">
          <Combobox.List>{values ? values.map(renderItem) : renderItem}</Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

function renderItem(value: string) {
  return (
    <Combobox.Item key={value} value={value}>
      {value}
    </Combobox.Item>
  );
}

function DirectItems({
  replacement,
  onItemHighlighted,
}: {
  replacement: string | null;
  onItemHighlighted: Highlight;
}) {
  const [value, setValue] = useState<string | null>("banana");
  return (
    <>
      <Combobox.Root value={value} onValueChange={setValue} onItemHighlighted={onItemHighlighted}>
        <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
        <ComboboxRestorationProbe />
        <Items values={choices} />
      </Combobox.Root>
      <Pressable testID="external-set" onPress={() => setValue(replacement)}>
        <Text>Set</Text>
      </Pressable>
    </>
  );
}

function expectSelectedIndex(index: number | null) {
  expect(screen.getByTestId("selected-index")).toHaveTextContent(new RegExp(`^${index}$`));
}

function expectActive(name: string) {
  const option = screen.getByRole("option", { name });
  expect(option).toHaveProp("data-highlighted", "");
  expect(inputHost()).toHaveProp("aria-activedescendant", option.props.nativeID);
}

function ClearActiveIndexButton() {
  const store = useComboboxRootContext();
  return (
    <Pressable role="button" onPress={() => store.context.setIndices({ activeIndex: null })}>
      <Text>Clear highlight</Text>
    </Pressable>
  );
}

async function closeUsingEscape() {
  await comboboxKeyboard("{Escape}");
  await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
}

describe("<Combobox.Root />", () => {
  describe("selection behavior", () => {
    describe("single", () => {
      it("waits for a controlled query clear to commit before restoring the selection (items prop)", async () => {
        const onInputValueChange = jest.fn();
        const onEditorChange = jest.fn();
        const onItemHighlighted = jest.fn();
        function ControlledQuery() {
          const [, forceRender] = useReducer((count) => count + 1, 0);
          return (
            <Combobox.Root
              defaultOpen
              defaultValue="banana"
              inputValue="b"
              items={["apple", "banana", "blueberry", "cherry"]}
              onInputValueChange={onInputValueChange}
              onItemHighlighted={onItemHighlighted}
            >
              <Combobox.Portal>
                <Combobox.Positioner>
                  <Combobox.Popup>
                    <Combobox.Input
                      testID="input"
                      ref={comboboxEditingRef("input", true)}
                      onChange={onEditorChange}
                    />
                    <ClearActiveIndexButton />
                    <Pressable role="button" onPress={forceRender}>
                      <Text>Rerender</Text>
                    </Pressable>
                    <Combobox.List>{renderItem}</Combobox.List>
                  </Combobox.Popup>
                </Combobox.Positioner>
              </Combobox.Portal>
            </Combobox.Root>
          );
        }
        const { user } = await renderComboboxEditing(renderFixture, <ControlledQuery />);
        const banana = await screen.findByRole("option", { name: "banana" });
        await user.press(screen.getByRole("button", { name: "Clear highlight" }));
        expect(inputHost()).not.toHaveProp("aria-activedescendant");
        expect(banana).not.toHaveProp("data-highlighted");
        onInputValueChange.mockClear();
        onItemHighlighted.mockClear();

        await comboboxClear(inputHost());

        expect(inputHost()).toHaveDisplayValue("b");
        expect(banana).not.toHaveProp("data-highlighted");
        expect(onInputValueChange).toHaveBeenCalledTimes(1);
        expect(onInputValueChange).toHaveBeenCalledWith(
          "",
          expect.objectContaining({ reason: "input-change" }),
        );
        expect(
          onInputValueChange.mock.lastCall?.[1].event ===
            onEditorChange.mock.lastCall?.[0].nativeEvent,
        ).toBe(true);

        await user.press(screen.getByRole("button", { name: "Rerender" }));

        expect(inputHost()).not.toHaveProp("aria-activedescendant");
        expect(banana).not.toHaveProp("data-highlighted");
        expect(onItemHighlighted).not.toHaveBeenCalled();
      });

      async function verifyReplacementWhileClosed(replacement: string | null) {
        const onItemHighlighted = jest.fn<void, Parameters<Highlight>>();
        const { user } = await renderComboboxEditing(
          renderFixture,
          <DirectItems replacement={replacement} onItemHighlighted={onItemHighlighted} />,
        );
        await user.press(inputHost());
        await waitFor(() => expectActive("banana"));
        expectSelectedIndex(1);
        expect(onItemHighlighted).toHaveBeenLastCalledWith(
          "banana",
          expect.objectContaining({ index: 1, reason: "none" }),
        );
        await closeUsingEscape();

        onItemHighlighted.mockClear();
        await user.press(screen.getByTestId("external-set"));
        await waitFor(() => expectSelectedIndex(null));
        expect(queryNativeRole("queryByRole", "list")).toBeNull();
        await user.press(inputHost());

        expect(list()).toBeOnTheScreen();
        expect(screen.getByRole("option", { name: "banana" })).not.toHaveProp("data-highlighted");
        expect(inputHost()).not.toHaveProp("aria-activedescendant");
        expect(onItemHighlighted.mock.calls.filter(([value]) => value !== undefined)).toEqual([]);
      }

      it("clears selectedIndex when the value is cleared externally while closed (no items prop)", async () => {
        await verifyReplacementWhileClosed(null);
      });

      it("clears selectedIndex when the value is set to an unmatched value while closed (no items prop)", async () => {
        await verifyReplacementWhileClosed("dragonfruit");
      });

      it("does not highlight the previous item after the value changes while open (no items prop)", async () => {
        const onItemHighlighted = jest.fn<void, Parameters<Highlight>>();
        const { user } = await renderComboboxEditing(
          renderFixture,
          <DirectItems replacement="cherry" onItemHighlighted={onItemHighlighted} />,
        );
        await user.press(inputHost());
        await waitFor(() => expectActive("banana"));
        expectSelectedIndex(1);
        expect(onItemHighlighted).toHaveBeenLastCalledWith(
          "banana",
          expect.objectContaining({ index: 1, reason: "none" }),
        );

        await fireEvent.press(screen.getByTestId("external-set"));
        expect(list()).toBeOnTheScreen();
        await closeUsingEscape();
        expectSelectedIndex(2);
        onItemHighlighted.mockClear();
        await user.press(inputHost());

        await waitFor(() => expectActive("cherry"));
        expect(screen.getByRole("option", { name: "banana" })).not.toHaveProp("data-highlighted");
        expect(onItemHighlighted).toHaveBeenLastCalledWith(
          "cherry",
          expect.objectContaining({ index: 2, reason: "none" }),
        );
        expect(onItemHighlighted.mock.calls.some(([value]) => value === "banana")).toBe(false);
      });
    });
  });

  describe("prop: limit", () => {
    it("keeps the selected index unset when the selected item is outside the rendered limit", async () => {
      const onItemHighlighted = jest.fn<void, Parameters<Highlight>>();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root
          items={[...choices, "date"]}
          limit={2}
          defaultValue="date"
          onItemHighlighted={onItemHighlighted}
        >
          <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
          <ComboboxRestorationProbe />
          <Items />
        </Combobox.Root>,
      );
      expectSelectedIndex(null);
      expect(inputHost()).not.toHaveProp("aria-activedescendant");
      expect(onItemHighlighted).not.toHaveBeenCalled();

      await user.press(inputHost());

      expect(screen.getAllByRole("option")).toHaveLength(2);
      expectSelectedIndex(null);
      expect(screen.getByRole("option", { name: "apple" })).not.toHaveProp("data-highlighted");
      expect(screen.getByRole("option", { name: "banana" })).not.toHaveProp("data-highlighted");
      expect(inputHost()).not.toHaveProp("aria-activedescendant");
      expect(onItemHighlighted).not.toHaveBeenCalled();
    });
  });

  describe("prop: open", () => {
    it("keeps filtered content stable when a controlled close is deferred", async () => {
      const onOpenChange = jest.fn<void, [boolean, Combobox.Root.OpenChangeEventDetails]>();
      function App() {
        const [open, setOpen] = useState(true);
        return (
          <Combobox.Root
            items={["Apple", "Apricot", "Banana"]}
            open={open}
            onOpenChange={(nextOpen, details) => {
              onOpenChange(nextOpen, details);
              if (!nextOpen) {
                details.preventUnmountOnClose();
                setTimeout(() => setOpen(false), 50);
              }
            }}
          >
            <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
            <Items />
          </Combobox.Root>
        );
      }
      const { user } = await renderComboboxEditing(renderFixture, <App />);
      await user.type(inputHost(), "ap", { skipBlur: true });

      await user.press(await screen.findByRole("option", { name: "Apple" }));

      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "item-press" }),
      );
      await waitFor(() =>
        expect(screen.getByTestId("popup", { includeHiddenElements: true })).toHaveProp(
          "data-ending-style",
          "",
        ),
      );
      expect(inputHost()).toHaveDisplayValue("Apple");
      expect(
        screen.getByRole("option", { name: "Apple", includeHiddenElements: true }),
      ).toBeOnTheScreen();
      expect(
        screen.getByRole("option", { name: "Apricot", includeHiddenElements: true }),
      ).toBeOnTheScreen();
      expect(
        screen.queryByRole("option", { name: "Banana", includeHiddenElements: true }),
      ).toBeNull();
    });
  });
});
