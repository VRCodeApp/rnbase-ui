import { act, render, screen, waitFor } from "@testing-library/react-native";
import { Menu } from "@rnbase-ui/react/menu";
import { Menubar } from "@rnbase-ui/react/menubar";
import { collectionAnchor } from "#collection-fixture";
import {
  expectMenuFocus,
  focusMenuHost,
  hoverMenuPointer,
  observeMenuHost,
  pressMenuKeys,
  pressMenuPointerType,
  renderMenuKeyboard,
} from "#menu-keyboard-fixture";

it.each(["mouse", "touch", "keyboard"] as const)(
  "honors closeOnClick on a Menubar submenu item activated by %s",
  async (modality) => {
    const onKeepOpen = jest.fn();
    const onClose = jest.fn();
    await renderMenuKeyboard(
      render,
      <Menubar>
        <Menu.Root>
          <Menu.Trigger testID="root" data-test-menu-host="root" ref={observeMenuHost("root")}>
            View
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner anchor={collectionAnchor} data-test-collection-positioner="">
              <Menu.Popup testID="outer">
                <Menu.SubmenuRoot>
                  <Menu.SubmenuTrigger
                    testID="layout"
                    data-test-menu-host="layout"
                    ref={observeMenuHost("layout")}
                  >
                    Layout
                  </Menu.SubmenuTrigger>
                  <Menu.Portal>
                    <Menu.Positioner anchor={collectionAnchor} data-test-collection-positioner="">
                      <Menu.Popup testID="inner">
                        <Menu.Item
                          testID="keep"
                          data-test-menu-host="keep"
                          ref={observeMenuHost("keep")}
                          closeOnClick={false}
                          onClick={onKeepOpen}
                        >
                          Compact
                        </Menu.Item>
                        <Menu.Item
                          testID="close"
                          data-test-menu-host="close"
                          ref={observeMenuHost("close")}
                          onClick={onClose}
                        >
                          Default
                        </Menu.Item>
                      </Menu.Popup>
                    </Menu.Positioner>
                  </Menu.Portal>
                </Menu.SubmenuRoot>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </Menubar>,
    );

    await pressMenuPointerType(screen.getByTestId("root"), "mouse", 30);
    await screen.findByTestId("outer");
    const trigger = screen.getByTestId("layout");
    await hoverMenuPointer(trigger);
    await screen.findByTestId("inner");

    async function activate(id: string) {
      const item = screen.getByTestId(id);
      if (modality === "keyboard") {
        await act(() => focusMenuHost(item));
        expectMenuFocus(item);
        await pressMenuKeys("[Enter]");
      } else {
        await pressMenuPointerType(item, modality);
      }
    }

    await activate("keep");
    expect(onKeepOpen).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("outer")).toBeOnTheScreen();
    expect(screen.getByTestId("inner")).toBeOnTheScreen();

    await activate("close");
    expect(onKeepOpen).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByTestId("inner")).toBeNull();
      expect(screen.queryByTestId("outer")).toBeNull();
    });
  },
);
