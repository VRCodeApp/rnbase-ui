import {
  expectMenuFocus,
  focusMenuHost,
  observeMenuHost,
  pressBoundMenuTab,
  pressMenuPointer,
  renderMenuKeyboard,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Animated, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Menu } from "@rnbase-ui/react/menu";
import { act, render, screen } from "@testing-library/react-native";

describe("useTriggerFocusGuards › Menu › tabbing forward", () => {
  it.each([
    ["ref", 0],
    ["function", 0],
    ["ref", -1],
    ["function", -1],
  ] as const)(
    "preserves the tab destination after the exit transition with finalFocus as a %s and trigger tabIndex=%s",
    async (kind, tabIndex) => {
      const actions = React.createRef<Menu.Root.Actions>();
      const finalButton = React.createRef<React.ComponentRef<typeof Button>>();
      const opacity = new Animated.Value(1);
      const finished = jest.fn();
      const hidden = { includeHiddenElements: true };
      await renderMenuKeyboard(
        render,
        <View>
          <Button>Before</Button>
          <Menu.Root
            modal={false}
            actionsRef={actions}
            onOpenChange={(open, details) => {
              if (open) return;
              expect(details.reason).toBe("focus-out");
              details.preventUnmountOnClose();
              Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: false }).start(
                (result) => {
                  if (result.finished) {
                    finished();
                    actions.current!.unmount();
                  }
                },
              );
            }}
          >
            <Menu.Trigger
              ref={observeMenuHost("trigger")}
              data-test-menu-host="trigger"
              testID="trigger"
              tabIndex={tabIndex}
            >
              Toggle
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner data-test-collection-positioner="">
                <Menu.Popup
                  testID="popup"
                  ref={observeMenuHost("popup")}
                  data-test-menu-host="popup"
                  finalFocus={kind === "ref" ? finalButton : () => true}
                >
                  <Animated.View style={{ opacity }}>
                    <Menu.Item
                      ref={observeMenuHost("inside")}
                      data-test-menu-host="inside"
                      testID="inside"
                    >
                      Inside
                    </Menu.Item>
                  </Animated.View>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Button ref={observeMenuHost("after")} data-test-menu-host="after" testID="after">
            After
          </Button>
          <Button
            ref={(node) => {
              finalButton.current = node;
              observeMenuHost("final")(node);
            }}
            data-test-menu-host="final"
          >
            Final focus
          </Button>
        </View>,
        { observeContainment: true, deliverFocusTransitions: true },
      );
      const trigger = screen.getByTestId("trigger");
      await pressMenuPointer(trigger, true);
      const inside = await screen.findByTestId("inside");
      await focusMenuHost(inside);
      expectMenuFocus(inside);
      expect(trigger).toHaveProp("focusable", tabIndex === 0);
      const after = screen.getByTestId("after");

      jest.useFakeTimers();
      try {
        await pressBoundMenuTab(inside, after, trigger);
        await act(async () => jest.advanceTimersByTimeAsync(32));
        expectMenuFocus(after);
        expect(screen.getByTestId("popup", hidden)).toHaveProp("data-ending-style", "");
        expect(finished).not.toHaveBeenCalled();
        await act(async () => jest.advanceTimersByTimeAsync(240));
        expect(finished).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("popup", hidden)).toBeNull();
        expectMenuFocus(after);
        expect(trigger).toHaveProp("focusable", tabIndex === 0);
      } finally {
        jest.useRealTimers();
      }
    },
  );
});
