import * as React from "react";
import { Pressable, Text } from "react-native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { CheckboxGroup } from "@rnbase-ui/react/checkbox-group";
import { Field } from "@rnbase-ui/react/field";
import { Switch } from "@rnbase-ui/react/switch";

type Host = ReturnType<typeof screen.getByTestId>;

function expectAssociated(control: Host, label: Host, name: string) {
  expect(label.props.nativeID).toEqual(expect.any(String));
  expect(control).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
  expect(control).toHaveAccessibleName(name);
}

function checkboxRender(nativeButton: boolean) {
  return nativeButton ? <Pressable /> : undefined;
}

describe("<Checkbox.Root />", () => {
  describe("id", () => {
    function Example({
      checkboxId,
      checkboxKey,
      nativeButton,
    }: {
      checkboxId?: string;
      checkboxKey?: string;
      nativeButton: boolean;
    }) {
      return (
        <Field.Root>
          <Field.Label testID="label">Label</Field.Label>
          <Checkbox.Root
            key={checkboxKey}
            id={checkboxId}
            nativeButton={nativeButton}
            render={checkboxRender(nativeButton)}
          />
        </Field.Root>
      );
    }

    async function verifyHandoff(nativeButton: boolean, keyed: boolean) {
      const { rerender } = await render(
        <Example
          checkboxKey={keyed ? "explicit" : undefined}
          checkboxId="explicit"
          nativeButton={nativeButton}
        />,
      );
      const label = screen.getByTestId("label");
      expect(screen.getByRole("checkbox")).toHaveProp("nativeID", "explicit");
      expectAssociated(screen.getByRole("checkbox"), label, "Label");

      await rerender(
        <Example checkboxKey={keyed ? "generated" : undefined} nativeButton={nativeButton} />,
      );
      const checkbox = screen.getByRole("checkbox");
      expect(checkbox.props.nativeID).toEqual(expect.stringMatching(/\S/));
      expect(checkbox).not.toHaveProp("nativeID", "explicit");
      expectAssociated(checkbox, label, "Label");
      await userEvent.setup().press(label);
      expect(checkbox).toBeChecked();
    }

    it.each([false, true])(
      "drops an explicit id when the prop is removed (nativeButton=%s)",
      async (nativeButton) => {
        await verifyHandoff(nativeButton, false);
      },
    );

    it.each([false, true])(
      "does not reuse an unmounted Checkbox id for a keyed id-less Checkbox (nativeButton=%s)",
      async (nativeButton) => {
        await verifyHandoff(nativeButton, true);
      },
    );
  });

  describe("with native <label>", () => {
    it("falls back to the Field control id when id is empty", async () => {
      await render(
        <Field.Root>
          <Field.Label testID="label">Label</Field.Label>
          <Checkbox.Root id="" />
        </Field.Root>,
      );
      const checkbox = screen.getByRole("checkbox");
      const label = screen.getByTestId("label");
      expect(checkbox.props.nativeID).toEqual(expect.stringMatching(/\S/));
      expectAssociated(checkbox, label, "Label");
      await userEvent.setup().press(label);
      expect(checkbox).toBeChecked();
    });
  });

  it("should change state when clicking the checkbox if it has a wrapping label", async () => {
    const change = jest.fn();
    await render(
      <Text>
        <Checkbox.Root onCheckedChange={change} />
        Toggle
      </Text>,
    );
    const checkbox = screen.getByRole("checkbox");
    const user = userEvent.setup();
    expect(checkbox).not.toBeChecked();
    await user.press(checkbox);
    expect(checkbox).toBeChecked();
    await user.press(checkbox);
    expect(checkbox).not.toBeChecked();
    expect(change.mock.calls.map(([checked]) => checked)).toEqual([true, false]);
  });

  it.each(["", " ", "\n\t "])("ignores a blank `aria-label` (%j)", async (label) => {
    const { rerender } = await render(
      <Field.Root>
        <Field.Label>Field label</Field.Label>
        <Checkbox.Root aria-label={label} />
      </Field.Root>,
    );
    expect(screen.getByRole("checkbox")).toHaveAccessibleName("Field label");
    expect(screen.getByRole("checkbox")).toHaveProp("accessibilityLabel", "Field label");
    await rerender(
      <Field.Root>
        <Field.Label>Field label</Field.Label>
        <Checkbox.Root render={<Pressable aria-label={label} />} />
      </Field.Root>,
    );
    expect(screen.getByRole("checkbox")).toHaveProp("accessibilityLabel", "Field label");
  });

  describe.each(["native", "Field.Label"])("dynamic %s label", (labelType) => {
    function Example({ ariaLabel, showLabel = true }: { ariaLabel?: string; showLabel?: boolean }) {
      return (
        <Field.Root>
          {showLabel && (
            <Field.Label render={labelType === "native" ? <Pressable /> : undefined}>
              Associated label
            </Field.Label>
          )}
          <Checkbox.Root id="dynamic-label" aria-label={ariaLabel} />
        </Field.Root>
      );
    }

    it("updates the accessible name when `aria-label` is added, cleared, or removed", async () => {
      const { rerender } = await render(<Example />);
      const checkbox = screen.getByRole("checkbox");
      expect(checkbox).toHaveAccessibleName("Associated label");
      await rerender(<Example ariaLabel="Custom name" />);
      expect(checkbox).toHaveAccessibleName("Custom name");
      await rerender(<Example ariaLabel={" \n\t "} />);
      expect(checkbox).toHaveAccessibleName("Associated label");
      expect(checkbox).toHaveProp("accessibilityLabel", "Associated label");
      await rerender(<Example ariaLabel="Custom name" />);
      expect(checkbox).toHaveAccessibleName("Custom name");
      await rerender(<Example />);
      expect(checkbox).toHaveAccessibleName("Associated label");
    });

    it("updates the accessible name when the associated label mounts and unmounts", async () => {
      const { rerender } = await render(<Example showLabel={false} />);
      const checkbox = screen.getByRole("checkbox");
      expect(checkbox).not.toHaveAccessibleName();
      await rerender(<Example />);
      expect(checkbox).toHaveAccessibleName("Associated label");
      await rerender(<Example showLabel={false} />);
      expect(checkbox).not.toHaveAccessibleName();
      expect(checkbox).not.toHaveProp("accessibilityLabelledBy");
      await rerender(<Example showLabel={false} ariaLabel="Custom name" />);
      expect(checkbox).toHaveAccessibleName("Custom name");
      await rerender(<Example ariaLabel="Custom name" />);
      expect(checkbox).toHaveAccessibleName("Custom name");
      await rerender(<Example showLabel={false} ariaLabel="Custom name" />);
      expect(checkbox).toHaveAccessibleName("Custom name");
      await rerender(<Example />);
      expect(checkbox).toHaveAccessibleName("Associated label");
    });
  });
});

