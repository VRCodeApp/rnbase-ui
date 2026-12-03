import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { Select } from "@rnbase-ui/react/select";
import { render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { deliverPressEvent, nativeBubble } from "#overlay-fixture";
import { registerSharedHelper } from "#shared-upstream";

for (const mode of ["modal", "non-modal"]) {
  registerSharedHelper(
    "src/dialog/popup/DialogPopup.test.tsx",
    "popupFocusPropsTests",
    { Dialog },
    {
      fixtureTitle: `<Dialog.Popup /> › ${mode}`,
      nativeFile: "shared-focus.native.test.tsx",
    },
  );
}
registerSharedHelper("src/menu/popup/MenuPopup.test.tsx", "popupFocusPropsTests", { Menu });
registerSharedHelper(
  "src/popover/popup/PopoverPopup.test.tsx",
  "popupFocusPropsTests",
  { Popover },
  { nativeFile: "shared-focus.native.test.tsx" },
);
registerSharedHelper("src/select/popup/SelectPopup.test.tsx", "popupFocusPropsTests", { Select });

describe("native popup close press", () => {
  it.each([
    {
      name: "a pen release after an unrelated cancel",
      pointer: "pen",
      cancelId: 2,
      stockClick: false,
      expected: "pen",
    },
    {
      name: "a responder press after mouse cancellation",
      pointer: "mouse",
      cancelId: 1,
      stockClick: false,
      expected: "touch",
    },
    {
      name: "a stock click after an unpaired mouse down",
      pointer: "mouse",
      cancelId: 0,
      stockClick: true,
      expected: "touch",
    },
  ])(
    "preserves the activation event for $name",
    async ({ pointer, cancelId, stockClick, expected }) => {
      const finalFocus = jest.fn(() => true);
      const onOpenChange = jest.fn();
      const onClick = jest.fn();
      await render(
        <PortalHost>
          <Popover.Root defaultOpen onOpenChange={onOpenChange}>
            <Popover.Trigger>Open</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup finalFocus={finalFocus}>
                  <Popover.Close onClick={onClick}>Close</Popover.Close>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </PortalHost>,
      );
      const close = screen.getByRole("button", { name: "Close" });
      const contact = { pointerId: 1, pointerType: pointer, button: 0, isPrimary: true };
      await deliverPressEvent(close, "PointerDown", { ...contact, buttons: 1 });
      if (cancelId)
        await deliverPressEvent(close, "PointerCancel", {
          ...contact,
          pointerId: cancelId,
          buttons: 0,
        });
      if (expected === "pen")
        await deliverPressEvent(close, "PointerUp", { ...contact, buttons: 0 });
      if (stockClick) await nativeBubble(close, "onClick", { nativeEvent: {} });
      else await userEvent.setup().press(close);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange.mock.calls[0][0]).toBe(false);
      expect(onOpenChange.mock.calls[0][1].event).toBe(onClick.mock.calls[0][0].nativeEvent);
      await waitFor(() => expect(finalFocus.mock.calls).toEqual([[expected]]));
    },
  );
});
