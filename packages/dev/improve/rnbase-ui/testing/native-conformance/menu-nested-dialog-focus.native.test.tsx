// Install the Android view-manager boundary before loading the public packages.
import {
  expectMenuFocus,
  observeMenuHost,
  pressMenuPointer,
  renderMenuKeyboard,
  sendMenuPointer,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { View } from "react-native";

function Fixture({ alert }: { alert: boolean }) {
  const Overlay = alert ? AlertDialog : Dialog;
  const dialogTrigger = alert ? (
    <AlertDialog.Trigger />
  ) : (
    <Dialog.Trigger render={<View />} nativeButton={false} />
  );
  return (
    <Menu.Root>
      <Menu.Trigger data-test-menu-host="menu-trigger" ref={observeMenuHost("menu-trigger")}>
        Open Menu
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner data-test-collection-positioner="">
          <Menu.Popup testID="menu-popup">
            <Menu.Item>Item 1</Menu.Item>
            <Overlay.Root>
              <Menu.Item
                testID="dialog-trigger"
                data-test-menu-host="dialog-trigger"
                ref={observeMenuHost("dialog-trigger")}
                render={dialogTrigger}
                nativeButton={alert}
                closeOnClick={false}
              >
                {alert ? "Open Alert Dialog" : "Open Dialog"}
              </Menu.Item>
              <Overlay.Portal>
                {alert && <AlertDialog.Backdrop testID="alert-dialog-backdrop" />}
                <Overlay.Popup testID="dialog-popup">
                  <Overlay.Close
                    testID="dialog-close"
                    data-test-menu-host="dialog-close"
                    ref={observeMenuHost("dialog-close")}
                  >
                    Close
                  </Overlay.Close>
                </Overlay.Popup>
              </Overlay.Portal>
            </Overlay.Root>
            <Menu.Item>Item 2</Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

async function openMenu(alert: boolean) {
  await renderMenuKeyboard(render, <Fixture alert={alert} />, {
    observeContainment: true,
    deliverFocusTransitions: true,
  });
  await pressMenuPointer(screen.getByRole("button", { name: "Open Menu" }));
  return screen.findByTestId("dialog-trigger");
}

describe("<Menu.Root />", () => {
  // Both upstream rows use their own inline contained Menu.Root instead of the table fixture.
  describe.each([{ name: "contained triggers" }, { name: "detached triggers" }])(
    "when using $name",
    () => {
      describe("nested popups", () => {
        it("keeps focus in a nested alert dialog popup when the pointer leaves the triggering menu item", async () => {
          const trigger = await openMenu(true);
          await pressMenuPointer(trigger);

          const dialog = await screen.findByTestId("dialog-popup");
          const close = await screen.findByTestId("dialog-close");
          await waitFor(() => expectMenuFocus(close, false));
          expect(dialog).toContainElement(close);

          await sendMenuPointer(trigger, "pointerLeave");

          await waitFor(() => expectMenuFocus(close, false));
          expect(dialog).toContainElement(close);
          expect(
            screen.getByTestId("menu-popup", { includeHiddenElements: true }),
          ).not.toContainElement(close);
        });

        it("keeps pending focus in a nested dialog when the pointer leaves the triggering menu item", async () => {
          const trigger = await openMenu(false);
          const frameCallbacks = new Map<number, FrameRequestCallback>();
          let frameId = 0;
          const requestFrame = jest
            .spyOn(globalThis, "requestAnimationFrame")
            .mockImplementation((callback) => {
              frameId += 1;
              frameCallbacks.set(frameId, callback);
              return frameId;
            });
          const cancelFrame = jest
            .spyOn(globalThis, "cancelAnimationFrame")
            .mockImplementation((id) => {
              if (id != null) frameCallbacks.delete(id);
            });

          try {
            await pressMenuPointer(trigger);
            await act(async () => {});
            await sendMenuPointer(trigger, "pointerLeave");

            const close = await screen.findByTestId("dialog-close");
            expectMenuFocus(close, true);
            await waitFor(() => expect(frameCallbacks.size).toBeGreaterThan(0));

            await act(() => {
              const pending = [...frameCallbacks.values()];
              frameCallbacks.clear();
              for (const callback of pending) callback(performance.now());
            });

            await waitFor(() => expectMenuFocus(close, false));
            expect(
              screen.getByTestId("menu-popup", { includeHiddenElements: true }),
            ).not.toContainElement(close);
          } finally {
            requestFrame.mockRestore();
            cancelFrame.mockRestore();
          }
        });
      });
    },
  );
});
