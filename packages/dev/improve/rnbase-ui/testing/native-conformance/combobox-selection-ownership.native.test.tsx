import { Combobox } from "@rnbase-ui/react/combobox";
import { screen, waitFor } from "@testing-library/react-native";
import { useLayoutEffect, type ComponentPropsWithRef } from "react";
import { TextInput } from "react-native";

const { renderFixture } = require("#fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  comboboxKeyboard,
  comboboxMousePress,
  comboboxNativeId,
  comboboxPointer,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

type ActiveEditorProps = ComponentPropsWithRef<typeof TextInput> & {
  "aria-activedescendant"?: string;
};

function ActiveEditor({
  onActiveHost,
  ...props
}: ActiveEditorProps & { onActiveHost: (id?: string) => void }) {
  const active = props["aria-activedescendant"];
  useLayoutEffect(() => onActiveHost(active), [active, onActiveHost]);
  return <TextInput {...props} />;
}

function input() {
  return screen.getByTestId("input");
}

function expectActive(option: ReturnType<typeof screen.getByRole>) {
  expect(option).toHaveProp("data-highlighted", "");
  expect(input()).toHaveProp("aria-activedescendant", option.props.nativeID);
}

describe("<Combobox.Root />", () => {
  describe("prop: multiple", () => {
    it("keeps the active item when the post-selection input clear is canceled", async () => {
      const onInputValueChange = jest.fn<
        void,
        Parameters<NonNullable<Combobox.Root.Props<string, true>["onInputValueChange"]>>
      >((_text, details) => {
        if (details.reason === "input-clear") details.cancel();
      });
      const onValueChange = jest.fn();
      const onItemHighlighted = jest.fn();
      const onActiveHost = jest.fn();
      const onItemClick = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root
          multiple
          defaultOpen
          items={["apple", "apricot", "banana"]}
          onInputValueChange={onInputValueChange}
          onItemHighlighted={onItemHighlighted}
          onValueChange={onValueChange}
        >
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.Input
                  testID="input"
                  ref={comboboxEditingRef("input", true)}
                  render={(props) => <ActiveEditor {...props} onActiveHost={onActiveHost} />}
                />
                <Combobox.List>
                  {(item: string) => (
                    <Combobox.Item
                      key={item}
                      value={item}
                      testID={item}
                      ref={comboboxEditingRef(item, false)}
                      onClick={onItemClick}
                    >
                      {item}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );
      await user.type(input(), "app", { skipBlur: true });
      const apple = await screen.findByRole("option", { name: "apple" });
      const move = await comboboxPointer(apple);
      await waitFor(() => expectActive(apple));
      expect(onActiveHost).toHaveBeenLastCalledWith(apple.props.nativeID);
      expect(onItemHighlighted.mock.lastCall?.[1].event === move).toBe(true);
      onActiveHost.mockClear();
      onInputValueChange.mockClear();
      onItemHighlighted.mockClear();

      await comboboxMousePress(apple);

      const source = onItemClick.mock.lastCall?.[0].nativeEvent;
      expect(onItemClick).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        ["apple"],
        expect.objectContaining({ reason: "item-press" }),
      );
      expect(onValueChange.mock.lastCall?.[1].event === source).toBe(true);
      expect(onInputValueChange).toHaveBeenCalledTimes(1);
      expect(onInputValueChange).toHaveBeenCalledWith(
        "",
        expect.objectContaining({ reason: "input-clear", isCanceled: true }),
      );
      expect(onInputValueChange.mock.lastCall?.[1].event === source).toBe(true);
      expect(input()).toHaveDisplayValue("app");
      expectActive(apple);
      expect(apple).toHaveProp("accessibilityState", expect.objectContaining({ selected: true }));
      expect(onActiveHost).not.toHaveBeenCalled();
      expect(onItemHighlighted).not.toHaveBeenCalled();
      expectComboboxHostFocus(input(), true);
    });
  });

  describe("prop: autoHighlight", () => {
    it("keeps gridcell typeahead active across Space in row mode without selecting", async () => {
      const onValueChange = jest.fn();
      const onInputValueChange = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root
          autoHighlight
          grid
          onValueChange={onValueChange}
          onInputValueChange={onInputValueChange}
        >
          <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  <Combobox.Row>
                    <Combobox.Item value="new-york">new york</Combobox.Item>
                    <Combobox.Item value="new-jersey">new jersey</Combobox.Item>
                  </Combobox.Row>
                  <Combobox.Row>
                    <Combobox.Item value="old-town">old town</Combobox.Item>
                    <Combobox.Item value="other">other</Combobox.Item>
                  </Combobox.Row>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );
      await focusComboboxHost(input());
      await comboboxKeyboard("new");
      const newYork = await screen.findByRole("cell", { name: "new york" });
      await waitFor(() => expectActive(newYork));
      onInputValueChange.mockClear();

      await comboboxKeyboard(" ");

      expectActive(newYork);
      expect(input()).toHaveDisplayValue("new ");
      expect(onInputValueChange).toHaveBeenCalledTimes(1);
      expect(onInputValueChange).toHaveBeenCalledWith(
        "new ",
        expect.objectContaining({ reason: "input-change" }),
      );
      expect(onValueChange).not.toHaveBeenCalled();
      expectComboboxHostFocus(input(), true);
    });

    it("clears active highlight when removing the highlighted chip item", async () => {
      const items = [
        { id: "js", value: "JavaScript" },
        { id: "ts", value: "TypeScript" },
        { id: "py", value: "Python" },
      ];
      const onItemHighlighted = jest.fn();
      const onValueChange = jest.fn();
      const onRemove = jest.fn();
      const { user } = await renderComboboxEditing(
        renderFixture,
        <Combobox.Root
          items={items}
          multiple
          defaultValue={[items[0], items[1]]}
          onItemHighlighted={onItemHighlighted}
          onValueChange={onValueChange}
        >
          <Combobox.Chips>
            <Combobox.Value>
              {(value: typeof items) => (
                <>
                  {value.map((item) => (
                    <Combobox.Chip key={item.id} aria-label={item.value}>
                      {item.value}
                      <Combobox.ChipRemove
                        testID={item.id}
                        aria-label={`Remove ${item.value}`}
                        ref={comboboxEditingRef(item.id, false)}
                        onClick={onRemove}
                      />
                    </Combobox.Chip>
                  ))}
                  <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
                </>
              )}
            </Combobox.Value>
          </Combobox.Chips>
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List>
                  {(item: (typeof items)[number]) => (
                    <Combobox.Item key={item.id} value={item}>
                      {item.value}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>,
      );
      await user.press(input());
      const arrow = await comboboxKeyDown(input(), { key: "ArrowDown" });
      await waitFor(() =>
        expect(input().props["aria-activedescendant"]).toEqual(expect.any(String)),
      );
      const option = comboboxNativeId(input().props["aria-activedescendant"]);
      expectActive(option);
      const removedItem = onItemHighlighted.mock.lastCall?.[0];
      expect([items[0], items[1]]).toContain(removedItem);
      expect(option).toHaveTextContent(removedItem.value);
      expect(onItemHighlighted.mock.lastCall?.[1].event === arrow.nativeEvent).toBe(true);
      onItemHighlighted.mockClear();

      await comboboxMousePress(
        screen.getByRole("button", {
          name: `Remove ${removedItem.value}`,
          includeHiddenElements: true,
        }),
      );

      expect(input()).not.toHaveProp("aria-activedescendant");
      expect(option).not.toHaveProp("data-highlighted");
      expect(screen.queryByTestId(removedItem.id)).toBeNull();
      expect(onRemove).toHaveBeenCalledTimes(1);
      const press = onRemove.mock.lastCall?.[0].nativeEvent;
      expect(onItemHighlighted).toHaveBeenCalledTimes(1);
      expect(onItemHighlighted.mock.lastCall?.[0]).toBeUndefined();
      expect(onItemHighlighted.mock.lastCall?.[1].event === press).toBe(true);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        [items[0], items[1]].filter((item) => item !== removedItem),
        expect.objectContaining({ reason: "chip-remove-press" }),
      );
      expect(onValueChange.mock.lastCall?.[1].event === press).toBe(true);
      expectComboboxHostFocus(input(), true);
    });
  });
});
