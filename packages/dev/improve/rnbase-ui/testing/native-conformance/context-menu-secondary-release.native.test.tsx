import { nativeBubble } from "#overlay-fixture";
import { ContextMenu } from "@rnbase-ui/react/context-menu";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { platform } from "@rnbase-ui/utils/platform";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { View, type PointerEvent } from "react-native";

async function secondaryPointer(
  target: string,
  phase: "Down" | "Enter" | "Move" | "Up" | "Cancel",
  x: number,
  y: number,
  pointerId = 1,
) {
  const nativeEvent = {
    pointerType: "mouse",
    pointerId,
    clientX: x,
    clientY: y,
    pageX: x,
    pageY: y,
    button: phase === "Down" || phase === "Up" ? 2 : -1,
    buttons: phase === "Up" || phase === "Cancel" ? 0 : 2,
  } satisfies Pick<
    PointerEvent["nativeEvent"],
    "pointerId" | "pointerType" | "clientX" | "clientY" | "pageX" | "pageY" | "button" | "buttons"
  >;
  await nativeBubble(
    screen.getByTestId(target, { includeHiddenElements: true }),
    `onPointer${phase}`,
    { nativeEvent },
  );
  return nativeEvent;
}

function ActionMenu({
  onOpenChange,
  alignOffset = 0,
  itemProps,
  onOutsideMove,
}: {
  onOpenChange?: ContextMenu.Root.Props["onOpenChange"];
  alignOffset?: number;
  itemProps?: ContextMenu.Item.Props;
  onOutsideMove?: (event: PointerEvent) => void;
}) {
  return (
    <PortalHost>
      <View testID="outside" onPointerMove={onOutsideMove} />
      <ContextMenu.Root onOpenChange={onOpenChange}>
        <ContextMenu.Trigger testID="surface">Surface</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner testID="positioner" alignOffset={alignOffset}>
            <ContextMenu.Popup testID="popup">
              <ContextMenu.Item {...itemProps} testID="action">
                Action
              </ContextMenu.Item>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    </PortalHost>
  );
}

function NestedMenu({
  defaultOpen = false,
  rootOnOpenChange,
  submenuOnOpenChange,
}: {
  defaultOpen?: boolean;
  rootOnOpenChange?: ContextMenu.Root.Props["onOpenChange"];
  submenuOnOpenChange: ContextMenu.SubmenuRoot.Props["onOpenChange"];
}) {
  return (
    <PortalHost>
      <View testID="outside" />
      <ContextMenu.Root onOpenChange={rootOnOpenChange}>
        <ContextMenu.Trigger testID="surface">Surface</ContextMenu.Trigger>
        <ContextMenu.Portal>
          <ContextMenu.Positioner>
            <ContextMenu.Popup testID="popup">
              <ContextMenu.SubmenuRoot defaultOpen={defaultOpen} onOpenChange={submenuOnOpenChange}>
                <ContextMenu.SubmenuTrigger
                  testID="submenu-trigger"
                  delay={defaultOpen ? 1 : undefined}
                  openOnHover={defaultOpen ? undefined : false}
                >
                  More options
                </ContextMenu.SubmenuTrigger>
                <ContextMenu.Portal>
                  <ContextMenu.Positioner>
                    <ContextMenu.Popup testID="submenu-popup">
                      <ContextMenu.Item testID="deep-action">Deep action</ContextMenu.Item>
                    </ContextMenu.Popup>
                  </ContextMenu.Positioner>
                </ContextMenu.Portal>
              </ContextMenu.SubmenuRoot>
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
    </PortalHost>
  );
}

async function expectClosed(...popupIds: string[]) {
  await waitFor(() => {
    for (const id of popupIds) expect(screen.queryByTestId(id) === null).toBe(true);
  });
}

async function expectPosition(left: number, top: number) {
  const positioner = screen.getByTestId("positioner");
  await fireEvent.layout(positioner, { x: 0, y: 0, width: 80, height: 40 });
  await waitFor(() => expect(positioner).toHaveStyle({ left, top }));
}

