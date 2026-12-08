import * as React from "react";
import { Select } from "@rnbase-ui/react/select";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { TextInput } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const {
  expectSelectKeyboardFocus,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardInstance,
  selectKeyboardPointer,
  selectKeyboardRef,
  settleSelectKeyboardFocus,
} = require("#select-keyboard-fixture");

const items = [
  { value: "au", label: "Australia" },
  { value: "fr", label: "France" },
  { value: "de", label: "Germany" },
  { value: "jp", label: "Japan" },
];
const host = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });
const options = () => screen.getAllByRole("option", { includeHiddenElements: true });

describe("<Select.Root />", () => {
  describe("closing before the popup attaches", () => {
    it("finishes closing when a layout effect closes it on mount", async () => {
      const onOpenChangeComplete = jest.fn();
      function Scenario() {
        const [open, setOpen] = React.useState(true);
        React.useLayoutEffect(() => setOpen(false), []);
        return (
          <Select.Root
            open={open}
            onOpenChange={setOpen}
            onOpenChangeComplete={onOpenChangeComplete}
          >
            <Select.Trigger testID="trigger">Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup testID="popup">
                  <Select.Item value="apple">Apple</Select.Item>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        );
      }
      await renderFixture(<Scenario />);
      await waitFor(() => expect(onOpenChangeComplete).toHaveBeenLastCalledWith(false));
      const list = queryNativeRole("getByRole", "list", { includeHiddenElements: true });
      expect(list).toBe(host("popup"));
      expect(list).not.toHaveProp("data-ending-style");
      expect(list).not.toBeVisible();
    });
  });
});

type User = { press: (target: ReturnType<typeof host>) => Promise<void> };

async function mouseOpen(user: User) {
  await selectKeyboardPointer(host("trigger"), "pointerDown");
  await user.press(host("trigger"));
  expect(host("popup")).toHaveProp("data-open", "");
  expectSelectKeyboardFocus(host("input"));
}

type FilteredProps = {
  actionsRef?: React.RefObject<Select.Root.Actions | null>;
  defaultValue?: string;
  filtered?: typeof items;
  modal?: boolean;
  onItemHighlighted?: Select.Root.Props<string>["onItemHighlighted"];
  onValueChange?: Select.Root.Props<string>["onValueChange"];
  provider?: Select.FilterProvider.Props;
};

