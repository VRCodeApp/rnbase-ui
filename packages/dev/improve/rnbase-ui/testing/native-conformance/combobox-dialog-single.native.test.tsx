import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Field } from "@rnbase-ui/react/field";
import { screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { Text } from "react-native";

const { renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  comboboxMousePress,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

const fruits = ["Apple", "Apricot", "Banana", "Grape", "Orange"];

type RootProps = Combobox.Root.Props<string>;

function Fixture({
  defaultOpen = true,
  onItemHighlighted,
  onItemClick,
  onOpenChange,
  onValueChange,
}: Pick<RootProps, "defaultOpen" | "onItemHighlighted" | "onOpenChange" | "onValueChange"> & {
  onItemClick?: Combobox.Item.Props["onClick"];
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Combobox.Root
      items={fruits}
      inline
      open={open}
      onOpenChange={(next, details) => {
        onOpenChange?.(next, details);
        if (!details.isCanceled) setOpen(next);
      }}
      onItemHighlighted={onItemHighlighted}
      onValueChange={onValueChange}
    >
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger testID="dialog-trigger" ref={comboboxEditingRef("dialog-trigger", false)}>
          <Combobox.Value>
            {(value: string | null) => <Text>{value ?? "Select a fruit"}</Text>}
          </Combobox.Value>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Popup testID="fruit-chooser" aria-label="Fruit chooser">
            <Field.Root>
              <Field.Label>Fruit</Field.Label>
              <Combobox.Input
                testID="dialog-input"
                placeholder="e.g. Apple"
                ref={comboboxEditingRef("dialog-input", true)}
              />
            </Field.Root>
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
            <Dialog.Close testID="done" ref={comboboxEditingRef("done", false)}>
              Done
            </Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </Combobox.Root>
  );
}

function dialog() {
  return screen.queryByTestId("fruit-chooser");
}

function input() {
  return screen.getByTestId("dialog-input");
}

function trigger() {
  return screen.getByTestId("dialog-trigger");
}

async function selectApple() {
  const onValueChange = jest.fn();
  const onOpenChange = jest.fn();
  const onItemClick = jest.fn();
  const { user } = await renderComboboxEditing(
    renderFixture,
    <Fixture
      defaultOpen={false}
      onValueChange={onValueChange}
      onOpenChange={onOpenChange}
      onItemClick={onItemClick}
    />,
  );
  await comboboxMousePress(trigger(), true);
  expect(dialog()).toHaveProp("accessibilityLabel", "Fruit chooser");
  const oldEditor = nativePublicHost(input());
  await user.type(input(), "ap", { skipBlur: true });
  expect(input()).toHaveDisplayValue("ap");
  expect(screen.queryByRole("option", { name: "Banana" })).toBeNull();

  await comboboxMousePress(screen.getByRole("option", { name: "Apple" }));

  await waitFor(() => expect(dialog()).toBeNull());
  expect(onItemClick).toHaveBeenCalledTimes(1);
  expect(onValueChange).toHaveBeenCalledTimes(1);
  expect(onValueChange).toHaveBeenCalledWith(
    "Apple",
    expect.objectContaining({ reason: "item-press" }),
  );
  expect(onOpenChange).toHaveBeenCalledWith(
    false,
    expect.objectContaining({ reason: "item-press" }),
  );
  const event = onItemClick.mock.lastCall?.[0].nativeEvent;
  expect(onValueChange.mock.lastCall?.[1].event === event).toBe(true);
  expect(onOpenChange.mock.lastCall?.[1].event === event).toBe(true);
  return oldEditor;
}

describe("<Combobox.Root />", () => {
  describe("dialog pattern", () => {
    describe("single", () => {
      it("closes the dialog after selecting an item and updates the trigger value", async () => {
        await selectApple();
        expect(trigger()).toHaveTextContent("Apple");
      });

      it("clears the filter input when re-opening after a selection", async () => {
        const previousEditor = await selectApple();

        await comboboxMousePress(trigger(), true);

        expect(dialog()).toHaveProp("accessibilityLabel", "Fruit chooser");
        expect(input()).toHaveDisplayValue("");
        expect(nativePublicHost(input()) === previousEditor).toBe(false);
        expect(await screen.findByRole("option", { name: "Banana" })).toBeOnTheScreen();
      });

      it("restores highlight when the input regains focus", async () => {
        const onItemHighlighted = jest.fn();
        const onValueChange = jest.fn();
        await renderComboboxEditing(
          renderFixture,
          <Fixture onItemHighlighted={onItemHighlighted} onValueChange={onValueChange} />,
        );
        const editor = input();
        const oldHost = nativePublicHost(editor);
        await focusComboboxHost(editor);
        const arrow = await comboboxKeyDown(editor, { key: "ArrowDown" });
        const apple = screen.getByRole("option", { name: "Apple" });
        const appleId = apple.props.nativeID;
        expect(onItemHighlighted.mock.lastCall?.[1].event === arrow.nativeEvent).toBe(true);
        expect(editor).toHaveProp("aria-activedescendant", appleId);
        expect(apple).toHaveProp("data-highlighted", "");
        onItemHighlighted.mockClear();

        const done = screen.getByRole("button", { name: "Done" });
        await focusComboboxHost(done);

        expectComboboxHostFocus(done, true);
        expect(editor).not.toHaveProp("aria-activedescendant");
        expect(apple).not.toHaveProp("data-highlighted");
        expect(dialog()).toBeOnTheScreen();

        await focusComboboxHost(editor);

        expect(nativePublicHost(input()) === oldHost).toBe(true);
        expectComboboxHostFocus(editor, true);
        expect(editor).toHaveProp("aria-activedescendant", appleId);
        expect(apple).toHaveProp("data-highlighted", "");
        expect(onItemHighlighted.mock.calls.map(([value]) => value)).toEqual([undefined, "Apple"]);
        expect(onValueChange).not.toHaveBeenCalled();
      });
    });
  });
});
