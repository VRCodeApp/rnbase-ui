import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Select } from "@rnbase-ui/react/select";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { View } from "react-native";

const { renderFixture, queryNativeRole } = require("#fixture");
const {
  expectSelectKeyboardFocus,
  focusSelectKeyboardHost,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardPointer,
  selectKeyboardRef,
  settleSelectKeyboardFocus,
} = require("#select-keyboard-fixture");

const host = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });
const trigger = () => host("trigger");
const valid = () => expect(trigger()).not.toHaveProp("aria-invalid", true);

function StringChoices({
  withList = false,
  options = [
    ["a", "a"],
    ["b", "b"],
  ],
  id,
  trackFocus = false,
  alignItemWithTrigger = false,
}: {
  withList?: boolean;
  options?: [string, string][];
  id?: string;
  trackFocus?: boolean;
  alignItemWithTrigger?: boolean;
}) {
  const items = options.map(([value, label], index) => (
    <Select.Item
      value={value}
      key={value}
      testID={`option-${index}`}
      ref={trackFocus ? selectKeyboardRef(`option-${index}`) : undefined}
    >
      {label}
    </Select.Item>
  ));
  return (
    <>
      <Select.Trigger
        testID="trigger"
        id={id}
        ref={trackFocus ? selectKeyboardRef("trigger") : undefined}
      >
        <Select.Value testID="value" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={alignItemWithTrigger}>
          <Select.Popup testID="popup" ref={trackFocus ? selectKeyboardRef("popup") : undefined}>
            {withList ? <Select.List testID="list">{items}</Select.List> : items}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </>
  );
}

async function press(testID: string) {
  await userEvent.setup().press(host(testID));
}

async function pressWithMouse(user: ReturnType<typeof userEvent.setup>) {
  await selectKeyboardPointer(trigger(), "pointerDown");
  await user.press(trigger());
}

const numberedChoices: [string, string][] = [["1", "Option 1"]];