function choiceCases(
  Control: typeof Checkbox.Root | typeof Switch.Root,
  role: "checkbox" | "switch",
  nativeId: string,
) {
  const control = () => screen.getByRole(role);
  const label = () => screen.getByTestId("label");
  return {
    nativeButtonId: async () => {
      const rootRef = React.createRef<React.ComponentRef<typeof Control>>();
      const inputRef = React.createRef<React.ComponentRef<typeof Control>>();
      const change = jest.fn();
      await render(
        <Field.Root>
          <Field.Label testID="label">Toggle</Field.Label>
          <Control
            id={nativeId}
            nativeButton
            ref={rootRef}
            inputRef={inputRef}
            render={<Pressable />}
            onCheckedChange={change}
          />
        </Field.Root>,
      );
      expect(rootRef.current).not.toBeNull();
      expect(inputRef.current).toBe(rootRef.current);
      expect(control()).toHaveProp("nativeID", nativeId);
      expectAssociated(control(), label(), "Toggle");
      expect(control()).not.toBeChecked();
      await userEvent.setup().press(label());
      expect(control()).toBeChecked();
      expect(change).toHaveBeenCalledTimes(1);
    },
    wrappingFieldLabel: async () => {
      await render(
        <Field.Root>
          <Field.Label testID="label">
            <Control />
            OK
          </Field.Label>
        </Field.Root>,
      );
      expectAssociated(control(), label(), "OK");
      expect(control()).not.toBeChecked();
      await userEvent.setup().press(label());
      expect(control()).toBeChecked();
    },
  };
}

