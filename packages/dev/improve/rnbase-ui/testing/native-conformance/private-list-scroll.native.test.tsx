import * as React from "react";
import { Select } from "@rnbase-ui/react/select";
import { render, screen, waitFor } from "@testing-library/react-native";
import { ScrollView } from "react-native";

jest.unmock("react-native/Libraries/Components/ScrollView/ScrollView");
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
  dispatchCommand: jest.fn(),
}));

const { renderFixture } = require("#fixture");
const {
  renderSelectKeyboardFixture,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");
const {
  reportNativeSelectScroller,
  stubNativeSelectItem,
  stubNativeSelectScroller,
} = require("#select-scroll-fixture");

describe("useListNavigation", () => {
  describe("prop: selectedIndex", () => {
    it("scrolls the selected item into view on open", async () => {
      const rowHeight = 40;
      const options = ["one", "two", "three"];
      const geometry = { clientHeight: rowHeight, scrollHeight: rowHeight * options.length };
      const scrollTo = jest.fn((offset: number) => {
        scrollOffset = offset;
      });
      let scrollOffset = rowHeight;
      const anchor = {
        measureInWindow(receive: (x: number, y: number, width: number, height: number) => void) {
          receive(40, 96, 108, 30);
        },
      };
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <Select.FilterProvider>
          <Select.Root defaultValue="one" items={options.map((value) => ({ label: value, value }))}>
            <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
              <Select.Value />
            </Select.Trigger>
            <Select.Portal>
              <Select.Positioner anchor={anchor}>
                <Select.Popup>
                  <Select.Input aria-label="Filter" />
                  <Select.List
                    testID="select-scroller"
                    render={
                      <ScrollView
                        ref={(node) =>
                          stubNativeSelectScroller(node, geometry, () => scrollOffset, scrollTo)
                        }
                      />
                    }
                  >
                    {options.map((item, index) => (
                      <Select.Item
                        key={item}
                        value={item}
                        ref={(host) => stubNativeSelectItem(host, index * rowHeight, rowHeight)}
                      >
                        <Select.ItemText>{item}</Select.ItemText>
                      </Select.Item>
                    ))}
                  </Select.List>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </Select.FilterProvider>,
      );

      const trigger = screen.getByTestId("trigger");
      await selectKeyboardPointer(trigger, "pointerDown");
      await user.press(trigger);
      expect(screen.getByRole("option", { name: "one" })).toBeSelected();

      await reportNativeSelectScroller();
      await waitFor(() => expect(scrollTo.mock.calls).toEqual([[0]]));
      expect(scrollOffset).toBe(0);
    });
  });
});
