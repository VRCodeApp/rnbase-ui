import * as React from "react";
import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Autocomplete, AutocompleteSeparatorDataAttributes } from "@rnbase-ui/react/autocomplete";
import { Form } from "@rnbase-ui/react/form";
import { PortalHost } from "@rnbase-ui/react/host";

describe("<Autocomplete.Root />", () => {
  describe("prop: value", () => {
    it.each([{ mode: "none" }, { mode: "list" }, { mode: "inline" }, { mode: "both" }] as const)(
      'delivers a burst of controlled input without exceeding the update depth (mode="$mode")',
      async ({ mode }) => {
        const handleValueChange = jest.fn();
        function Controlled() {
          const [value, setValue] = React.useState("");
          return (
            <Autocomplete.Root
              mode={mode}
              value={value}
              onValueChange={(nextValue) => {
                handleValueChange(nextValue);
                setValue(nextValue);
              }}
            >
              <Autocomplete.Input />
            </Autocomplete.Root>
          );
        }

        await render(<Controlled />);
        const input = screen.getByRole("combobox");
        const expected = Array.from({ length: 120 }, (_, index) => "x".repeat(index + 1));
        const errors = jest.spyOn(console, "error");
        const reactGlobals = globalThis as typeof globalThis & {
          IS_REACT_ACT_ENVIRONMENT?: boolean;
        };
        const previous = reactGlobals.IS_REACT_ACT_ENVIRONMENT;
        // Deliver the native event burst without an act scope around each update.
        reactGlobals.IS_REACT_ACT_ENVIRONMENT = false;
        try {
          expected.forEach((text, index) => {
            input.props.onChange({ nativeEvent: { text, eventCount: index + 1 } });
          });
          await waitFor(() => expect(input).toHaveDisplayValue(expected[expected.length - 1]));
        } finally {
          reactGlobals.IS_REACT_ACT_ENVIRONMENT = previous;
        }

        expect(errors).not.toHaveBeenCalled();
        expect(handleValueChange.mock.calls.map(([value]) => value)).toEqual(expected);
      },
    );
  });

  it("exposes the orientation attribute rendered by Separator", async () => {
    await render(<Autocomplete.Separator orientation="vertical" testID="separator" />);
    const separator = screen.getByTestId("separator");
    expect(separator).toHaveProp("role", "presentation");
    expect(separator).toHaveProp(AutocompleteSeparatorDataAttributes.orientation, "vertical");
  });

  it("autohighlights suggestions and uses the native keyboard submit event to select", async () => {
    const highlighted = jest.fn();
    const changed = jest.fn();
    const pressed = jest.fn();
    const user = userEvent.setup();
    await render(
      <PortalHost>
        <Autocomplete.Root
          items={["Alpha", "Alpine", "Beta"]}
          autoHighlight
          onItemHighlighted={highlighted}
          onValueChange={changed}
        >
          <Autocomplete.Input accessibilityLabel="Search" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List testID="suggestions">
                  {(item) => (
                    <Autocomplete.Item key={item} value={item} onClick={pressed}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
                <Autocomplete.Empty>No suggestions</Autocomplete.Empty>
                <Autocomplete.Status>Search suggestions</Autocomplete.Status>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>
      </PortalHost>,
    );

    const input = screen.getByRole("combobox", { name: "Search" });
    await user.type(input, "al", { skipBlur: true });
    expect(highlighted.mock.lastCall?.[0]).toBe("Alpha");
    const alpha = screen.getByRole("option", { name: "Alpha" });
    expect(alpha).toHaveProp("data-highlighted", "");
    expect(input).toHaveProp("aria-activedescendant", alpha.props.nativeID);
    expect(screen.getByText("Search suggestions").parent).toHaveProp(
      "accessibilityLiveRegion",
      "polite",
    );
    await user.type(input, "", { skipPress: true, skipBlur: true, submitEditing: true });
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(changed.mock.lastCall).toEqual([
      "Alpha",
      expect.objectContaining({ reason: "item-press" }),
    ]);
    expect(input).toHaveDisplayValue("Alpha");
    await waitFor(() => expect(screen.queryByTestId("suggestions")).toBeNull());
  });

  it("lets callbacks cancel native changes and keeps a controlled query on rerender", async () => {
    const change = jest.fn((_value: string, details: Autocomplete.Root.ChangeEventDetails) => {
      details.cancel();
    });
    const user = userEvent.setup();
    function Example({ value }: { value?: string }) {
      return (
        <Autocomplete.Root
          items={["Apple", "Pear"]}
          defaultValue={value === undefined ? "P" : undefined}
          value={value}
          onValueChange={change}
          defaultOpen
        >
          <Autocomplete.Input accessibilityLabel="Search" />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>
      );
    }
    const result = await render(<Example />);
    const input = screen.getByRole("combobox", { name: "Search" });
    await user.press(screen.getByRole("option", { name: "Pear" }));
    expect(change.mock.lastCall).toEqual([
      "Pear",
      expect.objectContaining({ reason: "item-press", isCanceled: true }),
    ]);
    expect(input).toHaveDisplayValue("P");
    expect(input).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));

    await result.rerender(<Example key="controlled" value="A" />);
    const controlledInput = screen.getByRole("combobox", { name: "Search" });
    await user.type(controlledInput, "p", { skipBlur: true });
    expect(change.mock.lastCall?.[1].reason).toBe("input-change");
    expect(controlledInput).toHaveDisplayValue("A");
    await result.rerender(<Example key="controlled" value="Pe" />);
    expect(controlledInput).toHaveDisplayValue("Pe");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option", { name: "Pear" })).toBeOnTheScreen();
  });

  it("submits the committed suggestion to the named native form", async () => {
    const submit = jest.fn();
    await render(
      <Form onFormSubmit={submit}>
        <Autocomplete.Root name="fruit" items={["Apple", "Pear"]} defaultOpen submitOnItemClick>
          <Autocomplete.Input />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
        </Autocomplete.Root>
      </Form>,
    );
    await userEvent.setup().press(screen.getByRole("option", { name: "Pear" }));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit.mock.lastCall?.[0]).toEqual({ fruit: "Pear" });
  });
});
