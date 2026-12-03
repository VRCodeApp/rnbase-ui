import * as React from "react";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { CheckboxGroup } from "@rnbase-ui/react/checkbox-group";
import { Form } from "@rnbase-ui/react/form";

function checkbox(name: string, checked: boolean | "mixed") {
  const host = screen.getByRole("checkbox", { name, checked });
  expect(host).toHaveProp("accessibilityState", expect.objectContaining({ checked }));
  return host;
}

describe("<Checkbox.Root />", () => {
  describe("prop: indeterminate", () => {
    it("sets the native input state when indeterminate", async () => {
      const state = jest.fn((_state: Checkbox.Root.State) => undefined);
      const change = jest.fn();
      const tree = (indeterminate: boolean) => (
        <Checkbox.Root
          aria-label="Option"
          indeterminate={indeterminate}
          onCheckedChange={change}
          style={state}
        />
      );
      const { rerender } = await render(tree(true));
      const host = checkbox("Option", "mixed");
      expect(state).toHaveBeenLastCalledWith(
        expect.objectContaining({ checked: false, indeterminate: true }),
      );

      await rerender(tree(false));
      expect(checkbox("Option", false)).toBe(host);
      expect(state).toHaveBeenLastCalledWith(
        expect.objectContaining({ checked: false, indeterminate: false }),
      );

      await rerender(tree(true));
      expect(checkbox("Option", "mixed")).toBe(host);
      expect(state).toHaveBeenLastCalledWith(
        expect.objectContaining({ checked: false, indeterminate: true }),
      );
      expect(change).not.toHaveBeenCalled();
    });

    it("keeps the native input state when checked changes while indeterminate remains", async () => {
      const change = jest.fn<void, [boolean]>();
      const submit = jest.fn<void, [Record<string, unknown>]>();

      function Example() {
        const [checked, setChecked] = React.useState(false);
        return (
          <Form onFormSubmit={submit}>
            <Checkbox.Root
              aria-label="Option"
              name="option"
              indeterminate
              checked={checked}
              onCheckedChange={(next) => {
                change(next);
                setChecked(next);
              }}
            />
            <Button type="submit">Submit</Button>
          </Form>
        );
      }

      await render(<Example />);
      const user = userEvent.setup();
      const host = checkbox("Option", "mixed");
      const submitButton = screen.getByRole("button", { name: "Submit" });
      await user.press(submitButton);
      expect(submit).toHaveBeenLastCalledWith({ option: false }, expect.anything());

      await user.press(host);
      expect(checkbox("Option", "mixed")).toBe(host);
      expect(change.mock.calls).toEqual([[true]]);
      await user.press(submitButton);
      expect(submit).toHaveBeenLastCalledWith({ option: true }, expect.anything());

      await user.press(host);
      expect(checkbox("Option", "mixed")).toBe(host);
      expect(change.mock.calls).toEqual([[true], [false]]);
      await user.press(submitButton);
      expect(submit).toHaveBeenLastCalledWith({ option: false }, expect.anything());
      expect(submit).toHaveBeenCalledTimes(3);
    });

    it("sets grouped parent native input state when manually indeterminate", async () => {
      const state = jest.fn((_state: Checkbox.Root.State) => undefined);
      const change = jest.fn<void, [string[]]>();
      const allValues = ["one"];

      function Example({ indeterminate }: { indeterminate: boolean }) {
        const [value, setValue] = React.useState<string[]>([]);
        return (
          <CheckboxGroup
            value={value}
            allValues={allValues}
            onValueChange={(next) => {
              change(next);
              setValue(next);
            }}
          >
            <Checkbox.Root parent aria-label="All" indeterminate={indeterminate} style={state} />
            <Checkbox.Root value="one" aria-label="One" />
          </CheckboxGroup>
        );
      }

      const { rerender } = await render(<Example indeterminate />);
      const parent = checkbox("All", "mixed");
      checkbox("One", false);
      expect(state).toHaveBeenLastCalledWith(
        expect.objectContaining({ checked: false, indeterminate: true }),
      );

      await userEvent.setup().press(parent);
      expect(checkbox("All", "mixed")).toBe(parent);
      checkbox("One", true);
      expect(change.mock.calls).toEqual([[["one"]]]);
      expect(state).toHaveBeenLastCalledWith(
        expect.objectContaining({ checked: true, indeterminate: true }),
      );

      await rerender(<Example indeterminate={false} />);
      expect(checkbox("All", true)).toBe(parent);
      checkbox("One", true);
      expect(state).toHaveBeenLastCalledWith(
        expect.objectContaining({ checked: true, indeterminate: false }),
      );
      expect(change).toHaveBeenCalledTimes(1);
    });
  });
});
