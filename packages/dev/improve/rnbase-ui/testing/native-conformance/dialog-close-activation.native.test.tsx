import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { screen, waitFor } from "@testing-library/react-native";
import { nativeBubble, nativePublicHost, renderUnderPortalHost } from "#overlay-fixture";

function RetainedDialog({
  open,
  onClick,
  onOpenChange,
}: { open: boolean } & Pick<Dialog.Close.Props, "onClick"> &
  Pick<Dialog.Root.Props, "onOpenChange">) {
  return (
    <Dialog.Root open={open} modal={false} onOpenChange={onOpenChange}>
      <Dialog.Portal keepMounted>
        <Dialog.Popup>
          <Dialog.Close onClick={onClick}>Close</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const close = (includeHiddenElements = false) =>
  screen.getByRole("button", { name: "Close", includeHiddenElements });

async function deliverClick(target: ReturnType<typeof close>) {
  const host = nativePublicHost(target);
  const nativeEvent = { target: host._nativeTag };
  // Deliver at the host listener, as the pinned direct DOM click does.
  const event = { type: "click", target: host, nativeEvent };
  await nativeBubble(target, "onClick", event);
  return nativeEvent;
}

describe("<Dialog.Close />", () => {
  it("does not request another close when clicked after the dialog has closed", async () => {
    const onOpenChange = jest.fn();
    const onClick = jest.fn();
    await renderUnderPortalHost(
      <RetainedDialog open={false} onOpenChange={onOpenChange} onClick={onClick} />,
    );

    const retained = close(true);
    expect(retained).not.toBeVisible();
    const activation = await deliverClick(retained);

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick.mock.calls[0]![0].nativeEvent).toBe(activation);
    expect(onOpenChange).toHaveBeenCalledTimes(0);
  });

  it("delivers each activation on the same Close host across a real close and reopen", async () => {
    const onOpenChange = jest.fn();
    const onClick = jest.fn();
    const fixture = await renderUnderPortalHost(
      <RetainedDialog open onOpenChange={onOpenChange} onClick={onClick} />,
    );
    const host = nativePublicHost(close());

    const firstActivation = await deliverClick(close());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "close-press", event: firstActivation }),
    );

    await fixture.setProps({ open: false });
    await waitFor(() => expect(close(true)).not.toBeVisible());
    expect(nativePublicHost(close(true)) === host).toBe(true);
    await deliverClick(close(true));
    expect(onClick).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenCalledTimes(1);

    await fixture.setProps({ open: true });
    expect(nativePublicHost(close()) === host).toBe(true);
    const nextActivation = await deliverClick(close());
    expect(onClick).toHaveBeenCalledTimes(3);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenLastCalledWith(
      false,
      expect.objectContaining({ reason: "close-press", event: nextActivation }),
    );
  });
});
