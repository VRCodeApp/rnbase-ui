import * as React from "react";
import { Select } from "@rnbase-ui/react/select";
import { act, screen } from "@testing-library/react-native";

const { renderFixture } = require("#fixture");
const {
  expectSelectKeyboardFocus,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");

const items = [
  { value: "au", label: "Australia" },
  { value: "fr", label: "France" },
  { value: "de", label: "Germany" },
  { value: "jp", label: "Japan" },
];
const host = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });
const options = () => screen.getAllByRole("option", { includeHiddenElements: true });

type User = { press: (target: ReturnType<typeof host>) => Promise<void> };

async function mouseOpen(user: User) {
  await selectKeyboardPointer(host("trigger"), "pointerDown");
  await user.press(host("trigger"));
  expect(host("popup")).toHaveProp("data-open", "");
  expectSelectKeyboardFocus(host("input"));
}

type FilteredProps = {
  actionsRef?: React.RefObject<Select.Root.Actions | null>;
  filtered?: typeof items;
  provider?: Select.FilterProvider.Props;
};

function Filtered({ actionsRef, filtered = items, provider }: FilteredProps) {
  return (
    <Select.FilterProvider {...provider}>
      <Select.Root
        items={filtered}
        modal={false}
        actionsRef={actionsRef}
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
