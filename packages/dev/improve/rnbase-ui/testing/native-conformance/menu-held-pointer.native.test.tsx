import { collectionAnchor } from "#collection-fixture";
import {
  expectMenuFocus,
  observeMenuHost,
  pressMenuKeys,
  renderMenuKeyboard,
} from "#menu-keyboard-fixture";
import { internalBackdropPressTarget, nativePublicHost } from "#overlay-fixture";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useMemo, useState, type ReactNode } from "react";
import { View } from "react-native";

const { queryNativeRole } = require("#fixture");

const { collectionKeyEvent } = require("#collection-fixture");

type Node = ReturnType<typeof screen.getByTestId>;
type Point = readonly [number, number];
type Phase =
  | "PointerDown"
  | "PointerMove"
  | "PointerEnter"
  | "PointerUp"
  | "PointerCancel"
  | "Click";
const origin = [60, 95] as const;
const secondItem = [65, 158] as const;
const noCollision = { side: "none", align: "none" } as const;

async function mouse(target: Node | string, phase: Phase, point: Point, pointerId = 1) {
  const node =
    typeof target === "string"
      ? screen.getByTestId(target, { includeHiddenElements: true })
      : target;
  const [x, y] = point;
  const released = phase === "PointerUp" || phase === "PointerCancel" || phase === "Click";
  const event = collectionKeyEvent({ target: nativePublicHost(node) });
  event.type = phase.toLowerCase();
  const nativeEvent = {
    pointerType: "mouse",
    pointerId,
    button: phase === "PointerDown" || phase === "PointerUp" || phase === "Click" ? 0 : -1,
    buttons: released ? 0 : 1,
    isPrimary: true,
    clientX: x,
    clientY: y,
    screenX: x,
    screenY: y,
    pageX: x,
    pageY: y,
    detail: 0,
    timeStamp: Date.now(),
  };
  event.nativeEvent = nativeEvent;
  const path: Node[] = [];
  for (let host: Node | null = node; host; host = host.parent) path.push(host);
  await act(() => {
    for (const [order, handler] of [
      [path.slice().reverse(), `on${phase}Capture`],
      [path, `on${phase}`],
    ] as const) {
      for (const host of order) {
        if (event.isPropagationStopped()) return;
        if (typeof host.props[handler] === "function") {
          event.currentTarget = nativePublicHost(host);
          host.props[handler](event);
        }
      }
    }
  });
  return nativeEvent;
}

async function press(target: string, [pageX, pageY]: Point) {
  const node = screen.getByTestId(target);
  const host = nativePublicHost(node);
  const event = collectionKeyEvent({ target: host, currentTarget: host });
  const contact = { identifier: 0, pageX, pageY, timestamp: Date.now() };
  event.type = "responderRelease";
  event.nativeEvent = { ...contact, touches: [], changedTouches: [contact] };
  await fireEvent.press(node, event);
  return event.nativeEvent;
}

const advance = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

async function startHeld(view: { layoutNewPositioners(): Promise<void> }, trigger = "trigger") {
  const opening = await mouse(trigger, "PointerDown", origin);
  const positioner = await screen.findByTestId("positioner");
  await view.layoutNewPositioners();
  await waitFor(() => expect(positioner).toHaveStyle({ left: 40, top: 112 }));
  return opening;
}

async function closed(id = "popup") {
  await waitFor(() => expect(screen.queryByTestId(id) === null).toBe(true));
}

function Popup({
  children,
  finalFocus,
  keepMounted,
}: {
  children: ReactNode;
  finalFocus?: Menu.Popup.Props["finalFocus"];
  keepMounted?: boolean;
}) {
  return (
    <Menu.Portal keepMounted={keepMounted}>
      <Menu.Positioner
        anchor={collectionAnchor}
        side="bottom"
        align="start"
        collisionAvoidance={noCollision}
        data-test-collection-positioner=""
        testID="positioner"
      >
        <Menu.Popup
          ref={observeMenuHost("popup")}
          data-test-menu-host="popup"
          testID="popup"
          finalFocus={finalFocus}
        >
          {children}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  );
}

