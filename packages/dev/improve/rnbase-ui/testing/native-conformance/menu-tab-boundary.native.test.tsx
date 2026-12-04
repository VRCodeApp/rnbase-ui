import {
  expectMenuFocus,
  focusMenuHost,
  hasMenuKeyBinding,
  hoverMenuPointer,
  observeMenuHost,
  pressBoundMenuTab,
  pressMenuKeys,
  pressMenuPointer,
  renderMenuKeyboard,
  requestMenuHostFocus,
  waitMenuFrame,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { TextInput } from "react-native";

const focusDelivery = { observeContainment: true, deliverFocusTransitions: true };
const triggerVariants = [{ name: "contained triggers" }, { name: "detached triggers" }];

function Outside({ id }: { id: string }) {
  return <TextInput ref={observeMenuHost(id, true)} testID={id} data-test-menu-host={id} />;
}

function Fixture({
  detached,
  modal,
  keepMounted,
  actionsRef,
  onOpenChange,
  onSubmenuOpenChange,
}: {
  detached: boolean;
  modal?: boolean;
  keepMounted?: boolean;
  actionsRef?: Menu.Root.Props["actionsRef"];
  onOpenChange?: Menu.Root.Props["onOpenChange"];
  onSubmenuOpenChange?: Menu.Root.Props["onOpenChange"];
}) {
  const [handle] = React.useState(() => Menu.createHandle());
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
      <Outside id="before" />
      <Menu.Root
        handle={detached ? handle : undefined}
        modal={modal}
        actionsRef={actionsRef}
        onOpenChange={onOpenChange}
      >
        {!detached && trigger}
        <Menu.Portal keepMounted={keepMounted}>
          <Menu.Positioner data-test-collection-positioner="">
            <Menu.Popup testID="menu" ref={observeMenuHost("menu")} data-test-menu-host="menu">
              <Menu.Item
                ref={observeMenuHost("item-1")}
                data-test-menu-host="item-1"
                testID="item-1"
              >
                Item 1
              </Menu.Item>
              <Menu.Item>Item 2</Menu.Item>
              <Menu.Item disabled>Item 3</Menu.Item>
              <Menu.SubmenuRoot onOpenChange={onSubmenuOpenChange}>
                <Menu.SubmenuTrigger
                  data-test-menu-host="submenu-trigger"
                  ref={observeMenuHost("submenu-trigger")}
                  testID="submenu-trigger"
                >
                  Item 4
                </Menu.SubmenuTrigger>
                <Menu.Portal>
                  <Menu.Positioner data-test-collection-positioner="">
                    <Menu.Popup testID="submenu">
                      <Menu.Item
                        ref={observeMenuHost("item-4_1")}
                        data-test-menu-host="item-4_1"
                        testID="item-4_1"
                      >
                        Item 4.1
                      </Menu.Item>
                      <Menu.Item>Item 4.2</Menu.Item>
                      <Menu.SubmenuRoot>
                        <Menu.SubmenuTrigger>Item 4.3</Menu.SubmenuTrigger>
                        <Menu.Portal>
                          <Menu.Positioner>
                            <Menu.Popup>
                              <Menu.Item>Item 4.3.1</Menu.Item>
                              <Menu.Item>Item 4.3.2</Menu.Item>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.SubmenuRoot>
                    </Menu.Popup>
                  </Menu.Positioner>
                </Menu.Portal>
              </Menu.SubmenuRoot>
              <Menu.Item>Item 5</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
      {detached && trigger}
      <Outside id="after" />
    </>
  );
}

async function openMenu(options: React.ComponentProps<typeof Fixture>) {
  await renderMenuKeyboard(render, <Fixture {...options} />, focusDelivery);
  const trigger = screen.getByTestId("trigger");
  await pressMenuPointer(trigger, true);
  await screen.findByTestId("menu");
  return trigger;
}

function expectFocusOut(change: jest.Mock) {
  expect(change.mock.calls).toEqual([[false, expect.objectContaining({ reason: "focus-out" })]]);
}

