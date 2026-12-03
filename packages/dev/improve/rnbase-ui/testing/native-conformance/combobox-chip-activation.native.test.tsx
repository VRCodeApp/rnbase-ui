import { Combobox } from "@rnbase-ui/react/combobox";
import { act, fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { createRef, useState, type ComponentRef } from "react";
import { View } from "react-native";

const { renderFixture } = require("#fixture");
const { collectionKeyEvent } = require("#collection-fixture");
const { nativeBubble, nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  comboboxKeyboard,
  comboboxRawKeyDown,
  expectComboboxHostFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

describe("<Combobox.ChipRemove />", () => {
  describe("prop: readOnly", () => {
    it("should be focusable but not functional when readOnly", async () => {
      const onValueChange = jest.fn();
      const onFocus = jest.fn();
      const buttonRef = createRef<ComponentRef<typeof Combobox.ChipRemove>>();
      function Test({ readOnly }: { readOnly: boolean }) {
        return (
          <Combobox.Root
            multiple
            readOnly={readOnly}
            defaultValue={["apple"]}
            onValueChange={onValueChange}
          >
            <Combobox.Chips>
              <Combobox.Chip>
                apple
                <Combobox.ChipRemove
                  testID="remove"
                  ref={(host) => {
                    buttonRef.current = host;
                    comboboxEditingRef("remove", false)(host);
                  }}
                  onFocus={onFocus}
                />
              </Combobox.Chip>
            </Combobox.Chips>
          </Combobox.Root>
        );
      }
      const { setProps } = await renderComboboxEditing(renderFixture, <Test readOnly />);
      const remove = screen.getByTestId("remove");
      expect(buttonRef.current === nativePublicHost(remove)).toBe(true);
      expect(remove).toHaveProp("focusable", true);
      await focusComboboxHost(remove);
      expectComboboxHostFocus(remove, true);
      expect(onFocus).toHaveBeenCalledTimes(1);
      expect(onFocus.mock.lastCall?.[0].nativeEvent.target === buttonRef.current).toBe(true);

      await act(() => comboboxRawKeyDown(remove, { key: "Enter" }));
      expect(onValueChange).not.toHaveBeenCalled();
      expectComboboxHostFocus(remove, true);

      await setProps({ readOnly: false });
      const enter = await comboboxKeyDown(screen.getByTestId("remove"), { key: "Enter" });
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        [],
        expect.objectContaining({ reason: "chip-remove-press" }),
      );
      expect(onValueChange.mock.lastCall?.[1].event === enter.nativeEvent).toBe(true);
    });
  });

  describe("interaction behavior", () => {
    it("allows click and keyboard events to propagate when requested", async () => {
      const onChipClick = jest.fn();
      const onChipKeyDown = jest.fn();
      const onRemoveClick = jest.fn();
      const onValueChange = jest.fn<void, Parameters<ValueChange>>();
      onValueChange.mockImplementation((_value, details) => details.allowPropagation());
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root multiple defaultValue={["apple"]} onValueChange={onValueChange}>
          <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
          <Combobox.Chips>
            <Combobox.Chip testID="chip" onClick={onChipClick} onKeyDown={onChipKeyDown}>
              apple
              <Combobox.ChipRemove
                testID="remove"
                ref={comboboxEditingRef("remove", false)}
                onClick={onRemoveClick}
              >
                ×
              </Combobox.ChipRemove>
            </Combobox.Chip>
          </Combobox.Chips>
        </Combobox.Root>,
      );
      const remove = screen.getByTestId("remove");
      const chip = screen.getByTestId("chip");
      const removeHost = nativePublicHost(remove);
      const chipHost = nativePublicHost(chip);
      const chipClickTargets: unknown[] = [];
      const chipKeyTargets: unknown[] = [];
      onChipClick.mockImplementation((event) => {
        chipClickTargets.push(event.currentTarget);
      });
      onChipKeyDown.mockImplementation((event) => {
        chipKeyTargets.push(event.currentTarget);
      });
      const click = collectionKeyEvent({ target: removeHost, currentTarget: removeHost });
      click.type = click.nativeEvent.type = "press";

      await fireEvent(remove, "press", click);
      let ancestor = remove.parent;
      while (ancestor && ancestor !== chip) ancestor = ancestor.parent;
      expect(ancestor).toBe(chip);
      if (!click.isPropagationStopped()) {
        click.currentTarget = chipHost;
        await fireEvent(chip, "press", click);
      }

      expect(onRemoveClick).toHaveBeenCalledTimes(1);
      expect(onChipClick).toHaveBeenCalledTimes(1);
      expect(chipClickTargets.every((target) => target === chipHost)).toBe(true);
      expect(onChipClick.mock.lastCall?.[0].nativeEvent === click.nativeEvent).toBe(true);
      expect(onChipClick.mock.lastCall?.[0].nativeEvent.target === removeHost).toBe(true);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.lastCall?.[1].event === click.nativeEvent).toBe(true);
      expect(onValueChange.mock.lastCall?.[1].isPropagationAllowed).toBe(true);

      await focusComboboxHost(remove);
      const key = collectionKeyEvent({
        key: "Enter",
        target: removeHost,
        currentTarget: removeHost,
      });
      await nativeBubble(remove, "onKeyDown", key);

      expect(onChipKeyDown).toHaveBeenCalledTimes(1);
      expect(chipKeyTargets.every((target) => target === chipHost)).toBe(true);
      expect(onChipKeyDown.mock.lastCall?.[0].nativeEvent === key.nativeEvent).toBe(true);
      expect(onValueChange).toHaveBeenCalledTimes(2);
      expect(onValueChange).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({ reason: "chip-remove-press", isPropagationAllowed: true }),
      );
      expect(onValueChange.mock.lastCall?.[1].event === key.nativeEvent).toBe(true);
    });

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
type ValueChange = NonNullable<Combobox.Root.Props<string, true>["onValueChange"]>;

function ValueChips({
  onValueChange,
  onChipFocus,
}: {
  onValueChange: ValueChange;
  onChipFocus?: Combobox.Chip.Props["onFocus"];
}) {
  return (
    <Combobox.Root
      multiple
      defaultValue={["apple", "banana", "cherry"]}
      onValueChange={onValueChange}
    >
      <Combobox.Chips>
        <Combobox.Value>
          {(value: string[]) => (
            <>
              {value.map((item) => (
                <Combobox.Chip
                  key={item}
                  testID={item}
                  ref={comboboxEditingRef(item, false)}
                  onFocus={onChipFocus}
                >
                  {item}
                </Combobox.Chip>
              ))}
              <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
            </>
          )}
        </Combobox.Value>
      </Combobox.Chips>
    </Combobox.Root>
  );
}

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
    it("focuses the next chip after removing a chip rendered from the value", async () => {
      const onValueChange = jest.fn<void, Parameters<ValueChange>>();
      const onChipFocus = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <ValueChips onValueChange={onValueChange} onChipFocus={onChipFocus} />,
      );
      const banana = screen.getByTestId("banana");
      const cherry = nativePublicHost(screen.getByTestId("cherry"));
      await focusComboboxHost(banana);
      expectComboboxHostFocus(banana, true);
      onChipFocus.mockClear();

      const key = await comboboxKeyDown(banana, { key: "Delete" });

      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        ["apple", "cherry"],
        expect.objectContaining({ reason: "none" }),
      );
      expect(onValueChange.mock.lastCall?.[1].event === key.nativeEvent).toBe(true);
      expect(screen.queryByTestId("banana")).toBeNull();
      const nextChip = screen.getByTestId("cherry");
      expect(nativePublicHost(nextChip) === cherry).toBe(true);
      expectComboboxHostFocus(nextChip, true);
      expectComboboxHostFocus(screen.getByTestId("input"), false);
      expect(onChipFocus).toHaveBeenCalledTimes(1);
      expect(onChipFocus.mock.lastCall?.[0].nativeEvent.target === cherry).toBe(true);
    });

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

