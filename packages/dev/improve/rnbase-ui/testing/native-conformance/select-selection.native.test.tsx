import * as React from "react";
import { Select } from "@rnbase-ui/react/select";
import { fireEvent, screen } from "@testing-library/react-native";

const { renderFixture, queryNativeRole } = require("#fixture");
const {
  expectSelectKeyboardFocus,
  renderSelectKeyboardFixture,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");
const { collectionKeyEvent } = require("#collection-fixture");

const host = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });

function Option({ id, children }: { id: string; children?: React.ReactNode }) {
  return (
    <Select.Item value={id} testID={id} ref={selectKeyboardRef(id)}>
      {children ?? id}
    </Select.Item>
  );
}

function Countries({
  onValueChange,
}: {
  onValueChange?: Select.Root.Props<string>["onValueChange"];
}) {
  return (
    <Select.FilterProvider>
      <Select.Root onValueChange={onValueChange}>
        <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
          <Select.Value placeholder="Country" />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner>
            <Select.Popup testID="popup">
              <Select.Input
                testID="input"
                aria-label="Filter countries"
                ref={selectKeyboardRef("input")}
              />
              <Select.List>
                <Option id="au">Australia</Option>
                <Option id="fr">France</Option>
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </Select.FilterProvider>
  );
}

async function deliverMouseDown(pressure: number, detail: number) {
  const event = collectionKeyEvent({ pointerType: "mouse", width: 1, height: 1, pressure, detail });
  event.type = "pointerdown";
  event.nativeEvent.type = "pointerdown";
  await fireEvent(host("trigger"), "pointerDown", event);
}

describe("<Select.FilterProvider /> with a screen reader press", () => {
  it("does not highlight an option after an ordinary mouse press", async () => {
    const { user } = await renderSelectKeyboardFixture(renderFixture, <Countries />);
    await deliverMouseDown(0.5, 1);
    await user.press(host("trigger"));
    expectSelectKeyboardFocus(host("input"));
    expect(host("input")).not.toHaveProp("aria-activedescendant");
    expect(host("au")).not.toHaveProp("data-highlighted");
    expect(host("fr")).not.toHaveProp("data-highlighted");
  });

  it("selects an unhighlighted option pressed from the screen reader cursor", async () => {
    const onValueChange = jest.fn();
    const { user } = await renderSelectKeyboardFixture(
      renderFixture,
      <Countries onValueChange={onValueChange} />,
    );
    await deliverMouseDown(0.5, 1);
    await user.press(host("trigger"));
    expectSelectKeyboardFocus(host("input"));
    expect(host("fr")).not.toHaveProp("data-highlighted");
    const nativeEvent = { actionName: "activate" };
    await fireEvent(host("fr"), "accessibilityAction", { nativeEvent, preventDefault() {} });
    expect(onValueChange.mock.calls).toEqual([
      ["fr", expect.objectContaining({ reason: "item-press", event: nativeEvent })],
    ]);
    expect(queryNativeRole("queryByRole", "list")).toBeNull();
  });
});

describe("<Select.Trigger />", () => {
  describe("disabled state", () => {
    it("cannot be focused when disabled", async () => {
      await renderSelectKeyboardFixture(
        renderFixture,
        <Select.Root defaultValue="b">
          <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")} disabled>
            <Select.Value />
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner>
              <Select.Popup>
                <Option id="a" />
                <Option id="b" />
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>,
      );
      expect(host("trigger")).toHaveProp("data-disabled", "");
      expect(host("trigger")).toHaveProp("focusable", false);
    });
  });
});
