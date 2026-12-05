// Install the Android view-manager boundary before loading the public package.
import {
  dispatchMenuPointerEnter,
  expectMenuFocus,
  focusMenuHost,
  hoverMenuPointer,
  menuBackdropSurfaces,
  moveMenuPointer,
  observeMenuHost,
  pressMenuPointer,
  releaseMenuTouch,
  renderMenuKeyboard,
  sendMenuPointer,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { PATIENT_CLICK_THRESHOLD } from "@rnbase-ui/react/internals/constants";
import { Menu } from "@rnbase-ui/react/menu";
import { act, render, screen, waitFor } from "@testing-library/react-native";
import { Pressable, Text, View } from "react-native";

const { queryNativeRole } = require("#fixture");

const popup = () => screen.getByTestId("popup", { includeHiddenElements: true });
const currentTrigger = () => screen.getByRole("button", { name: "Trigger" });

function Item() {
  return (
    <Menu.Item testID="item-1" data-test-menu-host="item-1" ref={observeMenuHost("item-1")}>
      Item 1
    </Menu.Item>
  );
}

function HoverMenu({
  detached = false,
  delay,
  retainExit = false,
}: {
  detached?: boolean;
  delay: number;
  retainExit?: boolean;
}) {
  const [handle] = React.useState(() => Menu.createHandle());
  const trigger = (
    <Menu.Trigger
      handle={detached ? handle : undefined}
      openOnHover
      delay={delay}
      data-test-menu-host="trigger"
      ref={observeMenuHost("trigger")}
    >
      Trigger
    </Menu.Trigger>
  );
  return (
    <>
      {detached && trigger}
      <Menu.Root
        handle={detached ? handle : undefined}
        onOpenChange={(open, details) => {
          if (retainExit && !open) details.preventUnmountOnClose();
        }}
      >
        {!detached && trigger}
        <Menu.Portal keepMounted={retainExit}>
          <Menu.Positioner data-test-collection-positioner="">
            <Menu.Popup testID="popup">
              <Item />
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </>
  );
}

async function tick(ms: number) {
  await act(() => {
    jest.advanceTimersByTime(ms);
  });
}

describe("<Menu.Root />", () => {
  describe.each([
    { name: "contained triggers", detached: false },
    { name: "detached triggers", detached: true },
  ])("when using $name", ({ detached }) => {
    describe("prop: openOnHover", () => {
      describe("modal behavior", () => {
        beforeEach(() => {
          jest.useFakeTimers({ doNotFake: ["setInterval", "clearInterval"] });
        });
        afterEach(() => {
          jest.useRealTimers();
        });

        it("reopens on hover after an impatient click closes via item press", async () => {
          await renderMenuKeyboard(render, <HoverMenu detached={detached} delay={100} />);
          const trigger = currentTrigger();
          await sendMenuPointer(trigger, "pointerEnter", { pageX: 38, pageY: 90 });
          await moveMenuPointer(trigger, { pageX: 48, pageY: 90 });
          await tick(99);
          expect(queryNativeRole("queryByRole", "menu")).toBeNull();
          await tick(1);
          expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen();

          await tick(PATIENT_CLICK_THRESHOLD - 1);
          await pressMenuPointer(trigger);
          expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen();
          await pressMenuPointer(screen.getByTestId("item-1"));
          expect(queryNativeRole("queryByRole", "menu")).toBeNull();

          // Re-entry through movement alone follows the native path where enter was missed.
          await moveMenuPointer(trigger, { pageX: 58, pageY: 90 });
          await tick(99);
          expect(queryNativeRole("queryByRole", "menu")).toBeNull();
          await tick(1);
          expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen();
        });

        it("treats hover-opened menus as modal after a click", async () => {
          // The original uses an inline contained root for both rows.
          await renderMenuKeyboard(render, <HoverMenu delay={0} />);
          const trigger = currentTrigger();
          await hoverMenuPointer(trigger);
          expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen();
          expect(menuBackdropSurfaces()).toHaveLength(0);

          await tick(PATIENT_CLICK_THRESHOLD - 1);
          await pressMenuPointer(trigger);
          expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen();
          expect(menuBackdropSurfaces()).toHaveLength(1);
          expect(menuBackdropSurfaces()[0]).toHaveProp("role", "presentation");
        });
      });
    });
  });

  describe("open change requests", () => {
    it("commits a hover open after the hover event has been dispatched", async () => {
      const menuPresentDuringEvent: boolean[] = [];
      const onOpenChange = jest.fn();
      await renderMenuKeyboard(
        render,
        <Menu.Root onOpenChange={onOpenChange}>
          <Menu.Trigger
            openOnHover
            delay={0}
            data-test-menu-host="trigger"
            ref={observeMenuHost("trigger")}
            render={(props) => (
              <View
                {...props}
                onPointerEnter={(event) => {
                  props.onPointerEnter?.(event);
                  menuPresentDuringEvent.push(queryNativeRole("queryByRole", "menu") !== null);
                }}
              />
            )}
          >
            Trigger
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner data-test-collection-positioner="">
              <Menu.Popup>
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );

      // Native event delivery is synchronous. Leave React to schedule the resulting commit.
      dispatchMenuPointerEnter(currentTrigger());
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        true,
        expect.objectContaining({ reason: "trigger-hover" }),
      );
      await waitFor(() => expect(queryNativeRole("getByRole", "menu")).toBeOnTheScreen());
      expect(menuPresentDuringEvent).toEqual([false]);
    });

    it("reopens immediately when re-hovering the trigger during its close transition", async () => {
      jest.useFakeTimers({ doNotFake: ["setInterval", "clearInterval"] });
      try {
        await renderMenuKeyboard(render, <HoverMenu delay={500} retainExit />);
        const trigger = currentTrigger();
        await hoverMenuPointer(trigger);
        await tick(499);
        expect(popup()).not.toHaveProp("data-open");
        await tick(1);
        expect(popup()).toHaveProp("data-open", "");

        await sendMenuPointer(trigger, "pointerLeave");
        await tick(200);
        expect(popup()).toHaveProp("data-ending-style", "");

        await hoverMenuPointer(trigger);
        // The ordinary hover path needs 500 ms. Re-entering an exit has only 200 ms here.
        await tick(200);
        expect(popup()).toHaveProp("data-open", "");
        expect(popup()).not.toHaveProp("data-closed");
      } finally {
        jest.useRealTimers();
      }
    });

    it("leaves focus outside the menu when a keepMounted submenu reopens on hover", async () => {
      await renderMenuKeyboard(
        render,
        <>
          <Pressable
            accessibilityRole="button"
            data-test-menu-host="outside"
            ref={observeMenuHost("outside")}
          >
            <Text>Outside</Text>
          </Pressable>
          <Menu.Root open modal={false} highlightItemOnHover={false}>
            <Menu.Trigger>Trigger</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-test-collection-positioner="">
                <Menu.Popup>
                  <Menu.Item>Item</Menu.Item>
                  <Menu.SubmenuRoot>
                    <Menu.SubmenuTrigger
                      delay={0}
                      data-test-menu-host="more"
                      ref={observeMenuHost("more")}
                    >
                      More
                    </Menu.SubmenuTrigger>
                    <Menu.Portal keepMounted>
                      <Menu.Positioner data-test-collection-positioner="">
                        <Menu.Popup>
                          <Menu.Item>Submenu item</Menu.Item>
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.SubmenuRoot>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </>,
        { observeContainment: true, deliverFocusTransitions: true },
      );
      const outside = screen.getByRole("button", { name: "Outside" });
      const submenuTrigger = screen.getByRole("menuitem", { name: "More" });
      await releaseMenuTouch(submenuTrigger);
      await waitFor(() => expect(submenuTrigger.props.accessibilityState?.expanded).toBe(true));
      await releaseMenuTouch(submenuTrigger);
      await waitFor(() => expect(submenuTrigger.props.accessibilityState?.expanded).toBe(false));
      await focusMenuHost(outside);
      expectMenuFocus(outside, false);

      await hoverMenuPointer(submenuTrigger);
      await waitFor(() => expect(submenuTrigger.props.accessibilityState?.expanded).toBe(true));
      expectMenuFocus(outside, false);
    });
  });
});
