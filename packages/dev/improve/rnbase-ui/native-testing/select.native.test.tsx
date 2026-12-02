import * as React from "react";
import { AccessibilityInfo, BackHandler, Platform, StyleSheet, Text, View } from "react-native";
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
  waitFor,
  within,
} from "@testing-library/react-native";
import { Form } from "@rnbase-ui/react/form";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { PortalHost } from "@rnbase-ui/react/host";
import { Select } from "@rnbase-ui/react/select";
import { Menu } from "@rnbase-ui/react/menu";
import { cancellablePressEvent, nativeKeyEvent } from "#events";

const options = [
  { key: "apple", label: "Apple" },
  { key: "apricot", label: "Apricot" },
  { key: "pear", label: "Pear" },
];
type Item = (typeof options)[number];
const compare = (item: Item, selected: Item) => item.key === selected.key;

function Options({ items = options, onClick }: { items?: Item[]; onClick?: () => void }) {
  return (
    <>
      <Select.Group testID="orchard-group">
        <Select.GroupLabel id="orchard">Orchard</Select.GroupLabel>
        {items.slice(0, 2).map((item) => (
          <Select.Item
            key={item.key}
            value={item}
            disabled={item.key === "apricot"}
            onClick={onClick}
          >
            <Select.ItemText>{item.label}</Select.ItemText>
            <Select.ItemIndicator testID={`selected-${item.key}`}>✓</Select.ItemIndicator>
          </Select.Item>
        ))}
      </Select.Group>
      <Select.Separator testID="separator" />
      <Select.Group>
        <Select.GroupLabel id="other">Other fruit</Select.GroupLabel>
        {items.slice(2).map((item) => (
          <Select.Item key={item.key} value={item} label={`${item.label} fruit`} onClick={onClick}>
            <Select.ItemText>{item.label}</Select.ItemText>
            <Select.ItemIndicator testID={`selected-${item.key}`}>✓</Select.ItemIndicator>
          </Select.Item>
        ))}
      </Select.Group>
    </>
  );
}

function Trigger() {
  return (
    <>
      <Select.Label>Choose fruit</Select.Label>
      <Select.Trigger testID="trigger">
        <Select.Value placeholder="Choose one" testID="value" />
        <Select.Icon testID="icon">▾</Select.Icon>
      </Select.Trigger>
    </>
  );
}

function Parts({
  filter,
  items,
  onClick,
  finalFocus,
  keepMounted,
}: {
  filter?: boolean;
  items?: Item[];
  onClick?: () => void;
  finalFocus?: Select.Popup.Props["finalFocus"];
  keepMounted?: boolean;
}) {
  return (
    <Select.Portal keepMounted={keepMounted}>
      <Select.Backdrop testID="backdrop" />
      <Select.Positioner side="top" align="end" testID="positioner">
        <Select.Popup id="choices" testID="popup" finalFocus={finalFocus}>
          {filter && (
            <>
              <Select.Input testID="filter" aria-label="Search fruit" />
              <Select.Clear testID="clear">Clear</Select.Clear>
              <Select.Empty testID="empty" aria-live="assertive">
                No matching fruit
              </Select.Empty>
            </>
          )}
          <Select.ScrollUpArrow testID="up" keepMounted />
          <Select.List id="items" testID="items">
            <Options items={items} onClick={onClick} />
          </Select.List>
          <Select.ScrollDownArrow testID="down" keepMounted />
          <Select.Arrow testID="arrow" />
        </Select.Popup>
      </Select.Positioner>
    </Select.Portal>
  );
}