describe("<Checkbox.Root />", () => {
  const Control = Checkbox.Root;
  const role = "checkbox" as const;
  const nativeId = "myCheckbox";
  const cases = choiceCases(Control, role, nativeId);
  const control = () => screen.getByRole(role);
  const label = () => screen.getByTestId("label");

  it("prefers `aria-label` over an associated label", async () => {
    const name = "notes.txt";
    await render(
      <Field.Root>
        <Field.Label>Associated label</Field.Label>
        <Control aria-label={name} />
      </Field.Root>,
    );
    expect(control()).toHaveAccessibleName(name);
    expect(control()).not.toHaveProp("accessibilityLabelledBy");
  });
  it("prefers a render element's `aria-label` over an associated label", async () => {
    const name = "notes.txt";
    await render(
      <Field.Root>
        <Field.Label>Associated label</Field.Label>
        <Control render={<Pressable aria-label={name} />} />
      </Field.Root>,
    );
    expect(control()).toHaveAccessibleName(name);
    expect(control()).not.toHaveProp("accessibilityLabelledBy");
  });
  it("sets `aria-labelledby` from a sibling label associated with the hidden input", async () => {
    await render(
      <Field.Root>
        <Field.Label testID="label">Label</Field.Label>
        <Control id={`${role}-input`} />
      </Field.Root>,
    );
    expectAssociated(control(), label(), "Label");
  });
  it("updates fallback `aria-labelledby` when the hidden input id changes", async () => {
    const tree = (second: boolean) => (
      <Field.Root>
        <Field.Label key={second ? "second" : "first"} testID="label">
          {second ? "Label B" : "Label A"}
        </Field.Label>
        <Control id={`${role}-input-${second ? "b" : "a"}`} />
      </Field.Root>
    );
    const { rerender } = await render(tree(false));
    const first = label().props.nativeID;
    expectAssociated(control(), label(), "Label A");
    await rerender(tree(true));
    expect(control()).toHaveProp("nativeID", `${role}-input-b`);
    expect(label().props.nativeID).not.toBe(first);
    expectAssociated(control(), label(), "Label B");
  });

  describe("with native <label>", () => {
    it(
      "should associate `id` with the native button when `nativeButton=true`",
      cases.nativeButtonId,
    );
  });
  describe("Field", () => {
    describe("Field.Label", () => {
      describe("implicit association", () => {
        it("sets `for` on the label", cases.wrappingFieldLabel);
      });
      describe("explicit association", () => {
        it("when label and checkbox are siblings", async () => {
          await render(
            <Field.Root>
              <Field.Label testID="label">Label</Field.Label>
              <Control />
            </Field.Root>,
          );
          expectAssociated(control(), label(), "Label");
          expect(control()).not.toBeChecked();
          await userEvent.setup().press(label());
          expect(control()).toBeChecked();
        });
      });
    });

    it("Field.Description", async () => {
      await render(
        <Field.Root>
          <Checkbox.Root aria-describedby="external-description" />
          <Field.Description testID="description">Details</Field.Description>
        </Field.Root>,
      );
      expect(control()).toHaveProp(
        "aria-describedby",
        `external-description ${screen.getByTestId("description").props.nativeID}`,
      );
      expect(control()).toHaveProp("accessibilityHint", "Details");
    });
  });
});

