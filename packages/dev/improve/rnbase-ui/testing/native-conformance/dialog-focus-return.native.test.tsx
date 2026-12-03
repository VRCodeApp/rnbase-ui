import * as React from "react";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, Pressable, Text, TextInput } from "react-native";
import {
  flushOverlayCloseFocus,
  focusFixtureInput,
  nativeBubble,
  nativeFocusObserved,
  nativePointer,
  nativePublicHost,
  placeNestedFixturePopover,
  renderUnderPortalHost,
} from "#overlay-fixture";

type Target = ReturnType<typeof screen.getByTestId>;
const hidden = { includeHiddenElements: true };

async function focusField(field: Target) {
  const blurInput = await focusFixtureInput(field);
  await nativeBubble(field, "onFocusCapture", { nativeEvent: {} });
  await nativeBubble(field, "onFocus", { nativeEvent: {} });
  expect(nativeFocusObserved(field)).toBe(true);
  return async () => {
    await blurInput();
    await nativeBubble(field, "onBlurCapture", { nativeEvent: {} });
    await nativeBubble(field, "onBlur", { nativeEvent: {} });
    expect(TextInput.State.currentlyFocusedInput()).toBeNull();
  };
}

function Confirm({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const close = React.useRef<React.ComponentRef<typeof AlertDialog.Close>>(null);
  return (
    <AlertDialog.Root open={open} onOpenChange={setOpen}>
      <AlertDialog.Portal>
        <AlertDialog.Popup testID="confirmation" initialFocus={close}>
          <AlertDialog.Close testID="go-back" ref={close}>
            Go back
          </AlertDialog.Close>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

async function closeConfirmation() {
  const control = await screen.findByTestId("go-back");
  await waitFor(() => expect(nativeFocusObserved(control)).toBe(true));
  await nativeBubble(control, "onKeyDown", { key: "Enter", nativeEvent: { key: "Enter" } });
  await waitFor(() => expect(screen.queryByTestId("go-back", hidden)).toBeNull());
  await flushOverlayCloseFocus();
}

describe("<Dialog.Popup />", () => {
  it("does not return focus to the trigger of a popover that opened by default", async () => {
    let openDialog = () => {};
    function App() {
      const [open, setOpen] = React.useState(false);
      const close = React.useRef<React.ComponentRef<typeof Dialog.Close>>(null);
      openDialog = () => setOpen(true);
      return (
        <>
          <Popover.Root defaultOpen>
            <Popover.Trigger>Tip</Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner testID="tip-positioner">
                <Popover.Popup testID="tip">
                  <Popover.Close>Got it</Popover.Close>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Portal>
              <Dialog.Popup testID="dialog" initialFocus={close}>
                <Dialog.Close ref={close} testID="close">
                  Close
                </Dialog.Close>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </>
      );
    }
    const focusRequests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    await renderUnderPortalHost(<App />);
    const tip = screen.getByRole("button", { name: "Tip" });
    await placeNestedFixturePopover("Tip", "tip");
    await fireEvent.press(screen.getByRole("button", { name: "Got it" }));
    await waitFor(() => expect(screen.queryByTestId("tip", hidden)).toBeNull());
    await flushOverlayCloseFocus();
    await nativeBubble(tip, "onBlurCapture", { nativeEvent: {} });
    await nativeBubble(tip, "onBlur", { nativeEvent: {} });
    focusRequests.mockClear();

    await act(() => openDialog());
    const control = screen.getByTestId("close");
    await waitFor(() => expect(nativeFocusObserved(control)).toBe(true));
    await nativeBubble(control, "onKeyDown", { key: "Escape", nativeEvent: { key: "Escape" } });
    await waitFor(() => expect(screen.queryByTestId("dialog", hidden)).toBeNull());
    await flushOverlayCloseFocus();
    expect(nativeFocusObserved(tip)).toBe(false);
    expect(focusRequests).not.toHaveBeenCalledWith(nativePublicHost(tip), "focus");
  });
});

describe("<Dialog.Root />", () => {
  it("returns focus into the dialog when a close confirmation opened by an outside press closes", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    const onChange = jest.fn<void, [boolean, Dialog.Root.ChangeEventDetails]>();
    function App() {
      const [open, setOpen] = React.useState(false);
      const [confirmationOpen, setConfirmationOpen] = React.useState(false);
      const [value, setValue] = React.useState("");
      return (
        <Dialog.Root
          open={open}
          onOpenChange={(next, details) => {
            if (!next && value) {
              details.cancel();
              setConfirmationOpen(true);
            } else {
              setOpen(next);
            }
            onChange(next, details);
          }}
        >
          <Dialog.Trigger>Tweet</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop testID="backdrop" />
            <Dialog.Popup testID="tweet-dialog">
              <TextInput testID="draft" multiline value={value} onChangeText={setValue} />
            </Dialog.Popup>
          </Dialog.Portal>
          <Confirm open={confirmationOpen} setOpen={setConfirmationOpen} />
        </Dialog.Root>
      );
    }
    await renderUnderPortalHost(<App />);
    await fireEvent.press(screen.getByRole("button", { name: "Tweet" }));
    expect(await screen.findByTestId("tweet-dialog")).toBeVisible();
    const field = screen.getByTestId("draft");
    const blur = await focusField(field);
    await fireEvent.changeText(field, "x");
    expect(field).toHaveProp("value", "x");
    const backdrop = screen.getByTestId("backdrop", hidden);
    await nativePointer(backdrop, "pointerDown");
    await blur();
    await fireEvent.press(backdrop, {
      nativeEvent: { type: "click", pointerType: "mouse", button: 0 },
    });
    expect(onChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "outside-press", isCanceled: true }),
    );
    expect(screen.getByTestId("tweet-dialog", hidden)).toBeOnTheScreen();
    await closeConfirmation();
    expect(screen.getByTestId("tweet-dialog")).toBeVisible();
    expect(nativeFocusObserved(field)).toBe(true);
  });

  it("does not leak a non-modal popup field into an unrelated dialog return focus", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    function App() {
      const [confirmationOpen, setConfirmationOpen] = React.useState(false);
      return (
        <>
          <Pressable testID="surface" focusable={false} onPress={() => setConfirmationOpen(true)}>
            <Text>surface</Text>
          </Pressable>
          <Dialog.Root open modal={false}>
            <Dialog.Portal>
              <Dialog.Popup testID="nonmodal">
                <TextInput testID="nonmodal-field" />
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <Confirm open={confirmationOpen} setOpen={setConfirmationOpen} />
        </>
      );
    }
    const focusRequests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    await renderUnderPortalHost(<App />);
    const field = screen.getByTestId("nonmodal-field");
    const blur = await focusField(field);
    const surface = screen.getByTestId("surface");
    await nativePointer(surface, "pointerDown");
    await blur();
    focusRequests.mockClear();
    await fireEvent.press(surface);
    await closeConfirmation();
    expect(screen.getByTestId("nonmodal")).toBeVisible();
    expect(nativeFocusObserved(field)).toBe(false);
    expect(focusRequests).not.toHaveBeenCalledWith(nativePublicHost(field), "focus");
  });
});