function Items({
  onClick,
  disabled,
  checkbox,
}: {
  onClick?: Menu.Item.Props["onClick"];
  disabled?: boolean;
  checkbox?: boolean;
}) {
  return (
    <>
      <Menu.Item ref={observeMenuHost("one")} data-test-menu-host="one" testID="one">
        One
      </Menu.Item>
      {checkbox ? (
        <Menu.CheckboxItem ref={observeMenuHost("two")} data-test-menu-host="two" testID="two">
          Two
        </Menu.CheckboxItem>
      ) : (
        <Menu.Item
          ref={observeMenuHost("two")}
          data-test-menu-host="two"
          testID="two"
          disabled={disabled}
          onClick={onClick}
        >
          Two
        </Menu.Item>
      )}
      <Menu.Item ref={observeMenuHost("three")} data-test-menu-host="three" testID="three">
        Three
      </Menu.Item>
    </>
  );
}

function TestMenu({
  onOpenChange,
  children,
  highlightItemOnHover,
  finalFocus,
  detached = false,
}: {
  onOpenChange?: Menu.Root.Props["onOpenChange"];
  children: ReactNode;
  highlightItemOnHover?: boolean;
  finalFocus?: Menu.Popup.Props["finalFocus"];
  detached?: boolean;
}) {
  const handle = useMemo(() => Menu.createHandle(), []);
  const trigger = (
    <Menu.Trigger
      handle={detached ? handle : undefined}
      ref={observeMenuHost("trigger")}
      data-test-menu-host="trigger"
      testID="trigger"
    >
      Toggle
    </Menu.Trigger>
  );
  return (
    <>
      {detached && trigger}
      <Menu.Root
        handle={detached ? handle : undefined}
        onOpenChange={onOpenChange}
        highlightItemOnHover={highlightItemOnHover}
      >
        {!detached && trigger}
        <Popup finalFocus={finalFocus}>{children}</Popup>
      </Menu.Root>
    </>
  );
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("<Menu.Root />", () => {
  describe.each([{ name: "contained triggers" }, { name: "detached triggers" }])(
    "when using $name",
    ({ name }) => {
      describe("mouse interaction", () => {
        it("triggers a menu item and closes the menu on click, drag, release", async () => {
          const onClick = jest.fn();
          const onOpenChange = jest.fn();
          const view = await renderMenuKeyboard(
            render,
            <TestMenu onOpenChange={onOpenChange} detached={name === "detached triggers"}>
              <Items onClick={onClick} />
            </TestMenu>,
          );
          const opening = await startHeld(view);
          await advance(200);
          const release = await mouse("two", "PointerUp", secondItem);
          await closed();
          expect(onClick).toHaveBeenCalledTimes(1);
          expect(onClick.mock.lastCall?.[0].nativeEvent).toBe(release);
          expect(onOpenChange.mock.calls).toEqual([
            [true, expect.objectContaining({ reason: "trigger-press", event: opening })],
            [false, expect.objectContaining({ reason: "item-press", event: release })],
          ]);
        });

        it("continues arrow navigation from a checkbox item selected by drag release", async () => {
          const view = await renderMenuKeyboard(
            render,
            <TestMenu>
              <Items checkbox />
            </TestMenu>,
          );
          await startHeld(view);
          await waitFor(() => expectMenuFocus(screen.getByTestId("one")));
          await advance(200);
          await mouse("two", "PointerUp", secondItem);

          const checkbox = screen.getByRole("checkbox", { name: "Two" });
          expect(checkbox).toHaveProp(
            "accessibilityState",
            expect.objectContaining({ checked: true }),
          );
          await press("two", secondItem);
          expect(checkbox).toHaveProp(
            "accessibilityState",
            expect.objectContaining({ checked: true }),
          );
          expectMenuFocus(checkbox);
          expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen();
          await pressMenuKeys("{ArrowDown}");
          expectMenuFocus(screen.getByTestId("three"));
        });

        it("focuses a disabled item on drag release without activating it", async () => {
          const onClick = jest.fn();
          const view = await renderMenuKeyboard(
            render,
            <TestMenu highlightItemOnHover={false}>
              <Items disabled onClick={onClick} />
            </TestMenu>,
          );
          await startHeld(view);
          await waitFor(() => expectMenuFocus(screen.getByTestId("one")));
          await mouse("two", "PointerMove", secondItem);
          expectMenuFocus(screen.getByTestId("one"));

          await advance(200);
          await mouse("two", "PointerUp", secondItem);
          expectMenuFocus(screen.getByTestId("two"));
          expect(onClick).not.toHaveBeenCalled();
          expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen();
        });

        it("closes the menu on click, drag outside, release", async () => {
          const onOpenChange = jest.fn();
          const view = await renderMenuKeyboard(
            render,
            <TestMenu onOpenChange={onOpenChange} detached={name === "detached triggers"}>
              <Items />
            </TestMenu>,
          );
          const opening = await startHeld(view);
          const backdrop = internalBackdropPressTarget(screen.getByTestId("positioner"));
          const outside = [12, 34] as const;
          await mouse(backdrop, "PointerMove", outside);
          const release = await mouse(backdrop, "PointerUp", outside);

          await closed();
          expect(onOpenChange.mock.calls).toEqual([
            [true, expect.objectContaining({ reason: "trigger-press", event: opening })],
            [false, expect.objectContaining({ reason: "cancel-open", event: release })],
          ]);
        });
      });
    },
  );

  describe("opening a dialog from an item", () => {
    it("keeps the dialog open after a press-drag-release activation", async () => {
      const dialogChange = jest.fn();
      const itemClick = jest.fn();
      function App() {
        const [open, setOpen] = useState(false);
        return (
          <View testID="common-ancestor">
            <Menu.Root>
              <Menu.Trigger testID="trigger">Open menu</Menu.Trigger>
              <Popup keepMounted>
                <Menu.Item
                  testID="action"
                  onClick={(event) => {
                    itemClick(event);
                    setOpen(true);
                  }}
                >
                  Open dialog
                </Menu.Item>
              </Popup>
            </Menu.Root>
            <Dialog.Root open={open} onOpenChange={dialogChange}>
              <Dialog.Portal>
                <Dialog.Backdrop />
                <Dialog.Popup testID="dialog">Dialog</Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
          </View>
        );
      }
      const view = await renderMenuKeyboard(render, <App />);
      await startHeld(view);
      await advance(200);
      await mouse("action", "PointerMove", [65, 133]);
      const release = await mouse("action", "PointerUp", [65, 133]);
      await closed();
      expect(screen.getByTestId("dialog")).toBeOnTheScreen();
      expect(itemClick).toHaveBeenCalledTimes(1);
      expect(itemClick.mock.lastCall?.[0].nativeEvent).toBe(release);

      await mouse("common-ancestor", "Click", [65, 133]);
      expect(screen.getByTestId("dialog")).toBeOnTheScreen();
      expect(dialogChange).not.toHaveBeenCalled();
    });
  });
});

describe("<Menu.Popup />", () => {
  describe("prop: finalFocus", () => {
    it("receives the mouse interaction type after a drag-release item selection", async () => {
      const finalFocus = jest.fn(() => true);
      const view = await renderMenuKeyboard(
        render,
        <TestMenu finalFocus={finalFocus}>
          <Menu.Item testID="action">Close</Menu.Item>
        </TestMenu>,
      );
      await startHeld(view);
      await advance(200);
      await mouse("action", "PointerUp", [65, 133]);

      await closed();
      await advance(40);
      expect(finalFocus).toHaveBeenLastCalledWith("mouse");
    });
  });
});

describe("<MenuRoot />", () => {
  describe("nested menus", () => {
    describe.each([{ mode: "contained" }, { mode: "detached" }])(
      "with $mode triggers",
      ({ mode }) => {
        it("selects nested items with click, drag, release", async () => {
          const onClick = jest.fn();
          const onOpenChange = jest.fn();
          const subChange = jest.fn();
          function App() {
            const handle = useMemo(() => Menu.createHandle(), []);
            const triggers = (
              <>
                <Menu.Trigger
                  handle={mode === "detached" ? handle : undefined}
                  testID="trigger-one"
                >
                  Trigger 1
                </Menu.Trigger>
                <Menu.Trigger
                  handle={mode === "detached" ? handle : undefined}
                  testID="trigger-two"
                >
                  Trigger 2
                </Menu.Trigger>
              </>
            );
            return (
              <>
                {mode === "detached" && triggers}
                <Menu.Root
                  handle={mode === "detached" ? handle : undefined}
                  onOpenChange={onOpenChange}
                >
                  {mode === "contained" && triggers}
                  <Popup>
                    <Menu.Item>Item 1</Menu.Item>
                    <Menu.SubmenuRoot onOpenChange={subChange}>
                      <Menu.SubmenuTrigger testID="more">More</Menu.SubmenuTrigger>
                      <Menu.Portal>
                        <Menu.Positioner
                          testID="submenu-positioner"
                          data-test-collection-positioner=""
                          side="right"
                          align="start"
                          anchor={{ measureInWindow: (receive) => receive(100, 136, 80, 30) }}
                          collisionAvoidance={noCollision}
                        >
                          <Menu.Popup testID="submenu">
                            <Menu.Item testID="nested" onClick={onClick}>
                              Nested Action
                            </Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.SubmenuRoot>
                  </Popup>
                </Menu.Root>
              </>
            );
          }
          const view = await renderMenuKeyboard(render, <App />);
          await startHeld(view, "trigger-one");
          await mouse("more", "PointerEnter", [90, 151]);
          await mouse("more", "PointerMove", [90, 151]);
          await screen.findByTestId("submenu");
          await view.layoutNewPositioners();
          await waitFor(() =>
            expect(screen.getByTestId("submenu-positioner")).toHaveStyle({ left: 180, top: 136 }),
          );
          await advance(200);
          const release = await mouse("nested", "PointerUp", [200, 151]);

          await closed("submenu");
          await closed();
          expect(onClick).toHaveBeenCalledTimes(1);
          expect(onClick.mock.lastCall?.[0].nativeEvent).toBe(release);
          for (const change of [onOpenChange, subChange]) {
            expect(change).toHaveBeenLastCalledWith(
              false,
              expect.objectContaining({ reason: "item-press", event: release }),
            );
          }
          await fireEvent.press(screen.getByTestId("trigger-two"), { nativeEvent: {} });
          await screen.findByTestId("popup");
          expect(screen.getByTestId("trigger-two")).toHaveProp("data-popup-open", "");
        });
      },
    );
  });
});

describe("native Menu held primary pointer", () => {
  it("ignores an early cross-host release and its click, then allows a new item press", async () => {
    const onClick = jest.fn();
    const view = await renderMenuKeyboard(
      render,
      <TestMenu>
        <Items onClick={onClick} />
      </TestMenu>,
    );
    const opening = await startHeld(view);
    await advance(199 - (Date.now() - opening.timeStamp));
    await mouse("two", "PointerUp", secondItem);
    await press("two", secondItem);
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByTestId("popup")).toBeOnTheScreen();

    await mouse("two", "PointerDown", secondItem);
    await mouse("two", "PointerUp", secondItem);
    const click = await press("two", secondItem);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick.mock.lastCall?.[0].nativeEvent).toMatchObject(click);
    await closed();
  });

  it("keeps an opening contact armed when another pointer is released", async () => {
    const onClick = jest.fn();
    const view = await renderMenuKeyboard(
      render,
      <TestMenu>
        <Items onClick={onClick} />
      </TestMenu>,
    );
    const opening = await startHeld(view);
    await advance(200 - (Date.now() - opening.timeStamp));
    await mouse("two", "PointerUp", secondItem, 2);
    expect(onClick).not.toHaveBeenCalled();
    const release = await mouse("two", "PointerUp", secondItem);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick.mock.lastCall?.[0].nativeEvent).toBe(release);
    await closed();
  });

  it("disarms the opening contact after pointer cancellation", async () => {
    const onClick = jest.fn();
    const view = await renderMenuKeyboard(
      render,
      <TestMenu>
        <Items onClick={onClick} />
      </TestMenu>,
    );
    await startHeld(view);
    await mouse("trigger", "PointerCancel", origin);
    await advance(200);
    await mouse("two", "PointerUp", secondItem);
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
  });

  it("does not cancel a stationary opening contact released on a backdrop region", async () => {
    const onOpenChange = jest.fn();
    const view = await renderMenuKeyboard(
      render,
      <TestMenu onOpenChange={onOpenChange}>
        <Items />
      </TestMenu>,
    );
    await startHeld(view);
    const backdrop = internalBackdropPressTarget(screen.getByTestId("positioner"));
    await mouse(backdrop, "PointerUp", origin);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
    await advance(200);
    await mouse("two", "PointerUp", secondItem);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
  });

  it("keeps the menu open on the opening trigger click and closes on a separate click", async () => {
    const onOpenChange = jest.fn();
    const view = await renderMenuKeyboard(
      render,
      <TestMenu onOpenChange={onOpenChange}>
        <Items />
      </TestMenu>,
    );
    await startHeld(view);
    await mouse("trigger", "PointerUp", origin);
    await press("trigger", origin);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("popup")).toBeOnTheScreen();
    await mouse("trigger", "PointerDown", origin);
    await mouse("trigger", "PointerUp", origin);
    await press("trigger", origin);
    await closed();
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });
});