// The original SelectRoot cases cover object equality, required/read-only, controlled
// requests, multiple toggling, option reordering, and dismissal through separate interactions.
describe("native Select", () => {
  it("opens in a portal, relates native accessibility IDs, and selects an option once", async () => {
    const changes = jest.fn();
    const opens = jest.fn();
    const clicks = jest.fn();
    await render(
      <PortalHost>
        <Select.Root<Item>
          onValueChange={changes}
          onOpenChange={opens}
          required
          isItemEqualToValue={compare}
        >
          <Trigger />
          <Parts onClick={clicks} />
        </Select.Root>
      </PortalHost>,
    );
    const trigger = screen.getByRole("combobox", { name: "Choose fruit" });
    const user = userEvent.setup();
    expect(trigger).not.toBeExpanded();
    expect(screen.getByTestId("value")).toHaveTextContent("Choose one");
    expect(screen.getByTestId("icon", { includeHiddenElements: true })).toBeOnTheScreen();
    await user.press(trigger);
    expect(trigger).toBeExpanded();
    expect(trigger.props["aria-required"]).toBe(true);
    expect(trigger.props["aria-controls"]).toBe("items");
    const list = screen.getByTestId("items");
    expect(list.props).toMatchObject({ nativeID: "items", role: "list" });
    expect(screen.getByTestId("positioner").props).toMatchObject({
      "data-side": "top",
      "data-align": "end",
    });
    expect(screen.getByTestId("arrow", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(within(list).getByTestId("orchard-group").props.accessibilityLabelledBy).toEqual([
      "orchard",
    ]);
    expect(within(list).getByTestId("separator").props.role).toBe("presentation");
    await fireEvent.press(screen.getByRole("option", { name: "Apricot" }), cancellablePressEvent());
    expect(changes).not.toHaveBeenCalled();
    await user.press(screen.getByRole("option", { name: "Pear" }));
    expect(clicks).toHaveBeenCalledTimes(1);
    expect(changes).toHaveBeenCalledWith(
      options[2],
      expect.objectContaining({ reason: "item-press" }),
    );
    expect(opens.mock.calls.map(([open, details]) => [open, details.reason])).toEqual([
      [true, "trigger-press"],
      [false, "item-press"],
    ]);
    expect(screen.getByTestId("value")).toHaveTextContent("Pear");
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("reconciles removed values, honors the comparator, and retains reordered selections", async () => {
    const changes = jest.fn();
    const example = (items: Item[]) => (
      <Select.Root<Item, true>
        multiple
        defaultOpen
        defaultValue={[{ ...options[2] }, { ...options[0] }]}
        onValueChange={changes}
        isItemEqualToValue={compare}
      >
        <Trigger />
        <Parts items={items} />
      </Select.Root>
    );
    const { rerender } = await render(example(options));
    expect(screen.getByRole("option", { name: "Apple" })).toBeSelected();
    expect(screen.getByRole("option", { name: "Pear" })).toBeSelected();
    expect(screen.getByTestId("selected-pear", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByTestId("items").props["aria-multiselectable"]).toBe(true);
    await rerender(example([options[1], options[0], options[2]]));
    expect(changes).not.toHaveBeenCalled();
    const user = userEvent.setup();
    await user.press(screen.getByRole("option", { name: "Apple" }));
    expect(changes).toHaveBeenLastCalledWith(
      [options[2]],
      expect.objectContaining({ reason: "item-press" }),
    );
    expect(screen.getByRole("combobox")).toBeExpanded();
    expect(screen.getByRole("option", { name: "Apple" })).not.toBeSelected();
    await rerender(example(options.slice(0, 2)));
    expect(changes).toHaveBeenLastCalledWith([], expect.objectContaining({ reason: "none" }));
    expect(screen.getByTestId("value")).toHaveTextContent("Choose one");
  });

  it("honors controlled values and keeps a read-only popup navigable", async () => {
    const changes = jest.fn();
    const example = (value: Item, readOnly = false) => (
      <Select.Root<Item>
        value={value}
        defaultOpen
        readOnly={readOnly}
        onValueChange={changes}
        isItemEqualToValue={compare}
      >
        <Trigger />
        <Parts />
      </Select.Root>
    );
    const { rerender } = await render(example(options[0], true));
    const user = userEvent.setup();
    await user.press(screen.getByRole("option", { name: "Pear" }));
    expect(changes).not.toHaveBeenCalled();
    expect(screen.getByRole("combobox")).toBeExpanded();
    await rerender(example({ ...options[2] }));
    expect(screen.getByRole("option", { name: "Pear" })).toBeSelected();
    await user.press(screen.getByRole("option", { name: "Apple" }));
    expect(changes).toHaveBeenCalledWith(
      options[0],
      expect.objectContaining({ reason: "item-press" }),
    );
    expect(screen.getByTestId("value")).toHaveTextContent("Pear");
  });

  it("routes hardware back and backdrop presses through cancelable open changes", async () => {
    const back = jest.spyOn(BackHandler, "addEventListener");
    const complete = jest.fn();
    const finalFocus = jest.fn(() => false as const);
    const changes = jest.fn((open: boolean, details: Select.Root.OpenChangeEventDetails) => {
      if (!open && details.reason === "escape-key") details.cancel();
    });
    try {
      await render(
        <Select.Root
          defaultOpen
          modal={false}
          onOpenChange={changes}
          onOpenChangeComplete={complete}
        >
          <Trigger />
          <Parts finalFocus={finalFocus} keepMounted />
        </Select.Root>,
      );
      const backHandler = back.mock.calls.find(([name]) => name === "hardwareBackPress")?.[1];
      expect(backHandler).toBeDefined();
      await act(() => {
        expect(backHandler?.({ type: "hardwareBackPress", timeStamp: 0 })).toBe(true);
      });
      expect(changes).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({
          reason: "escape-key",
          isCanceled: true,
        }),
      );
      expect(screen.getByRole("combobox")).toBeExpanded();
      await fireEvent.press(
        screen.getByTestId("backdrop", { includeHiddenElements: true }),
        cancellablePressEvent(),
      );
      expect(changes).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "outside-press" }),
      );
      expect(screen.getByRole("combobox")).not.toBeExpanded();
      expect(screen.queryByRole("list")).toBeNull();
      expect(complete.mock.calls.map(([value]) => value)).toEqual([true, false]);
      expect(screen.getByTestId("popup", { includeHiddenElements: true })).toBeOnTheScreen();
    } finally {
      back.mockRestore();
    }
  });

  it("serializes selections and enforces required state through the native Form", async () => {
    const submit = jest.fn();
    await render(
      <Form onFormSubmit={submit}>
        <Select.Root<Item, true>
          name="fruit"
          multiple
          required
          itemToStringValue={(item) => item.key}
        >
          <Trigger />
          <Parts />
        </Select.Root>
        <Button type="submit">Save fruit</Button>
      </Form>,
    );
    const user = userEvent.setup();
    const save = screen.getByRole("button", { name: "Save fruit" });
    await user.press(save);
    expect(submit).not.toHaveBeenCalled();
    await user.press(screen.getByRole("combobox"));
    await user.press(screen.getByRole("option", { name: "Apple" }));
    await user.press(screen.getByRole("option", { name: "Pear" }));
    await fireEvent.press(
      screen.getByTestId("backdrop", { includeHiddenElements: true }),
      cancellablePressEvent(),
    );
    await user.press(save);
    expect(submit).toHaveBeenCalledWith({ fruit: ["apple", "pear"] }, expect.anything());
  });

  it("filters groups, exposes dialog and list relationships, and selects with native submit editing", async () => {
    const changes = jest.fn();
    const query = jest.fn();
    await render(
      <PortalHost>
        <Select.FilterProvider autoHighlight onValueChange={query}>
          <Select.Root<Item>
            onValueChange={changes}
            isItemEqualToValue={compare}
            defaultValue={options[0]}
          >
            <Trigger />
            <Parts filter />
          </Select.Root>
        </Select.FilterProvider>
      </PortalHost>,
    );
    const user = userEvent.setup();
    const trigger = screen.getByRole("combobox");
    await user.press(trigger);
    expect(trigger.props["aria-controls"]).toBe("choices");
    expect(screen.getByTestId("popup").props.role).toBe("dialog");
    const input = screen.getByRole("searchbox");
    expect(input.props["aria-controls"]).toBe("items");
    await user.type(input, "fruit");
    expect(query).toHaveBeenLastCalledWith(
      "fruit",
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(screen.queryByText("Orchard")).toBeNull();
    expect(screen.getByTestId("value", { includeHiddenElements: true })).toHaveTextContent("Apple");
    const pear = screen.getByRole("option", { name: "Pear" });
    expect(input.props["aria-activedescendant"]).toBe(pear.props.nativeID);
    await fireEvent(input, "submitEditing", {
      ...nativeKeyEvent("Enter"),
      nativeEvent: { text: "fruit" },
    });
    expect(changes).toHaveBeenCalledWith(
      options[2],
      expect.objectContaining({ reason: "item-press" }),
    );
    expect(screen.queryByTestId("popup")).toBeNull();
    expect(query).toHaveBeenLastCalledWith("", expect.objectContaining({ reason: "popup-close" }));
  });

  it("shows the empty state and clears only the search text", async () => {
    const query = jest.fn();
    await render(
      <Select.FilterProvider defaultValue="missing" onValueChange={query}>
        <Select.Root<Item> defaultOpen defaultValue={options[0]}>
          <Trigger />
          <Parts filter />
        </Select.Root>
      </Select.FilterProvider>,
    );
    expect(screen.getByText("No matching fruit")).toBeOnTheScreen();
    expect(screen.getByTestId("empty").props.accessibilityLiveRegion).toBe("assertive");
    await fireEvent.press(
      screen.getByTestId("clear", { includeHiddenElements: true }),
      cancellablePressEvent(),
    );
    expect(query).toHaveBeenLastCalledWith("", expect.objectContaining({ reason: "clear-press" }));
    expect(screen.queryByText("No matching fruit")).toBeNull();
    expect(screen.getByTestId("value")).toHaveTextContent("Apple");
    expect(screen.getByRole("option", { name: "Apple" })).toBeSelected();
  });

  it("computes arrow visibility from native scroll measurements in a popup without a List", async () => {
    await render(
      <Select.Root defaultOpen>
        <Select.Trigger>Fruit</Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup testID="scroll">
              <Select.ScrollUpArrow testID="up" />
              <Text>Scrollable content</Text>
              <Select.ScrollDownArrow testID="down" />
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );
    const popup = screen.getByTestId("scroll");
    const scroll = (y: number) =>
      fireEvent.scroll(popup, {
        nativeEvent: {
          contentOffset: { y },
          layoutMeasurement: { height: 100 },
          contentSize: { height: 300 },
        },
      });
    await scroll(0);
    expect(screen.queryByTestId("up", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId("down", { includeHiddenElements: true })).toBeOnTheScreen();
    await scroll(200);
    expect(screen.getByTestId("up", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByTestId("down", { includeHiddenElements: true })).toBeNull();
  });

  it("registers closed options for typeahead and opens through a native keyboard event", async () => {
    const open = jest.fn();
    const change = jest.fn();
    const highlighted = jest.fn();
    await render(
      <Select.Root
        modal={false}
        onOpenChange={open}
        onValueChange={change}
        onItemHighlighted={highlighted}
      >
        <Select.Trigger testID="keys">
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup>
              <Select.Item value="apricot" disabled>
                Apricot
              </Select.Item>
              <Select.Item value="apple" label="Apple">
                First fruit
              </Select.Item>
              <Select.Item value="pear">Pear</Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );
    const trigger = screen.getByTestId("keys");
    await fireEvent(trigger, "focus", { nativeEvent: {} });
    await fireEvent(trigger, "keyDown", nativeKeyEvent("a"));
    expect(change).toHaveBeenCalledWith("apple", expect.objectContaining({ reason: "none" }));
    expect(trigger).not.toBeExpanded();
    await fireEvent(trigger, "keyDown", nativeKeyEvent("ArrowDown"));
    expect(open).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "list-navigation" }));
    expect(trigger).toBeExpanded();
    expect(highlighted).toHaveBeenCalledWith("apple", expect.objectContaining({ index: 1 }));
  });

  it("positions a popup against a native anchor and preserves a caller-owned close transition", async () => {
    const actionsRef = React.createRef<Select.Root.Actions>();
    const complete = jest.fn();
    const anchor = {
      measureInWindow(callback: (x: number, y: number, width: number, height: number) => void) {
        callback(120, 240, 40, 24);
      },
    };
    await render(
      <Select.Root
        defaultOpen
        modal={false}
        actionsRef={actionsRef}
        onOpenChangeComplete={complete}
        onOpenChange={(open, details) => {
          if (!open) details.preventUnmountOnClose();
        }}
      >
        <Select.Trigger>Fruit</Select.Trigger>
        <Select.Portal>
          <Select.Positioner
            anchor={anchor}
            side="bottom"
            align="start"
            sideOffset={6}
            testID="layout"
          >
            <Select.Popup testID="manual-popup">Choices</Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );
    const positioner = screen.getByTestId("layout");
    await fireEvent(positioner, "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 80, height: 100 } },
    });
    await waitFor(() =>
      expect(StyleSheet.flatten(positioner.props.style)).toMatchObject({
        position: "absolute",
        left: 120,
        top: 270,
      }),
    );
    await act(() => actionsRef.current?.close());
    expect(screen.getByTestId("manual-popup")).toBeOnTheScreen();
    expect(complete).not.toHaveBeenCalledWith(false);
    await act(() => actionsRef.current?.unmount());
    expect(screen.queryByTestId("manual-popup")).toBeNull();
    expect(complete).toHaveBeenLastCalledWith(false);
  });

  it("opens a filter with an accessibility activation and highlights its first result", async () => {
    await render(
      <Select.FilterProvider>
        <Select.Root modal={false}>
          <Trigger />
          <Parts filter />
        </Select.Root>
      </Select.FilterProvider>,
    );
    await fireEvent(screen.getByRole("combobox"), "accessibilityTap");
    const input = screen.getByRole("searchbox");
    const apple = screen.getByRole("option", { name: "Apple" });
    await waitFor(() => expect(input.props["aria-activedescendant"]).toBe(apple.props.nativeID));
  });
});

