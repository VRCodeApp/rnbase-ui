import { Combobox } from "@rnbase-ui/react/combobox";
import { act, fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { useState } from "react";
import { View } from "react-native";

const { renderFixture } = require("#fixture");
const { collectionKeyEvent } = require("#collection-fixture");
const {
  comboboxEditingRef,
  comboboxKeyboard,
  comboboxRawKeyDown,
  expectComboboxHostFocus,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

describe("<Combobox.ChipRemove />", () => {
  describe("interaction behavior", () => {
    it.each([{ disabled: true }, { readOnly: true }])(
      "ignores click and keyboard activation on a non-native button: %o",
      async (rootProps) => {
        const onValueChange = jest.fn();
        await renderComboboxEditing(
          renderFixture,
          <Combobox.Root
            multiple
            defaultValue={["apple"]}
            onValueChange={onValueChange}
            {...rootProps}
          >
            <Combobox.Chips>
              <Combobox.Chip>
                apple
                <Combobox.ChipRemove
                  testID="remove"
                  ref={comboboxEditingRef("remove", false)}
                  nativeButton={false}
                  render={<View />}
                />
              </Combobox.Chip>
            </Combobox.Chips>
          </Combobox.Root>,
        );

        const remove = screen.getByTestId("remove");
        expect(remove).not.toHaveProp("onPress");
        const click = collectionKeyEvent({});
        click.type = "press";
        click.nativeEvent.type = "press";

        await fireEvent.press(remove, click);
        await act(() => comboboxRawKeyDown(remove, { key: "Enter" }));

        expect(onValueChange).not.toHaveBeenCalled();
      },
    );
  });
});

type OpenChange = NonNullable<Combobox.Root.Props<string, true>["onOpenChange"]>;

function ConditionalEditor({
  onOpenChange,
  externallyOpen = false,
}: {
  onOpenChange: OpenChange;
  externallyOpen?: boolean;
}) {
  const [localOpen, setOpen] = useState(true);
  const open = localOpen || externallyOpen;
  return (
    <Combobox.Root
      multiple
      defaultValue={["apple"]}
      open={open}
      onOpenChange={(next, details) => {
        onOpenChange(next, details);
        if (!details.isCanceled) setOpen(next);
      }}
    >
      <Combobox.Chips>
        <Combobox.Chip testID="chip" ref={comboboxEditingRef("chip", false)}>
          apple
        </Combobox.Chip>
        {open && <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />}
      </Combobox.Chips>
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.List>
              <Combobox.Item value="banana">banana</Combobox.Item>
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}

async function focusChip(user: ReturnType<typeof userEvent.setup>) {
  await user.press(screen.getByTestId("input"));
  await comboboxKeyboard("{ArrowLeft}");
  await waitFor(() => expect(screen.queryByTestId("input")).toBeNull());
  expectComboboxHostFocus(screen.getByTestId("chip"), true);
}

describe("<Combobox.Chip />", () => {
  describe("interaction behavior", () => {
    it.each(["ArrowDown", "ArrowUp"])(
      "focuses a conditional input when reopening from a chip with %s",
      async (key) => {
        const onOpenChange = jest.fn<void, Parameters<OpenChange>>();
        const { user } = await renderComboboxEditing(
          renderFixture,
          <ConditionalEditor onOpenChange={onOpenChange} />,
        );
        await focusChip(user);

        await comboboxKeyboard(`{${key}}`);

        await waitFor(() => expectComboboxHostFocus(screen.getByTestId("input"), true));
        expect(onOpenChange.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
          [false, "focus-out"],
          [true, "list-navigation"],
        ]);
      },
    );
  });
});

it("does not carry a canceled chip focus request into an external reopen", async () => {
  const onOpenChange = jest.fn<void, Parameters<OpenChange>>((open, details) => {
    if (open) details.cancel();
  });
  const { user, setProps } = await renderComboboxEditing(
    renderFixture,
    <ConditionalEditor onOpenChange={onOpenChange} />,
  );
  await focusChip(user);

  await comboboxKeyboard("{ArrowDown}");
  expect(onOpenChange).toHaveBeenLastCalledWith(
    true,
    expect.objectContaining({
      reason: "list-navigation",
      isCanceled: true,
    }),
  );
  expect(screen.queryByTestId("input")).toBeNull();

  await setProps({ externallyOpen: true });

  expectComboboxHostFocus(await screen.findByTestId("input"), false);
  expectComboboxHostFocus(screen.getByTestId("chip"), true);
});
