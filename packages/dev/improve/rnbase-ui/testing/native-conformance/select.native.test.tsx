import { fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Select } from "@rnbase-ui/react/select";

describe("<Select.Item />", () => {
  it("should not select disabled item", async () => {
    const handleValueChange = jest.fn();
    const user = userEvent.setup();
    const anchor = {
      measureInWindow(measure: (x: number, y: number, width: number, height: number) => void) {
        measure(40, 50, 100, 30);
      },
    };

    await render(
      <Select.Root onValueChange={handleValueChange}>
        <Select.Trigger testID="trigger">
          <Select.Value testID="value" />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner anchor={anchor} testID="positioner">
            <Select.Popup testID="select-list">
              <Select.Item value="one">one</Select.Item>
              <Select.Item value="two" disabled>
                two
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    await user.press(screen.getByTestId("trigger"));
    await fireEvent(screen.getByTestId("positioner"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 120, height: 80 } },
    });
    await waitFor(() => expect(screen.getByTestId("select-list")).toBeVisible());
    await user.press(await screen.findByRole("option", { name: "two" }));

    expect(handleValueChange).not.toHaveBeenCalled();
    expect(screen.getByTestId("value")).toHaveTextContent(/^$/);
    const list = screen.getByTestId("select-list");
    expect(list).toHaveProp("role", "list");
    expect(list).toBeVisible();
  });
});