it("delivers a Combobox input press once after opening on press-in", async () => {
  const onOpenChange = jest.fn();
  const onPress = jest.fn();
  await render(
    <Combobox.Root openOnInputClick onOpenChange={onOpenChange}>
      <Combobox.Input testID="combobox-input" onPress={onPress} />
      <Combobox.Portal>
        <Combobox.Positioner>
          <Combobox.Popup>
            <Combobox.Item value="apple">Apple</Combobox.Item>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>,
  );

  const input = screen.getByTestId("combobox-input");
  await fireEvent(input, "pressIn", cancellablePressEvent());
  expect(onOpenChange).toHaveBeenCalledWith(
    true,
    expect.objectContaining({ reason: "input-press" }),
  );
  const press = cancellablePressEvent();
  expect(input).toHaveProp("onPress", expect.any(Function));
  await act(() => input.props.onPress(press));

  expect(onPress).toHaveBeenCalledTimes(1);
  expect(onPress).toHaveBeenCalledWith(press);
  expect(onOpenChange).toHaveBeenCalledTimes(1);
  expect(input).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));
});

describe("native popup live regions", () => {
  it("mounts and removes Menu.Empty with filter results and preserves consumer accessibility props", async () => {
    await render(
      <Menu.FilterProvider defaultValue="missing">
        <Menu.Root defaultOpen modal={false}>
          <Menu.Trigger>Filter menu</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Input testID="menu-filter" />
                <Menu.List>
                  <Menu.Item>Apple</Menu.Item>
                </Menu.List>
                <Menu.Empty testID="menu-empty" aria-live="off" aria-label="No menu results">
                  No matches
                </Menu.Empty>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menu.FilterProvider>,
    );
    expect(screen.getByTestId("menu-empty").props).toMatchObject({
      accessibilityLabel: "No menu results",
      accessibilityLiveRegion: "none",
    });
    await fireEvent(screen.getByTestId("menu-filter"), "change", { nativeEvent: { text: "" } });
    expect(screen.queryByTestId("menu-empty")).toBeNull();
    expect(screen.getByText("Apple")).toBeOnTheScreen();
  });

  it("announces iOS live content on appearance and change and clears the announcement on unmount", async () => {
    const platform = jest.replaceProperty(Platform, "OS", "ios");
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    announce.mockClear();
    const queued = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => {});
    queued.mockClear();
    function Regions({
      status,
      quiet = false,
      items = [],
    }: {
      status: string;
      quiet?: boolean;
      items?: string[];
    }) {
      return (
        <Combobox.Root items={items}>
          <Combobox.Empty testID="combo-empty">
            <Text>No options</Text>
          </Combobox.Empty>
          <Combobox.Status
            testID="combo-status"
            aria-live={quiet ? undefined : "assertive"}
            render={
              <View
                accessibilityLabel={status}
                accessibilityLiveRegion={quiet ? "none" : undefined}
              />
            }
          >
            {status}
          </Combobox.Status>
        </Combobox.Root>
      );
    }
    try {
      const { rerender, unmount } = await render(<Regions status="Loading" />);
      expect(queued).toHaveBeenCalledWith("No options", { queue: true });
      expect(announce.mock.calls.map(([text]) => text)).toEqual(["Loading"]);
      expect(screen.getByTestId("combo-status").props.accessibilityLiveRegion).toBe("assertive");
      await rerender(<Regions status="Ready" items={["Apple"]} />);
      expect(screen.getByTestId("combo-empty")).toBeEmptyElement();
      expect(announce.mock.calls.map(([text]) => text)).toEqual(["Loading", "Ready"]);
      await rerender(<Regions status="Silent" quiet items={["Apple"]} />);
      expect(screen.getByTestId("combo-status").props.accessibilityLiveRegion).toBe("none");
      expect(announce).toHaveBeenCalledTimes(2);
      await unmount();
      await render(<Regions status="Ready" items={["Apple"]} />);
      expect(announce).toHaveBeenLastCalledWith("Ready");
      expect(announce).toHaveBeenCalledTimes(3);
      expect(queued).toHaveBeenCalledTimes(1);
    } finally {
      platform.restore();
      announce.mockRestore();
      queued.mockRestore();
    }
  });
});