describe("<Menu.Root />", () => {
  it("updates Android key bindings when a mounted item's group changes display", async () => {
    function GroupMenu({ hidden }: { hidden: boolean }) {
      return (
        <Menu.Root defaultOpen modal={false}>
          <Menu.Trigger
            testID="trigger"
            data-test-menu-host="trigger"
            ref={observeMenuHost("trigger")}
          >
            Open
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup>
                <Menu.Item
                  testID="shown"
                  data-test-menu-host="shown"
                  ref={observeMenuHost("shown")}
                >
                  Always shown
                </Menu.Item>
                <Menu.Group style={{ display: hidden ? "none" : "flex" }}>
                  <Menu.Item
                    testID="grouped"
                    data-test-menu-host="grouped"
                    ref={observeMenuHost("grouped")}
                  >
                    Changes display
                  </Menu.Item>
                </Menu.Group>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      );
    }
    const group = () => screen.getByTestId("grouped", { includeHiddenElements: true });
    const view = await renderMenuKeyboard(render, <GroupMenu hidden />, focusDelivery);
    await waitFor(() =>
      expect(hasMenuKeyBinding(screen.getByTestId("shown"), "ArrowDown")).toBe(true),
    );
    expect(hasMenuKeyBinding(group(), "ArrowDown")).toBe(false);
    await view.rerender(<GroupMenu hidden={false} />);
    await waitFor(() => expect(hasMenuKeyBinding(group(), "ArrowDown")).toBe(true));
    await view.rerender(<GroupMenu hidden />);
    expect(hasMenuKeyBinding(group(), "ArrowDown")).toBe(false);
    expect(hasMenuKeyBinding(screen.getByTestId("shown"), "ArrowDown")).toBe(true);
  });
  describe.each(triggerVariants)("when using $name", ({ name }) => {
    const detached = name === "detached triggers";
    describe("nested menus", () => {
      it("closes submenus when focus is lost by shift-tabbing from a nested menu", async () => {
        const menuChange = jest.fn();
        const submenuChange = jest.fn();
        await openMenu({ detached, onOpenChange: menuChange, onSubmenuOpenChange: submenuChange });
        expect(screen.queryByTestId("submenu")).toBeNull();

        const submenuTrigger = screen.getByTestId("submenu-trigger");
        await hoverMenuPointer(submenuTrigger);
        await screen.findByTestId("submenu");
        const item = await screen.findByTestId("item-4_1");
        await focusMenuHost(item);
        menuChange.mockClear();
        submenuChange.mockClear();

        await pressBoundMenuTab(item, submenuTrigger, submenuTrigger, true);

        await waitFor(() => expect(screen.queryByTestId("submenu")).toBeNull());
        await waitMenuFrame();
        expectMenuFocus(submenuTrigger);
        expect(screen.getByTestId("menu")).toBeVisible();
        expectFocusOut(submenuChange);
        expect(menuChange).not.toHaveBeenCalled();
      });
    });

    describe("focus guards", () => {
      it("closes the menu and moves focus to the next element when tabbing forward from the open menu", async () => {
        const change = jest.fn();
        const trigger = await openMenu({ detached, modal: false, onOpenChange: change });
        const item = screen.getByTestId("item-1");
        await focusMenuHost(item);
        change.mockClear();

        const after = screen.getByTestId("after");
        await pressBoundMenuTab(item, after, trigger);

        await waitFor(() => expect(screen.queryByTestId("menu")).toBeNull());
        await waitMenuFrame();
        expectMenuFocus(after);
        expectFocusOut(change);
      });

      it("closes the menu and moves focus to the trigger when shift-tabbing from the open menu", async () => {
        const change = jest.fn();
        const trigger = await openMenu({ detached, onOpenChange: change });
        const item = screen.getByTestId("item-1");
        await focusMenuHost(item);
        change.mockClear();

        await pressBoundMenuTab(item, trigger, trigger, true);

        await waitFor(() => expect(screen.queryByTestId("menu")).toBeNull());
        await waitMenuFrame();
        expectMenuFocus(trigger);
        expectFocusOut(change);
      });
    });
  });

  it("does not leave a tabbable item after tabbing out of a keepMounted menu before close", async () => {
    const actionsRef = React.createRef<Menu.Root.Actions>();
    const change = jest.fn();
    await renderMenuKeyboard(
      render,
      <Fixture detached modal={false} keepMounted actionsRef={actionsRef} onOpenChange={change} />,
      focusDelivery,
    );
    const trigger = screen.getByTestId("trigger");
    await focusMenuHost(trigger);
    await pressMenuKeys("[Enter]");
    const item = await screen.findByTestId("item-1");
    await waitFor(() => expectMenuFocus(item));
    expect(item).toHaveProp("data-highlighted", "");
    expect(item).toHaveProp("focusable", true);
    change.mockClear();

    const after = screen.getByTestId("after");
    await pressBoundMenuTab(item, after, trigger);
    await waitFor(() => expectMenuFocus(after));
    await act(() => actionsRef.current!.close());

    expect(screen.getByTestId("menu", { includeHiddenElements: true })).toHaveProp(
      "data-closed",
      "",
    );
    expect(screen.getByTestId("item-1", { includeHiddenElements: true })).toHaveProp(
      "focusable",
      false,
    );
    expect(screen.getByTestId("submenu-trigger", { includeHiddenElements: true })).toHaveProp(
      "focusable",
      false,
    );
    expectMenuFocus(after);
    expectFocusOut(change);
  });
});

it("retains the focused item when the Menu owner cancels the hardware Tab close", async () => {
  const close = jest.fn();
  const trigger = await openMenu({
    detached: false,
    modal: false,
    onOpenChange(open, details) {
      if (!open) {
        details.cancel();
        close(details);
      }
    },
  });
  const item = screen.getByTestId("item-1");
  await focusMenuHost(item);
  await pressBoundMenuTab(item, screen.getByTestId("after"), trigger);

  expect(screen.getByTestId("menu")).toBeVisible();
  expectMenuFocus(item);
  expect(close.mock.calls).toEqual([
    [expect.objectContaining({ reason: "focus-out", isCanceled: true })],
  ]);
});

it("leaves the editor selected by the consumer during a hardware Tab dismissal focused", async () => {
  const trigger = await openMenu({
    detached: false,
    modal: false,
    onOpenChange(open) {
      if (!open) requestMenuHostFocus(screen.getByTestId("before"));
    },
  });
  const item = screen.getByTestId("item-1");
  await focusMenuHost(item);
  await pressBoundMenuTab(item, screen.getByTestId("after"), trigger);

  await waitFor(() => expect(screen.queryByTestId("menu")).toBeNull());
  await waitMenuFrame();
  expectMenuFocus(screen.getByTestId("before"));
});
