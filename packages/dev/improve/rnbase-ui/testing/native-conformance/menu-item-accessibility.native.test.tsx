import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";
import { Menu } from "@rnbase-ui/react/menu";
import {
  expectMenuFocus,
  observeMenuHost,
  pressMenuKeys,
  renderMenuKeyboard,
} from "#menu-keyboard-fixture";

function host(id: string) {
  return { testID: id, "data-test-menu-host": id, ref: observeMenuHost(id) };
}

function mount(contents: React.ReactElement) {
  return renderMenuKeyboard(render, contents, {
    observeOrder: true,
    observeContainment: true,
    deliverFocusTransitions: true,
  });
}

describe("<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider> (WebKit)", () => {
  it("preserves checked state on checkbox and radio items in WebKit", async () => {
    await mount(
      <Menu.FilterProvider>
        <Menu.Root defaultOpen>
          <Menu.Trigger {...host("trigger")}>Actions</Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup {...host("popup")}>
                <Menu.Input
                  aria-label="Filter actions"
                  data-test-menu-host="filter"
                  ref={observeMenuHost("filter", true)}
                />
                <Menu.List>
                  <Menu.CheckboxItem {...host("details")} defaultChecked>
                    Details
                  </Menu.CheckboxItem>
                  <Menu.RadioGroup defaultValue="date">
                    <Menu.RadioItem {...host("date")} value="date">
                      Date
                    </Menu.RadioItem>
                  </Menu.RadioGroup>
                </Menu.List>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menu.FilterProvider>,
    );
    const input = screen.getByRole("searchbox", { name: "Filter actions" });
    const checkbox = screen.getByTestId("details");
    const radio = screen.getByTestId("date");
    await waitFor(() => expectMenuFocus(input));
    for (const [active, other] of [
      [checkbox, radio],
      [radio, checkbox],
    ]) {
      await pressMenuKeys("[ArrowDown]");
      expectMenuFocus(input);
      expect(active).toHaveProp("data-highlighted", "");
      expect(other).not.toHaveProp("data-highlighted");
      expect(input).toHaveProp("aria-activedescendant", active.props.nativeID);
      expect(checkbox.props.accessibilityState?.checked).toBe(true);
      expect(radio.props.accessibilityState?.checked).toBe(true);
    }
  });

  it("leaves plain menu items alone, which navigate with real focus", async () => {
    await mount(
      <Menu.Root defaultOpen>
        <Menu.Trigger {...host("trigger")}>Actions</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup {...host("popup")}>
              <Menu.Item {...host("apple")}>Apple</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>,
    );
    const item = screen.getByRole("menuitem", { name: "Apple" });
    expect(item.props.accessibilityState?.selected).toBeUndefined();
    await pressMenuKeys("[ArrowDown]");
    await waitFor(() => expectMenuFocus(item));
    expect(item).toHaveProp("data-highlighted", "");
    expect(item.props.accessibilityState?.selected).toBeUndefined();
  });
});
