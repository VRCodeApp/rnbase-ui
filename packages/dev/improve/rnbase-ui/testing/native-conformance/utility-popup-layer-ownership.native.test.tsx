import * as React from "react";
import { Dialog } from "@rnbase-ui/react/dialog";
import { PortalHost } from "@rnbase-ui/react/host";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Pressable, Text, View } from "react-native";
import {
  flushOverlayCloseFocus,
  nativeBubble,
  nativeOutsidePress,
  nativePublicHost,
} from "#overlay-fixture";

afterEach(flushOverlayCloseFocus);

type Node = ReturnType<typeof screen.getByTestId>;

function outsideContact(origin: Node) {
  const start = {
    identifier: 1,
    pageX: 10,
    pageY: 10,
    timestamp: 1,
    target: nativePublicHost(origin)._nativeTag,
  };
  return {
    async start() {
      await nativeBubble(origin, "onTouchStart", {
        nativeEvent: { ...start, touches: [start], changedTouches: [start] },
      });
    },
    async move(distance: number) {
      const moved = { ...start, pageX: start.pageX + distance, timestamp: 60 };
      await nativeBubble(origin, "onTouchMove", {
        nativeEvent: { ...moved, touches: [moved], changedTouches: [moved] },
      });
    },
    async release(distance: number) {
      const end = { ...start, pageX: start.pageX + distance, timestamp: 130 };
      await nativeBubble(origin, "onTouchEnd", {
        nativeEvent: { ...end, touches: [], changedTouches: [end] },
      });
    },
  };
}

type Changes = (layer: string, reason: string) => void;

function NestedHostedDialogs({ onClose }: { onClose: Changes }) {
  const [open, setOpen] = React.useState(true);
  return (
    <PortalHost>
      <Pressable testID="toggle" onPress={() => setOpen((current) => !current)}>
        <Text>Toggle inner Dialog</Text>
      </Pressable>
      <View testID="outside" />
      <Dialog.Root
        defaultOpen
        modal={false}
        onOpenChange={(next, details) => {
          if (!next) onClose("parent", details.reason);
        }}
      >
        <Dialog.Portal>
          <Dialog.Popup testID="parent-popup">
            <View testID="parent-inside" />
            <Dialog.Root
              open={open}
              modal={false}
              onOpenChange={(next, details) => {
                if (!next) onClose("child", details.reason);
                setOpen(next);
              }}
            >
              <Dialog.Portal>
                <Dialog.Popup testID="child-popup">
                  <Text>Inner Dialog</Text>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </PortalHost>
  );
}

function InlineNavigation({ onClose }: { onClose: Changes }) {
  const [child, setChild] = React.useState<string | null>("details");
  return (
    <PortalHost>
      <Pressable
        testID="toggle"
        onPress={() => setChild((current) => (current ? null : "details"))}
      >
        <Text>Toggle inline navigation</Text>
      </Pressable>
      <View testID="outside" />
      <NavigationMenu.Root
        defaultValue="catalog"
        onValueChange={(value, details) => {
          if (value === null) onClose("parent", details.reason);
        }}
      >
        <NavigationMenu.List>
          <NavigationMenu.Item value="catalog">
            <NavigationMenu.Trigger>Catalog</NavigationMenu.Trigger>
            <NavigationMenu.Content testID="parent-popup">
              <View testID="parent-inside" />
              <NavigationMenu.Root
                value={child}
                onValueChange={(value, details) => {
                  if (value === null) onClose("child", details.reason);
                  setChild(value);
                }}
              >
                <NavigationMenu.List>
                  <NavigationMenu.Item value="details">
                    <NavigationMenu.Trigger>Details</NavigationMenu.Trigger>
                    <NavigationMenu.Content testID="child-popup">
                      <NavigationMenu.Link href="#detail">Detail link</NavigationMenu.Link>
                    </NavigationMenu.Content>
                  </NavigationMenu.Item>
                </NavigationMenu.List>
                <NavigationMenu.Viewport />
              </NavigationMenu.Root>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner>
            <NavigationMenu.Popup>
              <NavigationMenu.Viewport />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    </PortalHost>
  );
}

async function replaceOpening() {
  expect(screen.getByTestId("parent-popup")).toBeVisible();
  expect(screen.getByTestId("child-popup")).toBeVisible();
  const toggle = screen.getByTestId("toggle");
  await fireEvent.press(toggle);
  expect(screen.queryByTestId("child-popup")).toBeNull();
  await fireEvent.press(toggle);
  expect(screen.getByTestId("child-popup")).toBeVisible();
}

async function dismissOneLayerAtATime(onClose: jest.Mock) {
  await nativeOutsidePress(screen.getByTestId("parent-inside"));
  expect(onClose.mock.calls).toEqual([["child", "outside-press"]]);
  expect(screen.queryByTestId("child-popup")).toBeNull();
  expect(screen.getByTestId("parent-popup")).toBeVisible();
  await nativeOutsidePress(screen.getByTestId("outside"));
  expect(onClose.mock.calls).toEqual([
    ["child", "outside-press"],
    ["parent", "outside-press"],
  ]);
  expect(screen.queryByTestId("parent-popup")).toBeNull();
}