beforeEach(() => {
  jest.replaceProperty(platform.os, "mac", true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("<ContextMenu.Root />", () => {
  describe("interactions", () => {
    it("closes nested submenus when releasing the context menu pointer over an item", async () => {
      const rootOnOpenChange = jest.fn();
      const submenuOnOpenChange = jest.fn();
      await render(<NestedMenu defaultOpen {...{ rootOnOpenChange, submenuOnOpenChange }} />);
      await secondaryPointer("surface", "Down", 10, 10);
      await screen.findByTestId("popup");
      await secondaryPointer("submenu-trigger", "Enter", 10, 10);
      await screen.findByTestId("submenu-popup");

      const release = await secondaryPointer("deep-action", "Up", 0, 0);
      await expectClosed("submenu-popup", "popup");
      for (const onOpenChange of [submenuOnOpenChange, rootOnOpenChange]) {
        expect(onOpenChange).toHaveBeenLastCalledWith(
          false,
          expect.objectContaining({ reason: "item-press" }),
        );
        expect(onOpenChange.mock.lastCall?.[1].event).toBe(release);
      }
    });

    it("does not activate a submenu trigger when releasing the context menu pointer over it", async () => {
      const submenuOnOpenChange = jest.fn();
      await render(<NestedMenu submenuOnOpenChange={submenuOnOpenChange} />);
      await secondaryPointer("surface", "Down", 20, 20);
      await screen.findByTestId("popup");

      await secondaryPointer("outside", "Move", 24, 24);
      await secondaryPointer("submenu-trigger", "Up", 24, 24);
      expect(screen.queryByTestId("submenu-popup")).toBeNull();
      expect(submenuOnOpenChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
    });

    async function checkStationaryRelease(point: number, alignOffset: number) {
      const onOpenChange = jest.fn();
      const onClick = jest.fn();
      await render(<ActionMenu {...{ onOpenChange, alignOffset }} itemProps={{ onClick }} />);
      await secondaryPointer("surface", "Down", point, point);
      await screen.findByTestId("popup");
      await expectPosition(point + alignOffset, point - 5);
      await secondaryPointer("action", "Up", point, point);
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onClick).not.toHaveBeenCalled();
    }

    it("ignores mouseup directly under the cursor when the context menu spawns there", async () => {
      await checkStationaryRelease(12, 0);
    });

    it("ignores mouseup directly under the cursor when alignOffset is negative", async () => {
      await checkStationaryRelease(18, -5);
    });

    it("allows mouseup after leaving the initial cursor point", async () => {
      const onOpenChange = jest.fn();
      const onClick = jest.fn();
      const onOutsideMove = jest.fn();
      await render(<ActionMenu {...{ onOpenChange, onOutsideMove }} itemProps={{ onClick }} />);
      const opening = await secondaryPointer("surface", "Down", 20, 20);
      await screen.findByTestId("popup");
      expect(onOpenChange.mock.lastCall?.[1].event).toBe(opening);

      const move = await secondaryPointer("outside", "Move", 24, 24);
      expect(onOutsideMove.mock.lastCall?.[0].nativeEvent).toBe(move);
      const release = await secondaryPointer("action", "Up", 24, 24);
      await expectClosed("popup");
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "item-press" }),
      );
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onClick.mock.lastCall?.[0].nativeEvent).toBe(release);
      expect(onOpenChange.mock.lastCall?.[1].event).toBe(release);
    });
  });
});

describe("native ContextMenu secondary release", () => {
  it.each([
    { input: "secondary pointer", left: 20, top: 15 },
    { input: "long press", left: 20, top: 25 },
  ])("measures the virtual anchor for $input", async ({ input, left, top }) => {
    const onClick = jest.fn();
    await render(<ActionMenu itemProps={{ onClick }} />);
    if (input === "secondary pointer") await secondaryPointer("surface", "Down", 20, 20);
    else {
      await fireEvent(screen.getByTestId("surface"), "longPress", {
        nativeEvent: { pageX: 20, pageY: 20, touches: [] },
        preventDefault: jest.fn(),
        stopPropagation: jest.fn(),
      });
    }
    await screen.findByTestId("popup");
    await expectPosition(left, top);
    if (input === "long press") {
      await secondaryPointer("action", "Up", 24, 24);
      expect(onClick).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId("action"), { nativeEvent: {} });
      await expectClosed("popup");
    }
  });

  it("keeps the opening contact armed when another pointer is released", async () => {
    const onClick = jest.fn();
    await render(<ActionMenu itemProps={{ onClick }} />);
    await secondaryPointer("surface", "Down", 20, 20);
    await screen.findByTestId("popup");
    await secondaryPointer("action", "Up", 24, 24, 2);
    expect(onClick).not.toHaveBeenCalled();

    await secondaryPointer("action", "Up", 24, 24);
    await expectClosed("popup");
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    { ending: "within one point", target: "action", phase: "Up", x: 21, y: 19 },
    { ending: "back on the trigger", target: "surface", phase: "Up", x: 24, y: 24 },
    { ending: "canceled on the item", target: "action", phase: "Cancel", x: 24, y: 24 },
  ] as const)(
    "disarms the opening contact after it ends $ending",
    async ({ target, phase, x, y }) => {
      const onClick = jest.fn();
      await render(<ActionMenu itemProps={{ onClick }} />);
      await secondaryPointer("surface", "Down", 20, 20);
      await screen.findByTestId("popup");

      await secondaryPointer(target, phase, x, y);
      await secondaryPointer("action", "Up", 26, 26);
      expect(onClick).not.toHaveBeenCalled();
      expect(screen.getByTestId("popup")).toBeOnTheScreen();
    },
  );

  it("lets the public pointer-up handler veto item activation", async () => {
    const onClick = jest.fn();
    const onPointerUp = jest.fn(
      (event: Parameters<NonNullable<ContextMenu.Item.Props["onPointerUp"]>>[0]) => {
        event.preventDefault();
      },
    );
    await render(<ActionMenu itemProps={{ onClick, onPointerUp }} />);
    await secondaryPointer("surface", "Down", 20, 20);
    await screen.findByTestId("popup");

    const release = await secondaryPointer("action", "Up", 24, 24);
    expect(onPointerUp).toHaveBeenCalledTimes(1);
    expect(onPointerUp.mock.lastCall?.[0].nativeEvent).toBe(release);
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
  });

  it("honors closeOnClick and does not activate twice on a repeated release", async () => {
    const onClick = jest.fn();
    await render(<ActionMenu itemProps={{ onClick, closeOnClick: false }} />);
    await secondaryPointer("surface", "Down", 20, 20);
    await screen.findByTestId("popup");

    await secondaryPointer("action", "Up", 24, 24);
    await secondaryPointer("action", "Up", 24, 24);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
  });

  it("does not activate an ordinary Menu item on a secondary release", async () => {
    const onClick = jest.fn();
    await render(
      <PortalHost>
        <Menu.Root defaultOpen>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup testID="popup">
                <Menu.Item onClick={onClick} testID="action">
                  Action
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </PortalHost>,
    );
    await secondaryPointer("action", "Up", 24, 24);
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
  });
});