it("keeps focus on a canceled removal and follows committed removals to the editor", async () => {
  const onValueChange = jest.fn<void, Parameters<ValueChange>>();
  onValueChange.mockImplementationOnce((_value, details) => details.cancel());
  await renderComboboxEditing(renderFixture, <ValueChips onValueChange={onValueChange} />);
  const cherry = screen.getByTestId("cherry");
  await focusComboboxHost(cherry);

  const canceled = await comboboxKeyDown(cherry, { key: "Delete" });

  expect(onValueChange.mock.lastCall?.[1]).toMatchObject({ isCanceled: true });
  expect(onValueChange.mock.lastCall?.[1].event === canceled.nativeEvent).toBe(true);
  expectComboboxHostFocus(cherry, true);
  expectComboboxHostFocus(screen.getByTestId("banana"), false);

  for (const [from, to, value] of [
    ["cherry", "banana", ["apple", "banana"]],
    ["banana", "apple", ["apple"]],
    ["apple", "input", []],
  ] as const) {
    const backspace = await comboboxKeyDown(screen.getByTestId(from), { key: "Backspace" });
    expect(screen.queryByTestId(from)).toBeNull();
    expectComboboxHostFocus(screen.getByTestId(to), true);
    expect(onValueChange).toHaveBeenLastCalledWith(
      value,
      expect.objectContaining({ reason: "none" }),
    );
    expect(onValueChange.mock.lastCall?.[1].event === backspace.nativeEvent).toBe(true);
  }
  expect(onValueChange).toHaveBeenCalledTimes(4);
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
