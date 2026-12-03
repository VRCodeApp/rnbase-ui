import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Field } from "@rnbase-ui/react/field";
import { isHiddenFromAccessibility, screen } from "@testing-library/react-native";
import { Text, View } from "react-native";
import type { ReactNode } from "react";

const { queryNativeRole, renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  expectComboboxHostFocus,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

function FruitChoices({ editor }: { editor?: ReactNode }) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner>
        <Combobox.Popup>
          {editor}
          <Combobox.List>
            <Combobox.Item value="apple">apple</Combobox.Item>
            <Combobox.Item value="banana">banana</Combobox.Item>
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

describe("<Combobox.Label />", () => {
  describe("prop: render", () => {
    it("labels the trigger with the id of the render element", async () => {
      await renderFixture(
        <Combobox.Root>
          <Combobox.Label render={<Text id="custom" testID="fruit-label" />}>Fruit</Combobox.Label>
          <Combobox.Trigger>Open</Combobox.Trigger>
          <FruitChoices editor={<Combobox.Input />} />
        </Combobox.Root>,
      );
      const label = screen.getByTestId("fruit-label");
      expect(label).toHaveTextContent("Fruit");
      expect(label.props.nativeID ?? label.props.id).toBe("custom");
      const trigger = screen.getByRole("combobox", { name: "Fruit" });
      expect(trigger).toHaveProp("accessibilityLabelledBy", ["custom"]);
    });
  });
});

describe("<Combobox.Root />", () => {
  it("does not aria-hide a label pointing to the input when the input is outside the popup", async () => {
    const { user } = await renderComboboxEditing(
      renderFixture,
      <View>
        <Field.Root>
          <Field.Label testID="label">Fruit</Field.Label>
          <Combobox.Root items={["apple", "banana"]}>
            <Combobox.Input id="fruit" testID="fruit" ref={comboboxEditingRef("fruit", true)} />
            <FruitChoices />
          </Combobox.Root>
        </Field.Root>
        <Button testID="outside">Outside</Button>
      </View>,
    );
    const label = screen.getByTestId("label");
    const labelHost = nativePublicHost(label);
    const editor = screen.getByRole("combobox", { name: "Fruit" });
    expect(editor).toHaveProp("nativeID", "fruit");
    expect(editor).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
    expect(screen.getByRole("button", { name: "Outside" })).toBeOnTheScreen();

    await user.press(editor);

    expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();
    const exposedLabel = screen.getByTestId("label");
    expect(nativePublicHost(exposedLabel) === labelHost).toBe(true);
    expect(isHiddenFromAccessibility(exposedLabel)).toBe(false);
    expect(exposedLabel.props.accessibilityElementsHidden).not.toBe(true);
    expect(exposedLabel.props.importantForAccessibility).not.toBe("no-hide-descendants");
    const openEditor = screen.getByRole("combobox", { name: "Fruit" });
    expect(nativePublicHost(openEditor) === nativePublicHost(editor)).toBe(true);
    expect(openEditor).toHaveProp("accessibilityLabelledBy", [exposedLabel.props.nativeID]);
    expectComboboxHostFocus(openEditor, true);
  });
});