describe("<Switch.Root />", () => {
  const Control = Switch.Root;
  const role = "switch" as const;
  const nativeId = "mySwitch";
  const cases = choiceCases(Control, role, nativeId);
  const control = () => screen.getByRole(role);
  const label = () => screen.getByTestId("label");

  describe("extra props", () => {
    it("prefers `aria-label` over an associated label", async () => {
      const name = "Bluetooth";
      await render(
        <Field.Root>
          <Field.Label>Associated label</Field.Label>
          <Control aria-label={name} />
        </Field.Root>,
      );
      expect(control()).toHaveAccessibleName(name);
      expect(control()).not.toHaveProp("accessibilityLabelledBy");
    });
    it("prefers a render element's `aria-label` over an associated label", async () => {
      const name = "Bluetooth";
      await render(
        <Field.Root>
          <Field.Label>Associated label</Field.Label>
          <Control render={<Pressable aria-label={name} />} />
        </Field.Root>,
      );
      expect(control()).toHaveAccessibleName(name);
      expect(control()).not.toHaveProp("accessibilityLabelledBy");
    });
    it("sets `aria-labelledby` from a sibling label associated with the hidden input", async () => {
      await render(
        <Field.Root>
          <Field.Label testID="label">Label</Field.Label>
          <Control id={`${role}-input`} />
        </Field.Root>,
      );
      expectAssociated(control(), label(), "Label");
    });
    it("updates fallback `aria-labelledby` when the hidden input id changes", async () => {
      const tree = (second: boolean) => (
        <Field.Root>
          <Field.Label key={second ? "second" : "first"} testID="label">
            {second ? "Label B" : "Label A"}
          </Field.Label>
          <Control id={`${role}-input-${second ? "b" : "a"}`} />
        </Field.Root>
      );
      const { rerender } = await render(tree(false));
      const first = label().props.nativeID;
      expectAssociated(control(), label(), "Label A");
      await rerender(tree(true));
      expect(control()).toHaveProp("nativeID", `${role}-input-b`);
      expect(label().props.nativeID).not.toBe(first);
      expectAssociated(control(), label(), "Label B");
    });
  });
  describe("with native <label>", () => {
    it(
      "should associate `id` with the native button when `nativeButton=true`",
      cases.nativeButtonId,
    );
  });
  describe("Field", () => {
    describe("Field.Label", () => {
      describe("implicit", () => {
        it("sets `for` on the label", cases.wrappingFieldLabel);
      });
      describe("explicit association", () => {
        it("when the label is sibling to the switch", async () => {
          await render(
            <Field.Root>
              <Field.Label testID="label">Label</Field.Label>
              <Control />
            </Field.Root>,
          );
          expectAssociated(control(), label(), "Label");
          expect(control()).not.toBeChecked();
          await userEvent.setup().press(label());
          expect(control()).toBeChecked();
        });

        it("when rendering a non-native button", async () => {
          await render(
            <Field.Root>
              <Field.Label testID="label">OK</Field.Label>
              <Switch.Root nativeButton={false} render={<Pressable />} />
            </Field.Root>,
          );
          expectAssociated(control(), label(), "OK");
        });
        it("when rendering a non-native label", async () => {
          const change = jest.fn();
          await render(
            <Field.Root>
              <Field.Label testID="label" nativeLabel={false} render={<Pressable />}>
                <Switch.Root onCheckedChange={change} />
              </Field.Label>
            </Field.Root>,
          );
          expect(label().props.nativeID).toEqual(expect.stringMatching(/\S/));
          expect(label()).not.toHaveProp("for");
          expect(label()).not.toHaveProp("htmlFor");
          expect(control()).toHaveProp("accessibilityLabelledBy", [label().props.nativeID]);
          expect(control()).not.toBeChecked();
          const user = userEvent.setup();
          await user.press(label());
          expect(control()).not.toBeChecked();
          expect(change).not.toHaveBeenCalled();
          await user.press(control());
          expect(control()).toBeChecked();
          expect(change).toHaveBeenCalledTimes(1);
        });
      });
    });
  });
});

