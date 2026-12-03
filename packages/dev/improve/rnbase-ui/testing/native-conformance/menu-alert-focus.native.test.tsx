// Install the Android view-manager boundary before loading the public packages.
import {
  activateMenuAccessibility,
  activateStockAccessibility,
  expectMenuFocus,
  focusMenuHost,
  observeMenuHost,
  renderMenuKeyboard,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { render, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";

describe("<Menu.Root />", () => {
  describe("opening", () => {
    it("returns focus to the trigger from an alert dialog opened by an item after a screen reader press", async () => {
      function App() {
        const [dialogOpen, setDialogOpen] = React.useState(false);
        return (
          <>
            <Pressable
              accessibilityRole="button"
              data-test-menu-host="before"
              ref={observeMenuHost("before")}
            >
              <Text>Before</Text>
            </Pressable>
            <Menu.Root>
              <Menu.Trigger data-test-menu-host="playlist" ref={observeMenuHost("playlist")}>
                Playlist
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner data-test-collection-positioner="">
                  <Menu.Popup>
                    <Menu.Item
                      data-test-menu-host="delete"
                      ref={observeMenuHost("delete")}
                      onClick={() => setDialogOpen(true)}
                    >
                      Delete
                    </Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
            <AlertDialog.Root open={dialogOpen} onOpenChange={setDialogOpen}>
              <AlertDialog.Portal>
                <AlertDialog.Popup testID="confirm-dialog">
                  <AlertDialog.Close data-test-menu-host="cancel" ref={observeMenuHost("cancel")}>
                    Cancel
                  </AlertDialog.Close>
                </AlertDialog.Popup>
              </AlertDialog.Portal>
            </AlertDialog.Root>
          </>
        );
      }

      await renderMenuKeyboard(render, <App />, {
        observeContainment: true,
        deliverFocusTransitions: true,
      });
      const before = screen.getByRole("button", { name: "Before" });
      const trigger = screen.getByRole("button", { name: "Playlist" });
      await focusMenuHost(before);
      expectMenuFocus(before, false);
      expectMenuFocus(trigger, true);
      await activateMenuAccessibility(trigger);

      const item = await screen.findByRole("menuitem", { name: "Delete" });
      await waitFor(() => expectMenuFocus(item, false));
      await activateMenuAccessibility(item);

      const cancel = await screen.findByRole("button", { name: "Cancel" });
      await waitFor(() => expectMenuFocus(cancel, false));
      await activateStockAccessibility(cancel);
      await waitMenuFrame();

      await waitFor(() => expectMenuFocus(trigger, false));
      expect(screen.queryByTestId("confirm-dialog")).toBeNull();
    });
  });
});