describe("<Select.Root />", () => {
  describe("prop: disabled", () => {
    it("sets the disabled state", async () => {
      const onOpenChange = jest.fn();
      await render(
        <Select.Root defaultValue="b" disabled onOpenChange={onOpenChange}>
          <StringChoices />
        </Select.Root>,
      );
      expect(trigger()).toBeDisabled();
      expect(trigger()).toHaveProp("data-disabled", "");
      await press("trigger");
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.queryByRole("list")).toBeNull();
    });

    it("updates the disabled state when the disabled prop changes", async () => {
      const onOpenChange = jest.fn();
      function Scenario() {
        const [disabled, setDisabled] = React.useState(true);
        return (
          <>
            <Button testID="toggle" onPress={() => setDisabled(!disabled)}>
              toggle
            </Button>
            <Select.Root defaultValue="b" disabled={disabled} onOpenChange={onOpenChange}>
              <StringChoices trackFocus />
            </Select.Root>
          </>
        );
      }
      const { user } = await renderSelectKeyboardFixture(renderFixture, <Scenario />);
      expect(trigger()).toBeDisabled();
      expect(trigger()).toHaveProp("data-disabled", "");
      await user.press(trigger());
      expect(onOpenChange).not.toHaveBeenCalled();
      await user.press(host("toggle"));
      expect(trigger()).toBeEnabled();
      expect(trigger()).not.toHaveProp("data-disabled");
      await focusSelectKeyboardHost(trigger());
      expectSelectKeyboardFocus(trigger());
      await user.press(trigger());
      expect(onOpenChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press" })],
      ]);
    });
  });

  describe("prop: readOnly", () => {
    it("sets the readOnly state", async () => {
      await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root defaultValue="b" readOnly>
          <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
            <Select.Value />
          </Select.Trigger>
        </Select.Root>,
      );
      expect(trigger()).toHaveProp("data-readonly", "");
      await focusSelectKeyboardHost(trigger());
      expectSelectKeyboardFocus(trigger());
    });

    it("opens the popup when clicked", async () => {
      const onOpenChange = jest.fn();
      await render(
        <Select.Root readOnly onOpenChange={onOpenChange}>
          <StringChoices />
        </Select.Root>,
      );
      await press("trigger");
      expect(queryNativeRole("getByRole", "list")).toBe(host("popup"));
      await press("option-0");
      expect(host("value")).toHaveTextContent(/^$/);
      expect(queryNativeRole("getByRole", "list")).toBe(host("popup"));
      expect(onOpenChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press" })],
      ]);
    });

    it("marks the listbox as readonly when rendered with Select.List", async () => {
      await render(
        <Select.Root readOnly>
          <StringChoices withList options={[["a", "a"]]} />
        </Select.Root>,
      );
      await press("trigger");
      expect(queryNativeRole("getByRole", "list")).toBe(host("list"));
      await press("option-0");
      expect(host("value")).toHaveTextContent(/^$/);
      expect(queryNativeRole("getByRole", "list")).toBe(host("list"));
    });
  });

  describe("prop: itemToStringValue", () => {
    it("does not invoke itemToStringValue with the value array in multiple mode", async () => {
      const items = [
        { country: "United States", code: "US" },
        { country: "Canada", code: "CA" },
      ];
      const onFormSubmit = jest.fn();
      const encode = jest.fn((item: (typeof items)[number]) => item.code.toUpperCase());
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Select.Root<(typeof items)[number], true>
            name="countries"
            multiple
            defaultValue={items}
            itemToStringValue={encode}
          >
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner>
                <Select.Popup>
                  {items.map((item) => (
                    <Select.Item key={item.code} value={item}>
                      {item.country}
                    </Select.Item>
                  ))}
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
          <Button type="submit" testID="submit">
            Submit
          </Button>
        </Form>,
      );
      await press("submit");
      expect(encode.mock.calls.every(([item]) => items.includes(item))).toBe(true);
      expect(onFormSubmit.mock.calls).toEqual([[{ countries: ["US", "CA"] }, expect.anything()]]);
    });
  });

  describe("with Field.Root parent", () => {
    it("should receive name prop from Field.Root", async () => {
      const onFormSubmit = jest.fn();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="field-select">
            <Select.Root>
              <StringChoices />
            </Select.Root>
          </Field.Root>
          <Button type="submit" testID="submit">
            Submit
          </Button>
        </Form>,
      );
      await press("submit");
      expect(onFormSubmit.mock.calls).toEqual([[{ "field-select": "" }, expect.anything()]]);
    });

    it("applies the root id to the trigger", async () => {
      await render(
        <Field.Root>
          <Field.Label testID="label">Label</Field.Label>
          <Select.Root id="test-id">
            <Select.Trigger testID="trigger">
              <Select.Value />
            </Select.Trigger>
          </Select.Root>
        </Field.Root>,
      );
      expect(trigger()).toHaveProp("nativeID", "test-id");
      expect(trigger()).toHaveProp("accessibilityLabelledBy", [host("label").props.nativeID]);
      expect(trigger()).toHaveAccessibleName("Label");
    });
  });

  describe("Form", () => {
    it("revalidates immediately after form submission errors", async () => {
      const onFormSubmit = jest.fn();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="select">
            <Select.Root required>
              <StringChoices />
            </Select.Root>
            <Field.Error match="valueMissing" testID="error">
              required
            </Field.Error>
          </Field.Root>
          <Button type="submit" testID="submit">
            Submit
          </Button>
        </Form>,
      );
      await press("submit");
      expect(onFormSubmit).not.toHaveBeenCalled();
      expect(host("error")).toHaveTextContent("required");
      expect(trigger()).toHaveProp("aria-invalid", true);
      await press("trigger");
      await press("option-1");
      expect(screen.queryByTestId("error")).toBeNull();
      valid();
      await press("submit");
      expect(onFormSubmit.mock.calls).toEqual([[{ select: "b" }, expect.anything()]]);
    });
  });

  describe("Field", () => {
    it("prop: validateMode=onSubmit", async () => {
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Form>
          <Field.Root validate={(value) => (value === "2" ? "error" : null)}>
            <Select.Root required>
              <StringChoices
                options={[...numberedChoices, ["2", "Option 2"]]}
                trackFocus
                alignItemWithTrigger
              />
            </Select.Root>
          </Field.Root>
          <Button testID="submit" type="submit">
            submit
          </Button>
        </Form>,
      );
      valid();
      await user.press(host("submit"));
      expect(trigger()).toHaveProp("aria-invalid", true);
      expectSelectKeyboardFocus(trigger());
      await selectKeyboard("{ArrowDown}{Enter}");
      expect(host("value")).toHaveTextContent("1");
      valid();

      await pressWithMouse(user);
      await selectKeyboard("{ArrowDown}{Enter}");
      expect(host("value")).toHaveTextContent("2");
      expect(trigger()).toHaveProp("aria-invalid", true);

      await pressWithMouse(user);
      await selectKeyboard("{ArrowUp}{Enter}");
      expect(host("value")).toHaveTextContent("1");
      valid();
    });

    it("prop: validationMode=onChange", async () => {
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Field.Root
          validationMode="onChange"
          validate={(value) => (value === "1" ? "error" : null)}
        >
          <Select.Root>
            <StringChoices options={numberedChoices} trackFocus alignItemWithTrigger />
          </Select.Root>
        </Field.Root>,
      );
      valid();
      await pressWithMouse(user);
      await selectKeyboard("{ArrowDown}{Enter}", () => host("popup"));
      expect(host("value")).toHaveTextContent("1");
      expect(trigger()).toHaveProp("aria-invalid", true);
    });

    it("prop: validationMode=onBlur", async () => {
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Field.Root validationMode="onBlur" validate={(value) => (value === "1" ? "error" : null)}>
          <Select.Root>
            <StringChoices options={numberedChoices} trackFocus alignItemWithTrigger />
          </Select.Root>
          <Field.Error testID="error" />
        </Field.Root>,
      );
      valid();
      await pressWithMouse(user);
      await selectKeyboard("{ArrowDown}{Enter}", () => host("popup"));
      expect(host("value")).toHaveTextContent("1");
      await fireEvent(trigger(), "blur", { relatedTarget: null, nativeEvent: {} });
      expect(trigger()).toHaveProp("aria-invalid", true);
      expect(host("error")).toHaveTextContent("error");
    });

    async function assertFieldSelection(attribute: "data-dirty" | "data-filled") {
      const onValueChange = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Field.Root>
          <Select.Root onValueChange={onValueChange}>
            <StringChoices
              options={[
                ["", "Select"],
                ["1", "Option 1"],
              ]}
              trackFocus
            />
          </Select.Root>
        </Field.Root>,
      );
      expect(trigger()).not.toHaveProp(attribute);
      await user.press(trigger());
      await selectKeyboard("{ArrowDown}", () => host("popup"));
      await user.press(host("option-1"));
      expect(trigger()).toHaveProp(attribute, "");
      expect(onValueChange.mock.calls).toEqual([
        ["1", expect.objectContaining({ reason: "item-press" })],
      ]);
    }

    it("[data-dirty]", () => assertFieldSelection("data-dirty"));

    describe("[data-filled]", () => {
      it("adds [data-filled] attribute when filled", () => assertFieldSelection("data-filled"));
    });

    it("Select.Label focuses trigger without opening", async () => {
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root>
          <Select.Label testID="label">Font</Select.Label>
          <StringChoices
            options={[
              ["sans", "Sans-serif"],
              ["serif", "Serif"],
            ]}
            trackFocus
          />
        </Select.Root>,
      );
      await user.press(host("label"));
      expectSelectKeyboardFocus(trigger());
      expect(screen.queryByRole("list")).toBeNull();
    });

    async function assertFieldLabel(id?: string) {
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Field.Root>
          <Field.Label testID="label">Font</Field.Label>
          <Select.Root>
            <StringChoices
              options={[
                ["sans", "Sans-serif"],
                ["serif", "Serif"],
              ]}
              id={id}
              trackFocus
            />
          </Select.Root>
        </Field.Root>,
      );
      if (id) expect(trigger()).toHaveProp("nativeID", id);
      expect(trigger()).toHaveProp("accessibilityLabelledBy", [host("label").props.nativeID]);
      expect(trigger()).toHaveAccessibleName("Font");
      expect(queryNativeRole("queryByRole", "list")).toBeNull();
      await user.press(host("label"));
      // The label forwards its press to the trigger, which opens the list and moves focus into it.
      await settleSelectKeyboardFocus();
      expect(queryNativeRole("getByRole", "list")).toBe(host("popup"));
      expectSelectKeyboardFocus(host("popup"));
    }

    it("a Field.Label that is not native focuses the trigger without opening", async () => {
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Field.Root>
          <Field.Label testID="label" nativeLabel={false}>
            Font
          </Field.Label>
          <Select.Root>
            <StringChoices options={[["sans", "Sans-serif"]]} trackFocus />
          </Select.Root>
        </Field.Root>,
      );
      await user.press(host("label"));
      expectSelectKeyboardFocus(trigger());
      expect(screen.queryByRole("list")).toBeNull();
    });

    it("Field.Label links to trigger and focuses it", () => assertFieldLabel());
    it("Field.Label links to trigger when trigger has an explicit id", () =>
      assertFieldLabel("x-id"));
  });

  describe("prop: multiple", () => {
    it("should serialize empty array as empty string in multiple mode", async () => {
      const onFormSubmit = jest.fn();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Select.Root multiple name="select">
            <StringChoices
              options={[
                ["a", "a"],
                ["b", "b"],
                ["c", "c"],
              ]}
              alignItemWithTrigger
            />
          </Select.Root>
          <Button type="submit" testID="submit">
            Submit
          </Button>
        </Form>,
      );
      await press("submit");
      expect(onFormSubmit.mock.calls).toEqual([[{ select: [] }, expect.anything()]]);
    });

    it("does not mark the hidden input as required when selection exists", async () => {
      const onFormSubmit = jest.fn();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root>
            <Select.Root multiple required name="select" value={["a"]}>
              <Select.Trigger testID="trigger">
                <Select.Value />
              </Select.Trigger>
            </Select.Root>
            <Field.Error match="valueMissing">Required</Field.Error>
          </Field.Root>
          <Button type="submit" testID="submit">
            Submit
          </Button>
        </Form>,
      );
      await press("submit");
      expect(screen.queryByText("Required")).toBeNull();
      valid();
      expect(onFormSubmit.mock.calls).toEqual([[{ select: ["a"] }, expect.anything()]]);
    });
  });
});

