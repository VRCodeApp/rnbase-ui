import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { UIManager } from "react-native";

async function settleFocus() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

describe("<Menu.Root />", () => {
  describe("prop: highlightItemOnHover", () => {
    it("does not highlight submenu triggers from mouse enter when disabled", async () => {
      // Exercise an ordinary RN host without the optional hardware-menu view manager.
      expect(UIManager.hasViewManagerConfig("RnbaseHardwareKeyScope")).toBe(false);
      const focus = jest.fn();

      function Fixture({ highlightItemOnHover }: { highlightItemOnHover: boolean }) {
        return (
          <PortalHost>
            <Menu.Root open highlightItemOnHover={highlightItemOnHover}>
              <Menu.Portal>
                <Menu.Positioner testID="positioner">
                  <Menu.Popup>
                    <Menu.SubmenuRoot>
                      <Menu.SubmenuTrigger
                        testID="submenu-trigger"
                        ref={(host) => {
                          if (host)
                            Object.defineProperty(host, "focus", {
                              configurable: true,
                              value: focus,
                            });
                        }}
                      >
                        Submenu
                      </Menu.SubmenuTrigger>
                      <Menu.Portal>
                        <Menu.Positioner data-test-collection-positioner="">
                          <Menu.Popup>
                            <Menu.Item>Nested item</Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </PortalHost>
        );
      }

      const fixture = await render(<Fixture highlightItemOnHover={false} />);
      const positioner = screen.getByTestId("positioner", { includeHiddenElements: true });
      await fireEvent.layout(positioner, { x: 0, y: 0, width: 160, height: 124 });
      const trigger = screen.getByTestId("submenu-trigger");
      expect(trigger.props.onPointerEnter).toEqual(expect.any(Function));
      await fireEvent(trigger, "pointerEnter", { nativeEvent: { pointerType: "mouse" } });
      await settleFocus();

      expect(trigger).not.toHaveProp("data-highlighted");
      expect(focus).not.toHaveBeenCalled();

      await fixture.rerender(<Fixture highlightItemOnHover />);
      await fireEvent(trigger, "pointerEnter", { nativeEvent: { pointerType: "mouse" } });
      expect(trigger).toHaveProp("data-highlighted", "");
      await settleFocus();
      await fixture.unmount();
      await settleFocus();
    });
  });
});
