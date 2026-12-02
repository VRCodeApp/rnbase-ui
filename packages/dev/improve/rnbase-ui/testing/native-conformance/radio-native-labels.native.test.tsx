import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Fieldset } from "@rnbase-ui/react/fieldset";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";

function radio(label?: string, renderLabel?: string) {
  return (
    <RadioGroup>
      <Field.Item>
        <Field.Label>Apple</Field.Label>
        <Radio.Root
          testID="radio"
          value="a"
          aria-label={label}
          render={renderLabel === undefined ? undefined : <Pressable aria-label={renderLabel} />}
        />
      </Field.Item>
    </RadioGroup>
  );
}

describe("<Radio.Root />", () => {
  it("prefers `aria-label` over an associated label", async () => {
    const { rerender } = await render(radio("Apple"));
    const root = screen.getByRole("radio");
    expect(root).not.toHaveProp("accessibilityLabelledBy");
    expect(root).toHaveAccessibleName("Apple");
    await rerender(radio("Explicit apple"));
    expect(root).toHaveAccessibleName("Explicit apple");
  });

  it("prefers a render element's `aria-label` over an associated label", async () => {
    const { rerender } = await render(radio(undefined, "Apple"));
    const root = screen.getByRole("radio");
    expect(root).not.toHaveProp("accessibilityLabelledBy");
    expect(root).toHaveAccessibleName("Apple");
    await rerender(radio(undefined, "Explicit apple"));
    expect(root).toHaveAccessibleName("Explicit apple");
  });

  it("preserves the Apple native label when the explicit label is blank", async () => {
    const { rerender } = await render(radio(" \n\t "));
    const root = screen.getByRole("radio");
    expect(root).toHaveProp("accessibilityLabel", "Apple");
    expect(root).toHaveAccessibleName("Apple");
    await rerender(radio(undefined, ""));
    expect(root).toHaveProp("accessibilityLabel", "Apple");
    expect(root).toHaveAccessibleName("Apple");
  });
});

describe("<RadioGroup />", () => {
  describe("Fieldset", () => {
    it("labels the radio group from the fieldset legend", async () => {
      await render(
        <Field.Root name="test">
          <Fieldset.Root render={<RadioGroup testID="group" />}>
            <Fieldset.Legend testID="legend">Legend</Fieldset.Legend>
            <Field.Item>
              <Radio.Root value="a" />
            </Field.Item>
          </Fieldset.Root>
        </Field.Root>,
      );
      expect(screen.getByText("Legend")).toBeOnTheScreen();
      const legend = screen.getByTestId("legend");
      expect(legend.props.nativeID).toBeTruthy();
      const group = screen.getByTestId("group");
      expect(group).toHaveProp("role", "radiogroup");
      expect(group).toHaveProp("accessibilityLabelledBy", [legend.props.nativeID]);
    });

    it("updates label precedence without retaining replaced or unmounted IDs", async () => {
      function App() {
        const [explicit, setExplicit] = React.useState(true);
        const [fieldLabel, setFieldLabel] = React.useState<string | null>("field-label-a");
        const [legend, setLegend] = React.useState<string | null>("legend-a");
        return (
          <>
            <Text nativeID="explicit-label">Explicit label</Text>
            <Field.Root name="choice">
              {fieldLabel && (
                <Field.Label key={fieldLabel} id={fieldLabel} render={<Text />} nativeLabel={false}>
                  Field label
                </Field.Label>
              )}
              <Fieldset.Root>
                {legend && (
                  <Fieldset.Legend key={legend} id={legend}>
                    Legend
                  </Fieldset.Legend>
                )}
                <RadioGroup
                  testID="group"
                  {...(explicit ? { "aria-labelledby": "explicit-label" } : {})}
                >
                  <Radio.Root value="a" />
                </RadioGroup>
              </Fieldset.Root>
            </Field.Root>
            <Button onClick={() => setExplicit(false)}>remove explicit</Button>
            <Button onClick={() => setFieldLabel("field-label-b")}>mount field replacement</Button>
            <Button onClick={() => setFieldLabel(null)}>remove field label</Button>
            <Button onClick={() => setLegend("legend-b")}>mount legend replacement</Button>
            <Button onClick={() => setLegend(null)}>remove legend</Button>
          </>
        );
      }

      await render(<App />);
      const user = userEvent.setup();
      const group = screen.getByTestId("group");
      expect(group).toHaveProp("role", "radiogroup");
      const press = (name: string) => user.press(screen.getByRole("button", { name }));
      expect(group).toHaveProp("accessibilityLabelledBy", ["explicit-label"]);
      await press("remove explicit");
      expect(group).toHaveProp("accessibilityLabelledBy", ["field-label-a"]);
      await press("remove field label");
      expect(group).toHaveProp("accessibilityLabelledBy", ["legend-a"]);
      await press("mount field replacement");
      expect(group).toHaveProp("accessibilityLabelledBy", ["field-label-b"]);
      await press("remove field label");
      expect(group).toHaveProp("accessibilityLabelledBy", ["legend-a"]);
      await press("remove legend");
      expect(group).not.toHaveProp("accessibilityLabelledBy");
      await press("mount legend replacement");
      expect(group).toHaveProp("accessibilityLabelledBy", ["legend-b"]);
      await press("remove legend");
      expect(group).not.toHaveProp("accessibilityLabelledBy");
    });
  });

  it("preserves explicit, Field.Label and Legend precedence while normalizing name overrides", async () => {
    const example = (
      explicit?: string,
      scopedLabel = true,
      label?: string,
      renderLabel?: string,
    ) => (
      <>
        <Text nativeID="explicit-label">Explicit label</Text>
        <Field.Root name="choice">
          {scopedLabel && <Field.Label id="field-label-a">Field label</Field.Label>}
          <Fieldset.Root>
            <Fieldset.Legend id="legend-a">Legend</Fieldset.Legend>
            <RadioGroup
              testID="group"
              {...(explicit ? { "aria-labelledby": explicit } : {})}
              aria-label={label}
              render={renderLabel === undefined ? undefined : <View aria-label={renderLabel} />}
            >
              <Radio.Root value="a" />
            </RadioGroup>
          </Fieldset.Root>
        </Field.Root>
      </>
    );
    const { rerender } = await render(example("explicit-label", true, "Overridden"));
    const group = screen.getByTestId("group");
    expect(group).toHaveProp("accessibilityLabelledBy", ["explicit-label"]);
    await rerender(example());
    expect(group).toHaveProp("accessibilityLabelledBy", ["field-label-a"]);
    await rerender(example(undefined, false));
    expect(group).toHaveProp("accessibilityLabelledBy", ["legend-a"]);
    await rerender(example(undefined, true, "Named choice"));
    expect(group).not.toHaveProp("accessibilityLabelledBy");
    expect(group).toHaveAccessibleName("Named choice");
    await rerender(example(undefined, true, undefined, "Rendered choice"));
    expect(group).not.toHaveProp("accessibilityLabelledBy");
    expect(group).toHaveAccessibleName("Rendered choice");
    await rerender(example(undefined, true, " "));
    expect(group).toHaveProp("accessibilityLabel", "Field label");
    expect(group).toHaveProp("accessibilityLabelledBy", ["field-label-a"]);
  });
});