describe("<Select.Label />", () => {
  describe("prop: render", () => {
    it("labels the trigger with the id of the render element", async () => {
      await render(
        <Select.Root>
          <Select.Label render={<View id="custom" testID="label" />}>Fruit</Select.Label>
          <Select.Trigger testID="trigger" />
        </Select.Root>,
      );
      expect(host("label")).toHaveProp("nativeID", "custom");
      expect(host("label")).toHaveTextContent("Fruit");
      expect(trigger()).toHaveProp("accessibilityLabelledBy", ["custom"]);
    });
  });
});

describe("<Select.Popup />", () => {
  it("places aria attributes on Select.List instead if it is present", async () => {
    await render(
      <Select.Root multiple>
        <StringChoices withList />
      </Select.Root>,
    );
    expect(trigger()).not.toHaveProp("aria-controls");
    expect(trigger().props.accessibilityState).toMatchObject({ expanded: false });
    expect(trigger()).toHaveProp("aria-haspopup", "listbox");
    await press("trigger");
    const popup = host("popup");
    const list = host("list");
    expect(queryNativeRole("getByRole", "list")).toBe(list);
    expect(list).toHaveProp("aria-multiselectable", true);
    expect(popup).toHaveProp("role", "presentation");
    expect(popup).not.toHaveProp("aria-multiselectable");
    expect(list.props.nativeID).toEqual(expect.any(String));
    expect(list.props.nativeID).not.toBe("");
    expect(trigger()).toHaveProp("aria-controls", list.props.nativeID);
    expect(trigger()).not.toHaveProp("aria-controls", popup.props.nativeID);
    expect(trigger().props.accessibilityState).toMatchObject({ expanded: true });
    expect(trigger()).toHaveProp("aria-haspopup", "listbox");
  });
});

