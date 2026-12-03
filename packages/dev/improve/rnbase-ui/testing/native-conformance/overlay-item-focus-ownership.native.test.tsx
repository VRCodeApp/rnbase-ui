import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import {
  flushOverlayCloseFocus,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativeFocusObserved,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

const hidden = { includeHiddenElements: true };

describe("native focus after a popup item opens a Dialog", () => {
  it.each([
    { source: "Menu", canceled: false },
    { source: "Select", canceled: false },
    { source: "Menu", canceled: true },
    { source: "Select", canceled: true },
  ])(
    "preserves $source focus ownership when item close cancellation is $canceled",
    async ({ source, canceled }) => {
      const closeRequests = jest.fn();
      const focusRequests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
      function App() {
        const [open, setOpen] = React.useState(false);
        const close = React.useRef<React.ComponentRef<typeof Dialog.Close>>(null);
        function change(
          next: boolean,
          details: { reason: string; cancel(): void; isCanceled: boolean },
        ) {
          if (!next && details.reason === "item-press") {
            if (canceled) details.cancel();
            closeRequests(details.reason, details.isCanceled);
          }
        }
        return (
          <>
            {source === "Menu" ? (
              <Menu.Root onOpenChange={change}>
                <Menu.Trigger testID="source">Menu</Menu.Trigger>
                <Menu.Portal keepMounted>
                  <Menu.Positioner testID="positioner">
                    <Menu.Popup>
                      <Menu.Item onPress={() => setOpen(true)}>Edit</Menu.Item>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.Root>
            ) : (
              <Select.Root onOpenChange={change}>
                <Select.Trigger testID="source">Select</Select.Trigger>
                <Select.Portal>
                  <Select.Positioner testID="positioner">
                    <Select.Popup>
                      <Select.Item value="edit" onPress={() => setOpen(true)}>
                        Edit
                      </Select.Item>
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
            )}
            <Dialog.Root open={open} onOpenChange={setOpen}>
              <Dialog.Portal>
                <Dialog.Popup testID="dialog" initialFocus={close}>
                  <Dialog.Close testID="close" ref={close}>
                    Close
                  </Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </>
        );
      }

      await renderUnderPortalHost(<App />);
      const trigger = screen.getByTestId("source");
      measureNestedFixtureAnchor(trigger);
      await fireEvent.press(trigger);
      await fireEvent.layout(screen.getByTestId("positioner", hidden), {
        x: 0,
        y: 0,
        width: 132,
        height: 72,
      });
      const item = screen.getByRole(source === "Menu" ? "menuitem" : "option", { name: "Edit" });
      expect(nativeFocusObserved(trigger)).toBe(false);

      await fireEvent.press(item);
      expect(closeRequests.mock.calls).toEqual([["item-press", canceled]]);
      expect(trigger.props.accessibilityState?.expanded).toBe(canceled);
      const close = screen.getByTestId("close");
      await waitFor(() => expect(nativeFocusObserved(close)).toBe(true));
      focusRequests.mockClear();
      await nativeBubble(close, "onKeyDown", { key: "Escape", nativeEvent: { key: "Escape" } });
      await waitFor(() => expect(screen.queryByTestId("dialog", hidden)).toBeNull());
      await flushOverlayCloseFocus();
      if (canceled) {
        expect(trigger.props.accessibilityState?.expanded).toBe(true);
        expect(focusRequests).not.toHaveBeenCalledWith(nativePublicHost(trigger), "focus");
      } else {
        expect(focusRequests).toHaveBeenCalledWith(nativePublicHost(trigger), "focus");
      }
    },
  );
});
