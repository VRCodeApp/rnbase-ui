import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import {
  flushOverlayCloseFocus,
  nativePointer,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

const interactions = [
  { method: "mouse", target: "first-input" },
  { method: "touch", target: "popup" },
  { method: "keyboard", target: "first-input" },
  { method: "accessibility", target: "first-input" },
] as const;
type Method = (typeof interactions)[number]["method"];

async function openDialog(method: Method) {
  const trigger = screen.getByTestId("dialog-trigger");
  if (method === "mouse" || method === "touch") {
    await nativePointer(trigger, "pointerDown", { pointerType: method });
    await fireEvent.press(trigger, { nativeEvent: { identifier: 1 } });
  } else if (method === "keyboard") {
    // Android's focusable stock View emits this click when hardware Enter activates it.
    const host = nativePublicHost(trigger);
    await fireEvent(trigger, "click", {
      type: "click",
      target: host,
      currentTarget: host,
      nativeEvent: {},
    });
  } else {
    await fireEvent(trigger, "accessibilityAction", { nativeEvent: { actionName: "activate" } });
  }
}

function Example({ initial = "default" }: { initial?: "default" | "explicit" | "none" }) {
  const explicit = React.useRef<React.ComponentRef<typeof Input>>(null);
  return (
    <Dialog.Root>
      <Dialog.Trigger testID="dialog-trigger">Open</Dialog.Trigger>
      <Dialog.Portal keepMounted>
        <Dialog.Popup
          testID="popup"
          initialFocus={initial === "explicit" ? explicit : initial === "none" ? false : undefined}
        >
          <Input testID="disabled-input" disabled />
          <Input testID="hidden-input" style={{ display: "none" }} />
          <Input testID="untabbable-input" tabIndex={-1} />
          <Input testID="first-input" />
          <Input testID="explicit-input" ref={explicit} />
          <Dialog.Close>Close</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

describe("Dialog default native initial focus", () => {
  it.each(interactions)(
    "settles $method activation on the correct native host",
    async ({ method, target }) => {
      const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
      await renderUnderPortalHost(<Example />);
      for (let cycle = 0; cycle < 2; cycle++) {
        requests.mockClear();
        await openDialog(method);
        const popup = await screen.findByTestId("popup");
        const expected = nativePublicHost(screen.getByTestId(target));
        await waitFor(() =>
          expect(
            requests.mock.calls.some(([host, event]) => host === expected && event === "focus"),
          ).toBe(true),
        );
        expect(requests.mock.calls.filter(([, event]) => event === "focus")).toHaveLength(1);
        if (method === "touch") expect(expected === nativePublicHost(popup)).toBe(true);
        await fireEvent.press(screen.getByRole("button", { name: "Close" }));
        await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
        await flushOverlayCloseFocus();
      }
    },
  );

  it("preserves an explicit ref and explicit focus suppression", async () => {
    const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    const fixture = await renderUnderPortalHost(<Example initial="explicit" />);
    await openDialog("mouse");
    const chosen = nativePublicHost(await screen.findByTestId("explicit-input"));
    await waitFor(() =>
      expect(
        requests.mock.calls.some(([host, event]) => host === chosen && event === "focus"),
      ).toBe(true),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
    await flushOverlayCloseFocus();
    await fixture.rerender(
      <PortalHost>
        <Example key="suppressed" initial="none" />
      </PortalHost>,
    );
    requests.mockClear();
    await openDialog("mouse");
    await screen.findByTestId("popup");
    await flushOverlayCloseFocus();
    expect(requests).not.toHaveBeenCalled();
  });

  it("leaves initial focus with a nested Dialog that is already open", async () => {
    const requests = jest.spyOn(AccessibilityInfo, "sendAccessibilityEvent");
    await renderUnderPortalHost(
      <Dialog.Root>
        <Dialog.Trigger testID="dialog-trigger">Open</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Popup testID="outer-popup">
            <Input testID="outer-input" />
            <Dialog.Root defaultOpen>
              <Dialog.Portal>
                <Dialog.Popup testID="inner-popup">
                  <Input testID="inner-input" />
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>,
    );
    await openDialog("mouse");
    const inner = nativePublicHost(await screen.findByTestId("inner-popup"));
    const outer = nativePublicHost(
      screen.getByTestId("outer-input", { includeHiddenElements: true }),
    );
    await waitFor(() =>
      expect(requests.mock.calls.some(([host, event]) => host === inner && event === "focus")).toBe(
        true,
      ),
    );
    expect(requests.mock.calls.some(([host, event]) => host === outer && event === "focus")).toBe(
      false,
    );
  });
});