describe("<Select.FilterProvider><Select.Root/></Select.FilterProvider>", () => {
  describe("forms", () => {
    it("serializes the value through itemToStringValue while the selected option is filtered out", async () => {
      const countries = [
        { country: "Canada", code: "CA" },
        { country: "Australia", code: "AU" },
      ];
      const onFormSubmit = jest.fn();
      const onValueChange = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Form onFormSubmit={onFormSubmit}>
          <Select.FilterProvider>
            <Select.Root<(typeof countries)[number]>
              name="country"
              defaultOpen
              defaultValue={countries[0]}
              onValueChange={onValueChange}
              itemToStringLabel={(item) => item.country}
              itemToStringValue={(item) => item.code}
            >
              <Select.Trigger>
                <Select.Value testID="value" />
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup>
                    <Select.Input
                      aria-label="Filter"
                      testID="input"
                      ref={selectKeyboardRef("input")}
                    />
                    <Button type="submit" testID="submit-open">
                      Submit while filtering
                    </Button>
                    <Select.List>
                      {countries.map((item) => (
                        <Select.Item key={item.code} value={item}>
                          {item.country}
                        </Select.Item>
                      ))}
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Select.FilterProvider>
          <Button type="submit" testID="submit-closed">
            Submit after choosing
          </Button>
        </Form>,
      );
      expectSelectKeyboardFocus(host("input"));
      await user.press(host("submit-open"));
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ country: "CA" });
      await user.type(host("input"), "aus", { skipPress: true, skipBlur: true });
      expect(screen.queryByRole("option", { name: "Canada" })).toBeNull();
      expect(host("value")).toHaveTextContent("Canada");
      await user.press(host("submit-open"));
      expect(onFormSubmit.mock.lastCall?.[0]).toEqual({ country: "CA" });
      await user.press(screen.getByRole("option", { name: "Australia" }));
      expect(onValueChange.mock.calls).toEqual([
        [countries[1], expect.objectContaining({ reason: "item-press" })],
      ]);
      await user.press(host("submit-closed"));
      expect(onFormSubmit.mock.calls.map(([values]) => values)).toEqual([
        { country: "CA" },
        { country: "CA" },
        { country: "AU" },
      ]);
    });
  });
});
