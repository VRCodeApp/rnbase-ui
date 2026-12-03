import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { CheckboxGroup } from "@rnbase-ui/react/checkbox-group";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";
import { Switch } from "@rnbase-ui/react/switch";

type Host = ReturnType<typeof screen.getByTestId>;

function choice(id = "choice") {
  return screen.getByTestId(id);
}

async function press(host: Host, source: string) {
  const nativeEvent = { source };
  await fireEvent.press(host, {
    nativeEvent,
    persist() {},
    preventDefault() {
      this.defaultPrevented = true;
    },
    defaultPrevented: false,
  });
  return expect.objectContaining(nativeEvent);
}

function expectAssociation(id?: string) {
  const control = choice();
  const label = screen.getByTestId("label");
  expect(control.props.nativeID).toEqual(id ?? expect.stringMatching(/\S/));
  expect(label).toHaveProp("nativeID", "choice-label");
  expect(control).toHaveProp("accessibilityLabelledBy", ["choice-label"]);
  expect(control).toHaveAccessibleName("Toggle");
  return { control, label };
}

async function wrappingLabel(Control: typeof Checkbox.Root | typeof Switch.Root) {
  const change = jest.fn();
  await render(
    <Field.Root>
      <Field.Label id="choice-label" testID="label" render={<Text />}>
        <Control render={<Pressable />} testID="choice" onCheckedChange={change} />
        Toggle
      </Field.Label>
    </Field.Root>,
  );
  const { control, label } = expectAssociation();
  expect(control.parent).toBe(label);
  expect(control).not.toBeChecked();
  const event = await press(label, "wrapping-label");
  expect(control).toBeChecked();
  expect(change).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenLastCalledWith(true, expect.objectContaining({ event, reason: "none" }));

  await userEvent.setup().press(control);
  expect(control).not.toBeChecked();
  expect(change).toHaveBeenCalledTimes(2);
}

async function siblingLabel(Control: typeof Checkbox.Root | typeof Switch.Root, id: string) {
  const change = jest.fn();
  await render(
    <Field.Root>
      <Field.Item>
        <Field.Label id="choice-label" testID="label" render={<Pressable />}>
          <Text>Toggle</Text>
        </Field.Label>
        <Control id={id} testID="choice" render={<Pressable />} onCheckedChange={change} />
      </Field.Item>
      <Field.Item>
        <Control id="other" testID="other" />
      </Field.Item>
    </Field.Root>,
  );
  const { control, label } = expectAssociation(id);
  expect(control.parent).toBe(label.parent);
  expect(control).not.toBeChecked();
  const event = await press(label, "sibling-label");
  expect(control).toBeChecked();
  expect(change).toHaveBeenCalledTimes(1);
  expect(change.mock.lastCall?.[1].event).toEqual(event);
  expect(choice("other")).not.toBeChecked();
  expect(choice("other")).not.toHaveProp("accessibilityLabelledBy");
}

describe("<Checkbox.Root />", () => {
  describe("with native <label>", () => {
    it("should toggle the checkbox when a wrapping <label> is clicked", () =>
      wrappingLabel(Checkbox.Root));

    it("should toggle the checkbox when a explicitly linked <label> is clicked", () =>
      siblingLabel(Checkbox.Root, "myCheckbox"));

    it("assigns an input id to a valueless child in a parent checkbox group", async () => {
      const inputRef = React.createRef<React.ComponentRef<typeof Checkbox.Root>>();
      const rootRef = React.createRef<React.ComponentRef<typeof Checkbox.Root>>();
      await render(
        <CheckboxGroup allValues={["one"]}>
          <Checkbox.Root testID="choice" ref={rootRef} inputRef={inputRef} />
        </CheckboxGroup>,
      );
      expect(choice().props.nativeID).toEqual(expect.stringMatching(/\S/));
      expect(screen.getAllByRole("checkbox")).toEqual([choice()]);
      expect(rootRef.current).toBeTruthy();
      expect(inputRef.current === rootRef.current).toBe(true);
    });
  });
});

