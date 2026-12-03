// Install the Android view-manager boundary before loading the public packages.
import {
  expectMenuFocus,
  focusMenuHost,
  observeMenuHost,
  pressMenuKeys,
  pressMenuPointer,
  renderMenuKeyboard,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { TextInput, View } from "react-native";

describe("<Menu.Popup />", () => {
  it.each([
    { name: "its trigger", live: false },
    { name: "its trigger in a live region", live: true },
  ])(
    "does not move focus behind a modal dialog to $name when an item hides the menu trigger",
    async ({ live }) => {
      function App() {
        const [step, setStep] = React.useState(1);
        const dialogTrigger = (
          <Dialog.Trigger data-test-menu-host="create" ref={observeMenuHost("create")}>
            Create
          </Dialog.Trigger>
        );

        return (
          <Dialog.Root>
            {live ? <View accessibilityLiveRegion="polite">{dialogTrigger}</View> : dialogTrigger}
            <Dialog.Portal testID="modal-dialog-portal">
              <Dialog.Popup testID="modal-dialog">
                <View testID="template-step" style={step === 1 ? undefined : { display: "none" }}>
                  <Menu.Root>
                    <Menu.Trigger data-test-menu-host="template" ref={observeMenuHost("template")}>
                      Template
                    </Menu.Trigger>
                    <Menu.Portal>
                      <Menu.Positioner data-test-collection-positioner="">
                        <Menu.Popup>
                          <Menu.Item
                            data-test-menu-host="blank"
                            ref={observeMenuHost("blank")}
                            onClick={() => setStep(2)}
                          >
                            Blank
                          </Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.Root>
                </View>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        );
      }

      await renderMenuKeyboard(render, <App />, {
        observeContainment: true,
        deliverFocusTransitions: true,
      });
      const dialogTrigger = screen.getByRole("button", { name: "Create" });
      await focusMenuHost(dialogTrigger);
      expectMenuFocus(dialogTrigger, false);
      await pressMenuPointer(dialogTrigger);
      await pressMenuPointer(await screen.findByRole("button", { name: "Template" }));
      await pressMenuPointer(await screen.findByRole("menuitem", { name: "Blank" }));

      await waitFor(() => {
        expect(screen.queryByRole("menuitem", { name: "Blank" })).toBeNull();
      });
      await act(async () => {});
      const dialog = screen.getByTestId("modal-dialog");
      expect(dialog).toHaveProp("role", "dialog");
      expect(screen.getByTestId("modal-dialog-portal")).toHaveProp(
        "accessibilityViewIsModal",
        true,
      );
      expect(screen.getByTestId("template-step", { includeHiddenElements: true })).toHaveStyle({
        display: "none",
      });
      expectMenuFocus(dialogTrigger, true);
    },
  );

  it("keeps focus on an input that autofocuses when the trigger is hidden as the menu closes", async () => {
    function App() {
      const [renaming, setRenaming] = React.useState(false);
      const renameRequested = React.useRef(false);
      const autofocus = React.useCallback((input: React.ComponentRef<typeof TextInput> | null) => {
        observeMenuHost("name", true)(input);
        // Fabric applies autoFocus on native mount. The test renderer has no view manager.
        input?.focus();
      }, []);

      return (
        <View>
          <Menu.Root>
            <Menu.Trigger data-test-menu-host="other" ref={observeMenuHost("other")}>
              Other
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-test-collection-positioner="">
                <Menu.Popup data-test-menu-host="other-popup" ref={observeMenuHost("other-popup")}>
                  <Menu.Item>Item</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          {renaming && (
            <TextInput
              accessibilityLabel="Name"
              autoFocus
              data-test-menu-host="name"
              ref={autofocus}
            />
          )}
          <Menu.Root
            onOpenChangeComplete={(open) => {
              if (!open && renameRequested.current) {
                renameRequested.current = false;
                setRenaming(true);
              }
            }}
          >
            <Menu.Trigger
              data-test-menu-host="actions"
              ref={observeMenuHost("actions")}
              style={renaming ? { display: "none" } : undefined}
            >
              Actions
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-test-collection-positioner="">
                <Menu.Popup>
                  <Menu.Item
                    data-test-menu-host="rename"
                    ref={observeMenuHost("rename")}
                    onClick={() => {
                      renameRequested.current = true;
                    }}
                  >
                    Rename
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </View>
      );
    }

    await renderMenuKeyboard(render, <App />, {
      observeContainment: true,
      deliverFocusTransitions: true,
    });
    const other = screen.getByRole("button", { name: "Other" });
    await focusMenuHost(other);
    await pressMenuPointer(other, true);
    await screen.findByRole("menuitem", { name: "Item" });
    await pressMenuKeys("[Escape]");
    await waitFor(() => {
      expect(screen.queryByRole("menuitem", { name: "Item" })).toBeNull();
    });
    expectMenuFocus(other, false);

    const actions = screen.getByRole("button", { name: "Actions" });
    await pressMenuPointer(actions);
    await pressMenuPointer(await screen.findByRole("menuitem", { name: "Rename" }));

    const input = await screen.findByLabelText("Name");
    await waitFor(() => {
      expect(screen.queryByRole("menuitem", { name: "Rename" })).toBeNull();
    });
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "Actions" })).toBeNull();
    expectMenuFocus(input, false);
  });
});