function Filtered({
  actionsRef,
  defaultValue,
  filtered = items,
  modal = false,
  onItemHighlighted,
  onValueChange,
  provider,
}: FilteredProps) {
  return (
    <Select.FilterProvider {...provider}>
      <Select.Root
        defaultValue={defaultValue}
        items={filtered}
        modal={modal}
        actionsRef={actionsRef}
        onItemHighlighted={onItemHighlighted}
        onValueChange={onValueChange}
        onOpenChange={(open, details) => {
          if (!open) details.preventUnmountOnClose();
        }}
      >
        <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup testID="popup">
              <Select.Input
                testID="input"
                aria-label="Filter countries"
                ref={selectKeyboardRef("input")}
              />
              <Select.List testID="list">
                {filtered.map(({ value, label }) => (
                  <Select.Item
                    value={value}
                    key={value}
                    testID={value}
                    ref={selectKeyboardRef(value)}
                  >
                    <Select.ItemText>{label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </Select.FilterProvider>
  );
}

describe("<Select.FilterProvider><Select.Root/></Select.FilterProvider>", () => {
  describe("typing on the closed trigger", () => {
    it("does not select a matching item when typing in the input while it animates out", async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onValueChange = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Filtered actionsRef={actionsRef} modal onValueChange={onValueChange} />,
      );
      await mouseOpen(user);
      const input = host("input");
      const edit = (editor: ReturnType<typeof host>) =>
        fireEvent(editor, "change", { nativeEvent: { text: "j", eventCount: 1, target: 0 } });
      expect(options().map(({ props }) => props.accessibilityLabel)).toContain("Japan");

      // The focus manager asks TextInput which editor holds focus. Answer as the device does.
      const focusedInput = jest
        .spyOn(TextInput.State, "currentlyFocusedInput")
        .mockImplementation(() => selectKeyboardInstance("input"));
      await selectKeyboard("{Escape}");
      await settleSelectKeyboardFocus();
      expect(host("popup")).toHaveProp("data-ending-style", "");
      // The editor keeps focus while the popup animates out.
      expectSelectKeyboardFocus(host("input"));
      await edit(input);

      expect(onValueChange).not.toHaveBeenCalled();
      expect(input).toHaveProp("value", "");
      expect(host("popup")).toHaveProp("data-ending-style", "");
      await act(() => actionsRef.current?.unmount());
      await settleSelectKeyboardFocus();
      expect(queryNativeRole("queryByRole", "dialog")).toBeNull();
      expectSelectKeyboardFocus(host("trigger"));
      focusedInput.mockRestore();

      await mouseOpen(user);
      await edit(host("input"));
      expect(host("input")).toHaveProp("value", "j");
      await user.press(host("jp"));
      expect(onValueChange.mock.calls).toEqual([
        ["jp", expect.objectContaining({ reason: "item-press" })],
      ]);
    });
  });

  describe("closing", () => {
    it("opens at the selected option when reopened during the exit animation", async () => {
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Filtered defaultValue="de" />,
      );
      await mouseOpen(user);
      await user.type(host("input"), "ja", { skipPress: true, skipBlur: true });
      expect(options().map(({ props }) => props.accessibilityLabel)).toEqual(["Japan"]);

      await selectKeyboard("{Escape}");
      expect(host("popup")).toHaveProp("data-ending-style", "");
      await mouseOpen(user);

      expect(host("input")).toHaveProp("value", "");
      await waitFor(() => expect(host("de")).toHaveProp("data-highlighted", ""));
    });

    it("does not highlight the selected option during the exit after the query was cleared", async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onItemHighlighted = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Filtered
          defaultValue="de"
          actionsRef={actionsRef}
          onItemHighlighted={onItemHighlighted}
        />,
      );
      await mouseOpen(user);
      await user.type(host("input"), "a{Backspace}", { skipPress: true, skipBlur: true });
      expect(host("input")).toHaveProp("value", "");
      expect(host("de")).not.toHaveProp("data-highlighted");
      onItemHighlighted.mockClear();

      await selectKeyboard("{Escape}");
      expect(host("popup")).toHaveProp("data-ending-style", "");
      expect(options().filter(({ props }) => props["data-highlighted"] === "")).toEqual([]);
      await act(() => actionsRef.current?.unmount());
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(onItemHighlighted.mock.calls.filter(([value]) => value !== undefined)).toEqual([]);
    });
  });

  describe("query lifecycle", () => {
    it("keeps externally filtered options while the popup animates out", async () => {
      const actionsRef = React.createRef<Select.Root.Actions>();
      const onQueryChange = jest.fn();
      function Scenario() {
        const [query, setQuery] = React.useState("");
        return (
          <Filtered
            actionsRef={actionsRef}
            filtered={items.filter((country) => country.value.includes(query))}
            provider={{
              filter: null,
              value: query,
              onValueChange(next, details) {
                onQueryChange(next, details.reason);
                setQuery(next);
              },
            }}
          />
        );
      }

      const { user } = await renderSelectKeyboardFixture(renderFixture, <Scenario />);
      await mouseOpen(user);
      await user.type(host("input"), "jp", { skipPress: true, skipBlur: true });
      expect(options().map(({ props }) => props.accessibilityLabel)).toEqual(["Japan"]);
      await selectKeyboard("{Escape}");
      expect(host("popup")).toHaveProp("data-ending-style", "");
      expect(options().map(({ props }) => props.accessibilityLabel)).toEqual(["Japan"]);
      expect(onQueryChange).not.toHaveBeenCalledWith("", "popup-close");
      await act(() => actionsRef.current?.unmount());
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(onQueryChange.mock.calls).toEqual([
        ["j", "input-change"],
        ["jp", "input-change"],
        ["", "popup-close"],
      ]);
    });
  });
});
