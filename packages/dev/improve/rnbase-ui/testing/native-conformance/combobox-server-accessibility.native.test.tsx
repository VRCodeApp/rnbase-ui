import * as React from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { render, screen } from "@testing-library/react-native";
import { Combobox } from "@rnbase-ui/react/combobox";

describe("<Combobox.Root /> › server-side rendering", () => {
  it("does not link Combobox.Label to trigger before hydration", async () => {
    type ServerProps = { nativeID?: string; accessibilityLabelledBy?: string | string[] };
    const label = jest.fn((_props: ServerProps) => <>Food</>);
    const trigger = jest.fn((_props: ServerProps) => <>Open</>);
    expect(
      renderToStaticMarkup(
        <Combobox.Root inline>
          <Combobox.Label testID="label" render={label}>
            Food
          </Combobox.Label>
          <Combobox.Trigger testID="trigger" render={trigger}>
            Open
          </Combobox.Trigger>
          <Combobox.Input testID="input" render={() => <React.Fragment />} />
        </Combobox.Root>,
      ),
    ).toBe("FoodOpen");
    expect(label).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveBeenCalledTimes(1);
    const labelProps = label.mock.calls[0][0];
    const triggerProps = trigger.mock.calls[0][0];
    expect(labelProps.nativeID).toEqual(expect.stringMatching(/\S/));
    expect(triggerProps.nativeID).toEqual(expect.stringMatching(/\S/));
    expect(triggerProps.nativeID).not.toBe(labelProps.nativeID);
    expect(triggerProps.accessibilityLabelledBy).toBeUndefined();

    await render(
      <Combobox.Root>
        <Combobox.Label testID="label">Food</Combobox.Label>
        <Combobox.Trigger testID="trigger">Open</Combobox.Trigger>
      </Combobox.Root>,
    );
    const mountedLabel = screen.getByTestId("label");
    expect(mountedLabel.props.nativeID).toEqual(expect.stringMatching(/\S/));
    expect(screen.getByTestId("trigger")).toHaveProp("accessibilityLabelledBy", [
      mountedLabel.props.nativeID,
    ]);
  });

  it("sets combobox aria attributes on the input", async () => {
    const nativeProps = {
      role: "combobox",
      accessibilityState: expect.objectContaining({ expanded: false }),
      "aria-autocomplete": "list",
      "aria-haspopup": "listbox",
    };
    const input = jest.fn(() => <>input</>);
    expect(
      renderToStaticMarkup(
        <Combobox.Root>
          <Combobox.Input testID="input" render={input} />
          <Combobox.Portal>
            <Combobox.Positioner />
          </Combobox.Portal>
        </Combobox.Root>,
      ),
    ).toBe("input");
    expect(input).toHaveBeenCalledTimes(1);
    expect(input).toHaveBeenCalledWith(expect.objectContaining(nativeProps), expect.any(Object));

    await render(
      <Combobox.Root>
        <Combobox.Input testID="input" />
        <Combobox.Portal>
          <Combobox.Positioner />
        </Combobox.Portal>
      </Combobox.Root>,
    );
    expect(screen.getByRole("combobox")).toBe(screen.getByTestId("input"));
    expect(screen.getByTestId("input").props).toMatchObject(nativeProps);
  });

  it("sets combobox aria attributes on the trigger when input is inside popup", async () => {
    const nativeProps = {
      role: "combobox",
      accessibilityState: expect.objectContaining({ expanded: false }),
      "aria-haspopup": "dialog",
    };
    const trigger = jest.fn(() => <>trigger</>);
    expect(
      renderToStaticMarkup(
        <Combobox.Root>
          <Combobox.Trigger testID="trigger" render={trigger} />
          <Combobox.Portal>
            <Combobox.Positioner />
          </Combobox.Portal>
        </Combobox.Root>,
      ),
    ).toBe("trigger");
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(trigger).toHaveBeenCalledWith(expect.objectContaining(nativeProps), expect.any(Object));

    await render(
      <Combobox.Root>
        <Combobox.Trigger testID="trigger" />
        <Combobox.Portal>
          <Combobox.Positioner />
        </Combobox.Portal>
      </Combobox.Root>,
    );
    expect(screen.getByRole("combobox")).toBe(screen.getByTestId("trigger"));
    expect(screen.getByTestId("trigger").props).toMatchObject(nativeProps);
    expect(screen.getByTestId("trigger")).not.toHaveProp("aria-autocomplete", "list");
  });
});

describe("Combobox.createItems › integration", () => {
  it("resolves a server-rendered defaultValue label from the external window", async () => {
    type Person = { id: string; name: string };
    const items = Combobox.createItems([] as Person[], {
      getValue: (person) => person.id,
      getLabel: (person) => person.name,
    });
    const people = [{ id: "user-1", name: "Alice" }];
    function field(results: Person[], server = false) {
      return (
        <Combobox.Root items={items} filteredItems={results} defaultValue="user-1">
          <Combobox.Input
            testID="input"
            render={server ? ({ value }) => <>{value}</> : undefined}
          />
        </Combobox.Root>
      );
    }

    expect(renderToString(field(people, true))).toBe("Alice");
    expect(renderToString(field([], true))).toBe("user-1");
    await render(field(people));
    expect(screen.getByTestId("input")).toHaveDisplayValue("Alice");
  });
});
