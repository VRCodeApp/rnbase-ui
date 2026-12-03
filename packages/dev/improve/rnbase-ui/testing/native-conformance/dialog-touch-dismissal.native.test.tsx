import { Dialog } from "@rnbase-ui/react/dialog";
import * as React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text, View } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeBubble,
  nativePublicHost,
  renderUnderPortalHost,
} from "#overlay-fixture";

afterAll(flushOverlayCloseFocus);

async function renderDialog(modal: false | "trap-focus") {
  const onOpenChange = jest.fn<void, [boolean, Dialog.Root.ChangeEventDetails]>();
  await renderUnderPortalHost(
    <>
      <View testID="outside" />
      <Dialog.Root defaultOpen modal={modal} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Popup testID="dialog">Dialog</Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>,
  );
  const outside = screen.getByTestId("outside", { includeHiddenElements: true });
  const target = nativePublicHost(outside)._nativeTag;
  const start = { identifier: 1, pageX: 50, pageY: 50, timestamp: 1, target };
  const end = { ...start, pageY: 56, timestamp: 130 };
  const second = { ...start, identifier: 2, pageX: 70, pageY: 70 };

  async function touchStart(touches = [start]) {
    await nativeBubble(outside, "onTouchStart", { nativeEvent: { ...start, touches } });
  }
  async function touchMove(touches = [end]) {
    await nativeBubble(outside, "onTouchMove", {
      nativeEvent: { ...(touches[0] ?? end), touches },
    });
  }
  async function touchEnd(touches: (typeof start)[] = [], changedTouches = [end]) {
    await nativeBubble(outside, "onTouchEnd", {
      nativeEvent: { ...(changedTouches[0] ?? end), touches, changedTouches },
    });
  }
  async function tap() {
    await touchStart();
    await touchMove();
    expect(screen.getByTestId("dialog")).toBeVisible();
    await touchEnd();
    await waitFor(() => expect(screen.queryByTestId("dialog")).toBeNull());
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "outside-press" }),
    );
  }
  return { onOpenChange, start, end, second, touchStart, touchMove, touchEnd, tap };
}

describe("<Dialog.Root /> › touch outside press", () => {
  it("closes a non-modal dialog without a backdrop", async () => {
    const { tap } = await renderDialog(false);
    await tap();
  });

  it("closes a trap-focus dialog without a backdrop", async () => {
    const { tap } = await renderDialog("trap-focus");
    await tap();
  });

  it("keeps a nonmodal dialog open when an inside-origin contact ends outside", async () => {
    const { onOpenChange, start, touchEnd, tap } = await renderDialog(false);
    const popup = screen.getByTestId("dialog");
    await nativeBubble(popup, "onTouchStart", { nativeEvent: { ...start, touches: [start] } });
    await touchEnd();
    expect(popup).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();
    await tap();
  });

  it.each([6, 12])(
    "drops a touch from the earlier opening before processing a new contact (%s points)",
    async (distance) => {
      const changes = jest.fn();
      function App() {
        const [open, setOpen] = React.useState(true);
        return (
          <>
            <View testID="outside" />
            <Pressable testID="toggle" onPress={() => setOpen((value) => !value)}>
              <Text>Toggle</Text>
            </Pressable>
            <Dialog.Root
              open={open}
              modal={false}
              onOpenChange={(value, details) => {
                changes(value, details.reason);
                setOpen(value);
              }}
            >
              <Dialog.Portal>
                <Dialog.Popup testID="popup">Open</Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </>
        );
      }
      await renderUnderPortalHost(<App />);
      const outside = screen.getByTestId("outside");
      const source = { identifier: 1, pageX: 10, pageY: 10, timestamp: 1 };
      async function start() {
        await nativeBubble(outside, "onTouchStart", {
          nativeEvent: { ...source, touches: [source] },
        });
      }
      async function move(points: number) {
        const changed = { ...source, pageX: 10 + points, timestamp: 60 };
        await nativeBubble(outside, "onTouchMove", {
          nativeEvent: { ...changed, touches: [changed] },
        });
        return changed;
      }

      await start();
      await fireEvent.press(screen.getByTestId("toggle"));
      expect(screen.queryByTestId("popup")).toBeNull();
      await fireEvent.press(screen.getByTestId("toggle"));
      expect(screen.getByTestId("popup")).toBeVisible();
      const changed = await move(distance);
      await nativeBubble(outside, "onTouchEnd", {
        nativeEvent: { ...changed, timestamp: 130, touches: [], changedTouches: [changed] },
      });
      expect(changes).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeVisible();
      await start();
      await move(12);
      expect(changes.mock.calls).toEqual([[false, "outside-press"]]);
      expect(screen.queryByTestId("popup")).toBeNull();
    },
  );

  it("does not close when another touch is still active on touchend", async () => {
    const { onOpenChange, start, end, second, touchStart, touchMove, touchEnd, tap } =
      await renderDialog(false);
    await touchStart([start, second]);
    await touchMove([end, second]);
    await touchEnd([second]);
    expect(screen.getByTestId("dialog")).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();

    // A contact can already be in progress when the first end sample reaches this host.
    await touchStart();
    await touchEnd([second]);
    await touchEnd([], [second]);
    expect(screen.getByTestId("dialog")).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();

    await tap();
  });

  it("does not close when two touches are lifted simultaneously on touchend", async () => {
    const { onOpenChange, start, end, second, touchStart, touchMove, touchEnd, tap } =
      await renderDialog(false);
    const secondEnd = { ...second, pageY: 76, timestamp: end.timestamp };
    await touchStart([start, second]);
    await touchMove([end, secondEnd]);
    await touchEnd([], [end, secondEnd]);
    expect(screen.getByTestId("dialog")).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();

    await touchStart();
    await touchEnd([], [end, secondEnd]);
    expect(screen.getByTestId("dialog")).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();

    await tap();
  });

  it("does not close when multiple touches move past the drag dismissal threshold", async () => {
    const { onOpenChange, start, end, second, touchStart, touchMove, touchEnd, tap } =
      await renderDialog(false);
    const far = { ...end, pageY: 70 };
    const secondFar = { ...second, pageY: 90 };
    await touchStart([start, second]);
    await touchMove([far, secondFar]);
    expect(screen.getByTestId("dialog")).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();
    await touchEnd([], [far, secondFar]);
    await tap();
  });

  it("closes as soon as a single touch moves past the drag dismissal threshold", async () => {
    const { onOpenChange, start, end, second, touchStart, touchMove, touchEnd } =
      await renderDialog(false);
    const threshold = { ...end, pageY: 60 };
    const far = { ...end, pageY: 70 };

    await touchStart([start]);
    await touchMove([far, second]);
    await touchEnd([], [far]);
    expect(screen.getByTestId("dialog")).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();

    await touchStart([start]);
    await touchMove([threshold]);
    expect(screen.getByTestId("dialog")).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();

    await touchMove([far]);
    await waitFor(() => expect(screen.queryByTestId("dialog")).toBeNull());
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(
      false,
      expect.objectContaining({ reason: "outside-press" }),
    );
    await touchEnd([], [far]);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });
});
