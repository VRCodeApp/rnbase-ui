import * as React from "react";
import { fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { registerSharedHelper } from "#shared-upstream";

registerSharedHelper(
  "src/menu/filter-root/MenuFilterRoot.test.tsx",
  "filterablePopupConformanceTests",
  { Menu },
  { nativeFile: "shared-filterable.native.test.tsx" },
);
registerSharedHelper(
  "src/select/filter-root/SelectFilterRoot.test.tsx",
  "filterablePopupConformanceTests",
  { Select },
  { nativeFile: "shared-filterable.native.test.tsx" },
);

const instances = [
  {
    name: "Menu",
    file: "src/menu/filter-root/MenuFilterRoot.test.tsx",
    renderFilter: (onItemClick: () => void) => (
      <Menu.FilterProvider>
        <Menu.Root>
          <Menu.Trigger testID="trigger">Letters</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Input accessibilityLabel="Filter" testID="filter" />
                <Menu.List>
                  <Menu.Item onClick={onItemClick}>Alpha</Menu.Item>
                </Menu.List>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menu.FilterProvider>
    ),
  },
  {
    name: "Select",
    file: "src/select/filter-root/SelectFilterRoot.test.tsx",
    renderFilter: (onItemClick: () => void) => (
      <Select.FilterProvider>
        <Select.Root onValueChange={onItemClick}>
          <Select.Trigger testID="trigger">Letters</Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Select.Input accessibilityLabel="Filter" testID="filter" />
                <Select.List>
                  <Select.Item value="alpha">Alpha</Select.Item>
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
      </Select.FilterProvider>
    ),
  },
];

for (const { name, file, renderFilter } of instances) {
  describe(`${file} › <${name}.FilterProvider><${name}.Root/></${name}.FilterProvider>`, () => {
    describe("filterable popup conformance", () => {
      async function enterUnmatchedQuery() {
        const submit = jest.fn();
        const activate = jest.fn();
        const user = userEvent.setup();
        await render(
          <Form onFormSubmit={submit}>
            <Field.Root name="title">
              <Field.Control defaultValue="draft" />
            </Field.Root>
            {renderFilter(activate)}
            <Button type="submit">Submit</Button>
          </Form>,
        );
        await user.press(screen.getByTestId("trigger"));
        const input = await screen.findByTestId("filter");
        expect(screen.getByText("Alpha")).toBeOnTheScreen();
        await user.type(input, "zz");
        await waitFor(() => expect(screen.queryByText("Alpha")).toBeNull());
        expect(input).toHaveDisplayValue("zz");
        return { activate, input, submit, user };
      }

      it("does not submit a surrounding form with Enter while nothing is highlighted", async () => {
        const { activate, input, submit, user } = await enterUnmatchedQuery();
        await fireEvent(input, "submitEditing", {
          nativeEvent: { text: "zz" },
          preventDefault() {},
          stopPropagation() {},
        });
        expect(activate).not.toHaveBeenCalled();
        expect(submit).not.toHaveBeenCalled();
        await user.press(screen.getByRole("button", { name: "Submit" }));
        expect(submit).toHaveBeenCalledTimes(1);
      });

      it('names the input "search" and leaves it out of a surrounding form', async () => {
        const { input, submit, user } = await enterUnmatchedQuery();
        expect(input).toHaveProp("name", "search");
        await user.press(screen.getByRole("button", { name: "Submit" }));
        expect(submit).toHaveBeenCalledTimes(1);
        expect(submit.mock.calls[0][0]).toEqual({ title: "draft" });
      });
    });
  });
}
