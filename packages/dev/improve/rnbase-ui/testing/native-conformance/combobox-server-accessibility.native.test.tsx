import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { render, screen } from "@testing-library/react-native";
import { Combobox } from "@rnbase-ui/react/combobox";

describe("<Combobox.Root /> › server-side rendering", () => {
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