async function renderControlledDialog() {
  const handle = Dialog.createHandle();
  const changes = jest.fn();
  let vetoClose = false;
  function App() {
    const [open, setOpen] = React.useState(true);
    return (
      <PortalHost>
        <View testID="outside" />
        <Dialog.Root
          handle={handle}
          open={open}
          modal={false}
          onOpenChange={(next, details) => {
            if (!next && vetoClose) details.cancel();
            changes(next, details.reason, details.isCanceled);
            if (!details.isCanceled) setOpen(next);
          }}
        >
          <Dialog.Portal>
            <Dialog.Popup testID="popup">Popup</Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      </PortalHost>
    );
  }
  await render(<App />);
  return {
    handle,
    changes,
    outside: screen.getByTestId("outside"),
    vetoClose() {
      vetoClose = true;
    },
    allowClose() {
      vetoClose = false;
    },
  };
}

describe("useDismiss", () => {
  describe("default options", () => {
    it.each([6, 12])(
      "does not dismiss a reopened popup when an old touch moves %s pixels and ends",
      async (distance) => {
        const onClose = jest.fn();
        await render(<NestedHostedDialogs onClose={onClose} />);
        const old = outsideContact(screen.getByTestId("outside"));
        await old.start();
        await replaceOpening();
        await old.move(distance);
        expect(onClose).not.toHaveBeenCalled();
        await old.release(distance);
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByTestId("child-popup")).toBeVisible();
        await dismissOneLayerAtATime(onClose);
      },
    );
  });

  describe("outsidePressEvent: intentional", () => {
    it("press seen before a same-batch close and reopen does not leak into the new session", async () => {
      const { handle, changes, outside } = await renderControlledDialog();
      const old = outsideContact(outside);
      const popup = nativePublicHost(screen.getByTestId("popup"));
      await old.start();
      await act(() => {
        handle.close();
        handle.open(null);
      });
      expect(changes.mock.calls).toEqual([
        [false, "imperative-action", false],
        [true, "imperative-action", false],
      ]);
      expect(nativePublicHost(screen.getByTestId("popup"))).toBe(popup);
      changes.mockClear();
      await old.release(6);
      expect(changes).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeVisible();

      await nativeOutsidePress(outside);
      expect(changes.mock.calls).toEqual([[false, "outside-press", false]]);
      expect(screen.queryByTestId("popup")).toBeNull();
    });

    it("press survives a redundant open dispatch while already open", async () => {
      const { handle, changes, outside } = await renderControlledDialog();
      const contact = outsideContact(outside);
      await contact.start();
      await act(() => handle.open(null));
      expect(changes.mock.calls).toEqual([[true, "imperative-action", false]]);
      expect(screen.getByTestId("popup")).toBeVisible();
      await contact.release(6);
      expect(changes.mock.calls).toEqual([
        [true, "imperative-action", false],
        [false, "outside-press", false],
      ]);
      expect(screen.queryByTestId("popup")).toBeNull();
    });
  });
});

describe("native overlay touch ownership", () => {
  it("preserves an in-flight contact when a controlled Dialog vetoes a close", async () => {
    const dialog = await renderControlledDialog();
    const contact = outsideContact(dialog.outside);
    await contact.start();
    dialog.vetoClose();
    await act(() => dialog.handle.close());
    expect(dialog.changes.mock.calls).toEqual([[false, "imperative-action", true]]);
    expect(screen.getByTestId("popup")).toBeVisible();
    dialog.allowClose();
    await contact.release(6);
    expect(dialog.changes.mock.calls).toEqual([
      [false, "imperative-action", true],
      [false, "outside-press", false],
    ]);
    expect(screen.queryByTestId("popup")).toBeNull();
  });

  it.each([6, 12])(
    "discards an earlier %s point contact after reopening an inline NavigationMenu",
    async (distance) => {
      const onClose = jest.fn();
      await render(<InlineNavigation onClose={onClose} />);
      const old = outsideContact(screen.getByTestId("outside"));
      await old.start();
      await replaceOpening();
      await old.move(distance);
      expect(onClose).not.toHaveBeenCalled();
      // Inline NavigationMenu uses the release threshold. Finish within it
      // even after travelling 12 points, so the layer identity must reject the contact.
      await old.release(6);
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByTestId("child-popup")).toBeVisible();
      await dismissOneLayerAtATime(onClose);
    },
  );

  it("rejects touches from an unrelated PortalHost and still accepts touches at the owning host", async () => {
    const onClose = jest.fn();
    await render(
      <>
        {["first", "second"].map((id) => (
          <PortalHost key={id}>
            <View testID={id + "-outside"} />
            <Dialog.Root
              defaultOpen
              modal={false}
              onOpenChange={(next, details) => {
                if (!next) onClose(id, details.reason);
              }}
            >
              <Dialog.Portal>
                <Dialog.Popup testID={id + "-popup"}>
                  <Text>{id}</Text>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </PortalHost>
        ))}
      </>,
    );
    expect(screen.getByTestId("first-popup")).toBeVisible();
    expect(screen.getByTestId("second-popup")).toBeVisible();
    await nativeOutsidePress(screen.getByTestId("first-outside"));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByTestId("first-popup")).toBeVisible();
    expect(screen.getByTestId("second-popup")).toBeVisible();
    await nativeOutsidePress(screen.getByTestId("second-outside"));
    expect(onClose.mock.calls).toEqual([["second", "outside-press"]]);
    expect(screen.queryByTestId("second-popup")).toBeNull();
    expect(screen.getByTestId("first-popup")).toBeVisible();
    await nativeOutsidePress(screen.getByTestId("first-outside"));
    expect(onClose.mock.calls).toEqual([
      ["second", "outside-press"],
      ["first", "outside-press"],
    ]);
    expect(screen.queryByTestId("first-popup")).toBeNull();
  });
});
