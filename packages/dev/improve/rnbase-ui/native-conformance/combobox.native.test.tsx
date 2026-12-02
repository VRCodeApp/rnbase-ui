import * as React from "react";
import { View } from "react-native";
import { fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";

const fruit = [
  { id: 1, label: "Apple" },
  { id: 2, label: "Peach" },
  { id: 3, label: "Pear" },
];
const groupedFruit = [{ label: "Fruit", items: fruit }];
const fruitGroups = Combobox.createItems<(typeof fruit)[number], number>(groupedFruit, {
  getValue: (item) => item.id,
  getLabel: (item) => item.label,
});

describe("<Combobox.Root /> on React Native", () => {
  it("exposes the open input's dismiss control as an accessible native button", async () => {
    const onOpenChange = jest.fn();
    await render(
      <Combobox.Root defaultOpen onOpenChange={onOpenChange}>
        <Combobox.Input accessibilityLabel="Fruit" />
      </Combobox.Root>,
    );

    const dismiss = screen.getByRole("button", { name: "Dismiss" });
    expect(dismiss.type).toBe("View");
    expect(dismiss).toHaveProp("accessible", true);
    await fireEvent(dismiss, "accessibilityTap");

    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "close-press" }),
    );
    expect(screen.queryByRole("button", { name: "Dismiss" })).toBeNull();
    expect(screen.getByRole("combobox", { name: "Fruit" })).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ expanded: false }),
    );
  });

  it("filters a grouped collection in a PortalHost and commits a projected value", async () => {
    const valueChanged = jest.fn();
    const openChanged = jest.fn();
    const complete = jest.fn();
    const user = userEvent.setup();
    await render(
      <PortalHost>
        <Combobox.Root
          items={fruitGroups}
          onValueChange={valueChanged}
          onOpenChange={openChanged}
          onOpenChangeComplete={complete}
        >
          <Combobox.Input accessibilityLabel="Fruit" />
          <Combobox.Portal>
            <Combobox.Positioner>
              <Combobox.Popup>
                <Combobox.List id="fruit-options" testID="fruit-list">
                  {(group) => (
                    <Combobox.Group key={group.label} items={group.items}>
                      <Combobox.GroupLabel>{group.label}</Combobox.GroupLabel>
                      <Combobox.Collection>
                        {(item) => (
                          <Combobox.Item key={item.id} value={item.id}>
                            {item.label}
                          </Combobox.Item>
                        )}
                      </Combobox.Collection>
                    </Combobox.Group>
                  )}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
      </PortalHost>,
    );

    const input = screen.getByRole("combobox", { name: "Fruit" });
    expect(input).toHaveProp("accessibilityState", expect.objectContaining({ expanded: false }));
    await user.type(input, "pea", { skipPress: true, skipBlur: true });
    expect(openChanged.mock.lastCall?.[1].reason).toBe("input-change");
    expect(input).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));
    expect(input).toHaveProp("aria-controls", "fruit-options");
    expect(screen.getByTestId("fruit-list")).toHaveProp("role", "list");
    expect(screen.getAllByRole("option")).toHaveLength(2);
    expect(screen.queryByText("Apple")).toBeNull();
    await user.press(screen.getByRole("option", { name: "Pear" }));

    expect(valueChanged).toHaveBeenCalledWith(3, expect.objectContaining({ reason: "item-press" }));
    expect(input).toHaveDisplayValue("Pear");
    expect(input).toHaveProp("accessibilityState", expect.objectContaining({ expanded: false }));
    await waitFor(() => expect(screen.queryByTestId("fruit-list")).toBeNull());
    expect(complete.mock.calls).toEqual([[true], [false]]);
  });

  it("retains the controlled value and open state for canceled presses", async () => {
    const valueChanged = jest.fn((_: unknown, details: Combobox.Root.ChangeEventDetails) =>
      details.cancel(),
    );
    const user = userEvent.setup();
    function Example({ value }: { value: { id: number; label: string } }) {
      return (
        <Combobox.Root
          items={fruit}
          value={value}
          itemToStringLabel={(item) => item.label}
          isItemEqualToValue={(item, selected) => item.id === selected.id}
          open
          onValueChange={valueChanged}
        >
          <Combobox.Input testID="input" />
          <Combobox.List>
            {(item) => (
              <Combobox.Item key={item.id} value={item}>
                {item.label}
              </Combobox.Item>
            )}
          </Combobox.List>
        </Combobox.Root>
      );
    }
    const result = await render(<Example value={{ ...fruit[0] }} />);
    const apple = screen.getByRole("option", { name: "Apple" });
    expect(apple).toHaveProp("accessibilityState", expect.objectContaining({ selected: true }));
    await user.press(screen.getByRole("option", { name: "Pear" }));
    expect(valueChanged.mock.lastCall?.[1].isCanceled).toBe(true);
    expect(apple).toHaveProp("accessibilityState", expect.objectContaining({ selected: true }));
    expect(screen.getByTestId("input")).toHaveDisplayValue("Apple");
    expect(screen.getByTestId("input")).toHaveProp(
      "accessibilityState",
      expect.objectContaining({ expanded: true }),
    );

    await result.rerender(<Example value={{ ...fruit[2] }} />);
    expect(screen.getByRole("option", { name: "Pear" })).toHaveProp(
      "accessibilityState",
      expect.objectContaining({
        selected: true,
      }),
    );
    expect(screen.getByTestId("input")).toHaveDisplayValue("Pear");
  });

  it("keeps multiple selections in chips and handles both removal gestures", async () => {
    const valueChanged = jest.fn();
    const user = userEvent.setup();
    await render(
      <Combobox.Root
        multiple
        items={["Apple", "Pear"]}
        defaultValue={["Apple"]}
        onValueChange={valueChanged}
      >
        <Combobox.Chips>
          <Combobox.Value>
            {(values: string[]) =>
              values.map((value) => (
                <Combobox.Chip key={value}>
                  {value}
                  <Combobox.ChipRemove accessibilityLabel={`Remove ${value}`}>
                    Remove
                  </Combobox.ChipRemove>
                </Combobox.Chip>
              ))
            }
          </Combobox.Value>
          <Combobox.Input testID="input" />
        </Combobox.Chips>
        <Combobox.List>
          {(item) => (
            <Combobox.Item key={item} value={item}>
              {item}
            </Combobox.Item>
          )}
        </Combobox.List>
      </Combobox.Root>,
    );

    await user.press(screen.getByRole("option", { name: "Pear" }));
    expect(screen.getByRole("option", { name: "Pear" })).toHaveProp(
      "accessibilityState",
      expect.objectContaining({
        selected: true,
      }),
    );
    expect(valueChanged.mock.lastCall?.[0]).toEqual(["Apple", "Pear"]);
    await user.press(screen.getByRole("button", { name: "Remove Apple" }));
    expect(valueChanged.mock.lastCall).toEqual([
      ["Pear"],
      expect.objectContaining({ reason: "chip-remove-press" }),
    ]);
    await fireEvent(screen.getByTestId("input"), "keyPress", { nativeEvent: { key: "Backspace" } });
    expect(valueChanged.mock.lastCall?.[0]).toEqual([]);
    expect(screen.queryByRole("button", { name: "Remove Pear" })).toBeNull();
  });

  it("places an opened popup at its measured native anchor and dismisses it from Backdrop", async () => {
    const openChanged = jest.fn();
    const anchor = {
      measureInWindow: (measure: (x: number, y: number, width: number, height: number) => void) =>
        measure(40, 50, 100, 30),
    };
    await render(
      <PortalHost>
        <Combobox.Root onOpenChange={openChanged}>
          <Combobox.Label>Fruit picker</Combobox.Label>
          <Combobox.Trigger>Open fruit</Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Backdrop testID="backdrop" />
            <Combobox.Positioner
              testID="positioner"
              anchor={anchor}
              side="bottom"
              align="start"
              sideOffset={4}
            >
              <Combobox.Popup initialFocus={false}>
                <Combobox.Input />
                <Combobox.List>
                  <Combobox.Item value="Pear">Pear</Combobox.Item>
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
        <View />
      </PortalHost>,
    );

    const user = userEvent.setup();
    const trigger = screen.getByRole("combobox", { name: "Fruit picker" });
    expect(trigger).toHaveProp("accessibilityLabel", "Fruit picker");
    await user.press(trigger);
    expect(openChanged.mock.lastCall?.[1].reason).toBe("trigger-press");
    await fireEvent(screen.getByTestId("positioner"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 120, height: 80 } },
    });
    await waitFor(() =>
      expect(screen.getByTestId("positioner")).toHaveStyle({ left: 40, top: 84 }),
    );
    await user.press(screen.getByTestId("backdrop", { includeHiddenElements: true }));
    expect(openChanged.mock.lastCall?.[1].reason).toBe("outside-press");
    await waitFor(() => expect(screen.queryByTestId("positioner")).toBeNull());
  });

  it("gives the popup a keyboard focus opportunity when the trigger opens with an arrow key", async () => {
    const initialFocus = jest.fn(() => false);
    await render(
      <Combobox.Root>
        <Combobox.Trigger>Choose fruit</Combobox.Trigger>
        <Combobox.Portal>
          <Combobox.Positioner>
            <Combobox.Popup initialFocus={initialFocus}>
              <Combobox.Input accessibilityLabel="Filter fruit" />
              <Combobox.List>
                <Combobox.Item value="Pear">Pear</Combobox.Item>
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>,
    );
    await fireEvent(screen.getByRole("combobox", { name: "Choose fruit" }), "keyDown", {
      nativeEvent: { key: "ArrowDown" },
      preventDefault: jest.fn(),
      stopPropagation: jest.fn(),
    });
    expect(screen.getByRole("combobox", { name: "Filter fruit" })).toBeOnTheScreen();
    await waitFor(() => expect(initialFocus).toHaveBeenCalledWith("keyboard"));
  });
});