describe("<CheckboxGroup />", () => {
  describe("Field.Label", () => {
    function SharedField({
      nativeButton,
      allValues,
    }: {
      nativeButton: boolean;
      allValues?: string[];
    }) {
      const props = { nativeButton, render: checkboxRender(nativeButton) };
      return (
        <Field.Root name="apples">
          <Field.Label testID="label">Apples</Field.Label>
          <CheckboxGroup allValues={allValues} testID="group">
            {allValues && <Checkbox.Root parent testID="parent" {...props} />}
            <Checkbox.Root testID="fuji" value="fuji" {...props} />
            <Checkbox.Root testID="gala" value="gala" {...props} />
          </CheckboxGroup>
        </Field.Root>
      );
    }

    function verifyDistinctControls(expected: number) {
      const ids = screen.getAllByRole("checkbox").map((control) => control.props.nativeID);
      expect(ids).toHaveLength(expected);
      expect(ids).toEqual(Array.from({ length: expected }, () => expect.stringMatching(/\S/)));
      expect(new Set([screen.getByTestId("label").props.nativeID, ...ids]).size).toBe(expected + 1);
    }

    it.each([false, true])(
      "keeps checkbox ids unique when the group shares one Field.Root (nativeButton=%s)",
      async (nativeButton) => {
        await render(<SharedField nativeButton={nativeButton} allValues={["fuji", "gala"]} />);
        verifyDistinctControls(3);
        expect(screen.getByTestId("parent").props["aria-controls"].split(" ")).toEqual([
          screen.getByTestId("fuji").props.nativeID,
          screen.getByTestId("gala").props.nativeID,
        ]);
      },
    );

    it.each([false, true])(
      "keeps ids unique without allValues in a shared Field.Root (nativeButton=%s)",
      async (nativeButton) => {
        await render(<SharedField nativeButton={nativeButton} />);
        verifyDistinctControls(2);
      },
    );

    it("labels the group rather than pointing Field.Label at one checkbox inside it", async () => {
      await render(<SharedField nativeButton={false} allValues={["fuji", "gala"]} />);
      const group = screen.getByTestId("group");
      expect(group).toHaveProp("role", "group");
      expectAssociated(group, screen.getByTestId("label"), "Apples");
      await userEvent.setup().press(screen.getByTestId("label"));
      for (const checkbox of screen.getAllByRole("checkbox")) expect(checkbox).not.toBeChecked();
    });

    it("gives each checkbox in a shared Field.Root its own accessible name", async () => {
      await render(
        <Field.Root name="apples">
          <CheckboxGroup allValues={["fuji", "gala"]}>
            {[
              ["All", "parent"],
              ["Fuji", "fuji"],
              ["Gala", "gala"],
            ].map(([name, value]) => (
              <Field.Item key={value}>
                <Field.Label testID={`${value}-label`}>{name}</Field.Label>
                <Checkbox.Root
                  parent={value === "parent"}
                  value={value === "parent" ? undefined : value}
                  testID={value}
                />
              </Field.Item>
            ))}
          </CheckboxGroup>
        </Field.Root>,
      );
      for (const [name, id] of [
        ["All", "parent"],
        ["Fuji", "fuji"],
        ["Gala", "gala"],
      ]) {
        expectAssociated(screen.getByTestId(id), screen.getByTestId(`${id}-label`), name);
      }
    });

    it.each([
      { nativeButton: false, parent: false },
      { nativeButton: true, parent: false },
      { nativeButton: false, parent: true },
      { nativeButton: true, parent: true },
    ])(
      "associates Field.Label with a grouped Checkbox during SSR (nativeButton=$nativeButton, parent=$parent)",
      async ({ nativeButton, parent }) => {
        await render(
          <Field.Root name="apple">
            <CheckboxGroup allValues={["fuji"]}>
              <Field.Item>
                <Field.Label testID="label">Fuji</Field.Label>
                <Checkbox.Root
                  parent={parent}
                  value={parent ? undefined : "fuji"}
                  nativeButton={nativeButton}
                  render={checkboxRender(nativeButton)}
                />
              </Field.Item>
            </CheckboxGroup>
          </Field.Root>,
        );
        const checkbox = screen.getByRole("checkbox");
        expect(checkbox.props.nativeID).toEqual(expect.stringMatching(/\S/));
        expectAssociated(checkbox, screen.getByTestId("label"), "Fuji");
      },
    );

    it.each([false, true])(
      "points parent aria-controls at the children once they register (nativeButton=%s)",
      async (nativeButton) => {
        const props = { nativeButton, render: checkboxRender(nativeButton) };
        const tree = (mounted: boolean) => (
          <Field.Root name="apple">
            <CheckboxGroup allValues={["fuji"]}>
              <Field.Item>
                <Field.Label testID="parent-label">All</Field.Label>
                <Checkbox.Root parent testID="parent" {...props} />
              </Field.Item>
              {mounted && (
                <Field.Item>
                  <Field.Label testID="fuji-label">Fuji</Field.Label>
                  <Checkbox.Root value="fuji" testID="fuji" {...props} />
                </Field.Item>
              )}
            </CheckboxGroup>
          </Field.Root>
        );
        const { rerender } = await render(tree(false));
        const parent = screen.getByTestId("parent");
        expectAssociated(parent, screen.getByTestId("parent-label"), "All");
        expect(parent).not.toHaveProp("aria-controls");
        await rerender(tree(true));
        const fuji = screen.getByTestId("fuji");
        expectAssociated(parent, screen.getByTestId("parent-label"), "All");
        expectAssociated(fuji, screen.getByTestId("fuji-label"), "Fuji");
        expect(parent).toHaveProp("aria-controls", fuji.props.nativeID);
        await rerender(tree(false));
        expect(parent).not.toHaveProp("aria-controls");
      },
    );

    it("registers a generated child ID through a composed native render callback", async () => {
      function CustomControl({ hostProps }: { hostProps: React.ComponentProps<typeof Pressable> }) {
        return <Pressable {...hostProps} />;
      }
      await render(
        <CheckboxGroup allValues={["apple", "pear"]}>
          <Checkbox.Root parent testID="parent" />
          <Checkbox.Root
            value="apple"
            testID="apple"
            render={(props) => <CustomControl hostProps={props} />}
          />
          <Checkbox.Root value="pear" testID="pear" />
        </CheckboxGroup>,
      );
      const apple = screen.getByTestId("apple").props.nativeID;
      const pear = screen.getByTestId("pear").props.nativeID;
      expect(apple).toEqual(expect.stringMatching(/\S/));
      expect(pear).toEqual(expect.stringMatching(/\S/));
      expect(apple).not.toBe(pear);
      expect(screen.getByTestId("parent")).toHaveProp("aria-controls", `${apple} ${pear}`);
    });

    it("implicit association", async () => {
      const change = jest.fn();
      await render(
        <Field.Root name="apple">
          <CheckboxGroup defaultValue={["fuji-apple", "gala-apple"]}>
            {[
              ["Fuji", "fuji-apple"],
              ["Gala", "gala-apple"],
              ["Granny Smith", "granny-smith-apple"],
            ].map(([name, value]) => (
              <Field.Item key={value}>
                <Field.Label testID={value}>
                  <Checkbox.Root
                    value={value}
                    onCheckedChange={value === "granny-smith-apple" ? change : undefined}
                  />
                  {name}
                </Field.Label>
              </Field.Item>
            ))}
          </CheckboxGroup>
        </Field.Root>,
      );
      const checkboxes = screen.getAllByRole("checkbox");
      for (const [index, [name, id]] of [
        ["Fuji", "fuji-apple"],
        ["Gala", "gala-apple"],
        ["Granny Smith", "granny-smith-apple"],
      ].entries()) {
        expectAssociated(checkboxes[index], screen.getByTestId(id), name);
      }
      expect(checkboxes[0]).toBeChecked();
      expect(checkboxes[1]).toBeChecked();
      expect(checkboxes[2]).not.toBeChecked();
      await userEvent.setup().press(screen.getByTestId("granny-smith-apple"));
      expect(change).toHaveBeenCalledTimes(1);
      expect(checkboxes[2]).toBeChecked();
    });

    it("explicit association", async () => {
      const change = jest.fn();
      await render(
        <Field.Root name="apple">
          <CheckboxGroup defaultValue={["fuji-apple", "gala-apple"]}>
            {[
              ["Fuji", "fuji-apple", "A fuji apple is the round, edible fruit of an apple tree"],
              ["Gala", "gala-apple", "A gala apple is the round, edible fruit of an apple tree"],
            ].map(([name, value, description]) => (
              <Field.Item key={value}>
                <Checkbox.Root
                  value={value}
                  onCheckedChange={value === "gala-apple" ? change : undefined}
                  testID={value}
                />
                <Field.Label testID={`${value}-label`}>{name}</Field.Label>
                <Field.Description testID={`${value}-description`}>{description}</Field.Description>
              </Field.Item>
            ))}
          </CheckboxGroup>
        </Field.Root>,
      );
      for (const [name, id] of [
        ["Fuji", "fuji-apple"],
        ["Gala", "gala-apple"],
      ]) {
        const control = screen.getByTestId(id);
        expectAssociated(control, screen.getByTestId(`${id}-label`), name);
        expect(control).toHaveProp(
          "aria-describedby",
          screen.getByTestId(`${id}-description`).props.nativeID,
        );
      }
      await userEvent.setup().press(screen.getByTestId("gala-apple-label"));
      expect(change).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("gala-apple")).not.toBeChecked();
    });
  });
});

describe("useCheckboxGroupParent", () => {
  it.each([false, true])(
    "keeps a rendered child id in aria-controls (nativeButton=%s)",
    async (nativeButton) => {
      await render(
        <CheckboxGroup allValues={["a"]}>
          <Checkbox.Root
            parent
            testID="parent"
            nativeButton={nativeButton}
            render={checkboxRender(nativeButton)}
          />
          <Checkbox.Root
            value="a"
            testID="a"
            nativeButton={nativeButton}
            render={<Pressable id="rendered" />}
          />
        </CheckboxGroup>,
      );
      expect(screen.getByTestId("a")).toHaveProp("nativeID", "rendered");
      expect(screen.getByTestId("parent")).toHaveProp("aria-controls", "rendered");
    },
  );

  it("references the exposed child rather than its custom-id input without nativeButton", async () => {
    await render(
      <CheckboxGroup allValues={["a"]}>
        <Checkbox.Root parent testID="parent" />
        <Checkbox.Root id="custom" value="a" testID="a" />
      </CheckboxGroup>,
    );
    const child = screen.getByTestId("a");
    expect(child).toHaveProp("nativeID", "custom");
    expect(screen.getByTestId("parent")).toHaveProp("aria-controls", child.props.nativeID);
  });
});