describe("<Switch.Root />", () => {
  describe("with native <label>", () => {
    it("should toggle the switch when a wrapping <label> is clicked", () =>
      wrappingLabel(Switch.Root));

    it("should toggle the switch when a explicitly linked <label> is clicked", () =>
      siblingLabel(Switch.Root, "mySwitch"));
  });
});

describe("Native label actions", () => {
  it.each([
    ["checkbox", Checkbox.Root],
    ["switch", Switch.Root],
    ["radio", Radio.Root],
  ] as const)(
    "keeps the selected %s action distinct from other explicit IDs",
    async (kind, Control) => {
      const first = jest.fn();
      const second = jest.fn();

      function tree(showFirst: boolean, disableFirst = false) {
        const item = (
          <Field.Item>
            <Field.Label id="choice-label" testID="label" render={<Text />}>
              Toggle
            </Field.Label>
            {showFirst && (
              <Control
                key="first"
                id="first"
                value="first"
                testID="first"
                onCheckedChange={kind === "radio" ? undefined : first}
                disabled={disableFirst}
              />
            )}
            <Control
              key="second"
              id="second"
              value="second"
              testID="second"
              onCheckedChange={kind === "radio" ? undefined : second}
            />
          </Field.Item>
        );
        return (
          <Field.Root>
            {kind === "radio" ? (
              <RadioGroup
                onValueChange={(value, details) => {
                  (value === "first" ? first : second)(value, details);
                }}
              >
                {item}
              </RadioGroup>
            ) : (
              item
            )}
          </Field.Root>
        );
      }

      const { rerender } = await render(tree(true));
      const label = screen.getByTestId("label");
      const firstEvent = await press(label, "first-label");
      expect(first).toHaveBeenCalledTimes(1);
      expect(first.mock.lastCall?.[1].event).toEqual(firstEvent);
      expect(choice("first")).toHaveProp("nativeID", "first");
      expect(choice("first")).toBeChecked();
      expect(choice("second")).toHaveProp("nativeID", "second");
      expect(choice("second")).not.toBeChecked();
      expect(second).not.toHaveBeenCalled();
      await rerender(tree(true, true));
      await press(label, "disabled-selected-label");
      expect(first).toHaveBeenCalledTimes(1);
      expect(second).not.toHaveBeenCalled();

      await rerender(tree(false));
      const secondEvent = await press(label, "replacement-label");
      expect(first).toHaveBeenCalledTimes(1);
      expect(second).toHaveBeenCalledTimes(1);
      expect(second.mock.lastCall?.[1].event).toEqual(secondEvent);
      expect(choice("second")).toBeChecked();
    },
  );

  it.each([
    ["checkbox", Checkbox.Root],
    ["switch", Switch.Root],
  ] as const)(
    "preserves %s cancellation, disabled state and external Form ownership",
    async (_, Control) => {
      const change = jest.fn((_next: boolean, details: Checkbox.Root.ChangeEventDetails) => {
        if (cancelChange) details.cancel();
      });
      const owner = jest.fn();
      const enclosing = jest.fn();
      let cancelChange = true;

      function tree(prevent: boolean, disabled: boolean) {
        return (
          <>
            <Form id="owner" onFormSubmit={owner}>
              <Button type="submit" testID="owner-submit">
                Owner
              </Button>
            </Form>
            <Form onFormSubmit={enclosing}>
              <Field.Root>
                <Field.Item disabled={disabled}>
                  <Field.Label
                    id="choice-label"
                    testID="label"
                    render={
                      <Pressable
                        onPress={(event) => {
                          if (prevent) event.preventDefault();
                        }}
                      />
                    }
                  >
                    <Text>Toggle</Text>
                  </Field.Label>
                  <Control
                    id="choice"
                    testID="choice"
                    name="choice"
                    form="owner"
                    onCheckedChange={change}
                  />
                </Field.Item>
              </Field.Root>
              <Button type="submit" testID="enclosing-submit">
                Enclosing
              </Button>
            </Form>
          </>
        );
      }

      const { rerender } = await render(tree(true, false));
      const label = screen.getByTestId("label");
      await press(label, "prevented-label");
      expect(change).not.toHaveBeenCalled();
      expect(choice()).not.toBeChecked();

      await rerender(tree(false, false));
      const canceled = await press(label, "canceled-change");
      expect(change).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenLastCalledWith(
        true,
        expect.objectContaining({ event: canceled, isCanceled: true }),
      );
      expect(choice()).not.toBeChecked();
      const user = userEvent.setup();
      await user.press(screen.getByTestId("owner-submit"));
      expect(owner).toHaveBeenLastCalledWith({ choice: false }, expect.anything());

      cancelChange = false;
      const accepted = await press(label, "accepted-change");
      expect(change).toHaveBeenCalledTimes(2);
      expect(change).toHaveBeenLastCalledWith(
        true,
        expect.objectContaining({ event: accepted, isCanceled: false }),
      );
      expect(choice()).toBeChecked();
      await user.press(screen.getByTestId("enclosing-submit"));
      expect(enclosing).toHaveBeenLastCalledWith({}, expect.anything());
      await user.press(screen.getByTestId("owner-submit"));
      expect(owner).toHaveBeenLastCalledWith({ choice: true }, expect.anything());

      await rerender(tree(false, true));
      await press(label, "disabled-item-label");
      expect(choice()).toBeDisabled();
      expect(change).toHaveBeenCalledTimes(2);
      expect(choice()).toBeChecked();
      await user.press(screen.getByTestId("owner-submit"));
      expect(owner).toHaveBeenLastCalledWith({}, expect.anything());
    },
  );

  it("keeps a raw native accessibility association and unregistered label inert", async () => {
    const change = jest.fn();
    await render(
      <View>
        <Text testID="raw" nativeID="raw-label">
          Raw label
        </Text>
        <Field.Root>
          <Field.Label testID="orphan" render={<Pressable />}>
            <Text>Orphan</Text>
          </Field.Label>
        </Field.Root>
        <Checkbox.Root
          id="choice"
          testID="choice"
          accessibilityLabelledBy="raw-label"
          onCheckedChange={change}
        />
      </View>,
    );
    expect(choice()).toHaveProp("accessibilityLabelledBy", "raw-label");
    await userEvent.setup().press(screen.getByTestId("raw"));
    await press(screen.getByTestId("orphan"), "out-of-scope-label");
    expect(change).not.toHaveBeenCalled();
    expect(choice()).not.toBeChecked();
  });

  it.each([true, false])(
    "focuses the stock text editor without changing its value (nativeLabel=%s)",
    async (nativeLabel) => {
      const focus = jest.fn();
      const change = jest.fn();
      await render(
        <Field.Root>
          <Field.Label testID="label" nativeLabel={nativeLabel} render={<Text />}>
            Editor
          </Field.Label>
          <Field.Control
            testID="editor"
            defaultValue="unchanged"
            onValueChange={change}
            ref={(node) => {
              if (node) Object.defineProperty(node, "focus", { value: focus, configurable: true });
            }}
          />
        </Field.Root>,
      );
      await press(screen.getByTestId("label"), "editor-label");
      expect(focus).toHaveBeenCalledTimes(1);
      expect(change).not.toHaveBeenCalled();
      expect(screen.getByTestId("editor")).toHaveDisplayValue("unchanged");
    },
  );

  it("focuses a choice without activating it when nativeLabel is false", async () => {
    const focus = jest.fn();
    const change = jest.fn();
    await render(
      <Field.Root>
        <Field.Label testID="label" nativeLabel={false} render={<Pressable />}>
          <Text>Focus</Text>
        </Field.Label>
        <Switch.Root
          testID="choice"
          onCheckedChange={change}
          ref={(node) => {
            if (node) Object.defineProperty(node, "focus", { value: focus, configurable: true });
          }}
        />
      </Field.Root>,
    );
    await press(screen.getByTestId("label"), "focus-label");
    expect(focus).toHaveBeenCalledTimes(1);
    expect(change).not.toHaveBeenCalled();
    expect(choice()).not.toBeChecked();
  });
});
