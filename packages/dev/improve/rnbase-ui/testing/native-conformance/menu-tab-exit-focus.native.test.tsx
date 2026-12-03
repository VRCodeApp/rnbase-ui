import {
  dispatchMenuHostKey,
  expectMenuFocus,
  focusMenuHost,
  observeMenuHost,
  pressBoundMenuTab,
  pressMenuKeys,
  pressMenuPointer,
  renderMenuKeyboard,
} from "#menu-keyboard-fixture";
import * as React from "react";
import { Animated, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { act, render, screen } from "@testing-library/react-native";

describe.each([
  { name: "Menu", family: Menu, Inside: Menu.Item },
  { name: "Popover", family: Popover, Inside: Button },
])("useTriggerFocusGuards › $name", ({ name, family: Family, Inside }) => {
  it("uses the requested final focus on Escape", async () => {
    const destination = React.createRef<React.ComponentRef<typeof Button>>();
    const finalFocus = jest.fn(() => destination.current);
    await renderMenuKeyboard(
      render,
      <View>
        <Family.Root modal={false}>
          <Family.Trigger
            data-test-menu-host="trigger"
            ref={observeMenuHost("trigger")}
            testID="trigger"
          >
            Toggle
          </Family.Trigger>
          <Family.Portal>
            <Family.Positioner data-test-collection-positioner="">
              <Family.Popup
                finalFocus={finalFocus}
                data-test-menu-host="popup"
                ref={observeMenuHost("popup")}
                testID="popup"
              >
                <Inside
                  data-test-menu-host="inside"
                  ref={observeMenuHost("inside")}
                  testID="inside"
                >
                  Inside
                </Inside>
              </Family.Popup>
            </Family.Positioner>
          </Family.Portal>
        </Family.Root>
        <Button
          ref={(node) => {
            destination.current = node;
            observeMenuHost("final")(node);
          }}
          data-test-menu-host="final"
          testID="final"
        >
          Final focus
        </Button>
      </View>,
      { observeContainment: true, deliverFocusTransitions: true },
    );
    await pressMenuPointer(screen.getByTestId("trigger"), true);
    await focusMenuHost(await screen.findByTestId("inside"));
    await pressMenuKeys("[Escape]");
    expect(screen.queryByTestId("popup")).toBeNull();
    expect(finalFocus.mock.calls).toEqual([["keyboard"]]);
    expectMenuFocus(screen.getByTestId("final"));
  });

  describe.each(["forward", "backward"])("tabbing %s", (direction) => {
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
            <Button ref={observeMenuHost("before")} data-test-menu-host="before" testID="before">
              Before
            </Button>
            <Family.Root
              modal={false}
              actionsRef={actions}
              onOpenChange={(open, details) => {
                if (open) return;
                expect(details.reason).toBe("focus-out");
                details.preventUnmountOnClose();
                Animated.timing(opacity, {
                  toValue: 0,
                  duration: 200,
                  useNativeDriver: false,
                }).start((result) => {
                  if (result.finished) {
                    finished();
                    actions.current!.unmount();
                  }
                });
              }}
            >
              <Family.Trigger
                ref={observeMenuHost("trigger")}
                data-test-menu-host="trigger"
                testID="trigger"
                tabIndex={tabIndex}
              >
                Toggle
              </Family.Trigger>
              <Family.Portal>
                <Family.Positioner data-test-collection-positioner="">
                  <Family.Popup
                    testID="popup"
                    ref={observeMenuHost("popup")}
                    data-test-menu-host="popup"
                    finalFocus={kind === "ref" ? finalButton : () => true}
                  >
                    <Animated.View style={{ opacity }}>
                      <Inside
                        ref={observeMenuHost("inside")}
                        data-test-menu-host="inside"
                        testID="inside"
                      >
                        Inside
                      </Inside>
                    </Animated.View>
                  </Family.Popup>
                </Family.Positioner>
              </Family.Portal>
            </Family.Root>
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
        if (name === "Popover" && direction === "backward") {
          await focusMenuHost(inside);
          expectMenuFocus(inside);
          expect(await dispatchMenuHostKey(inside, { key: "Tab", shiftKey: true }, "keyDown")).toBe(
            true,
          );
        }
        const origin = direction === "forward" ? inside : trigger;
        await focusMenuHost(origin);
        expectMenuFocus(origin);
        expect(trigger).toHaveProp("focusable", tabIndex === 0);
        expect(trigger.props.accessibilityState.expanded).toBe(true);
        const destination = screen.getByTestId(direction === "forward" ? "after" : "before");

        jest.useFakeTimers();
        try {
          if (name === "Menu" && direction === "forward") {
            await pressBoundMenuTab(inside, destination, trigger);
          } else {
            if (name === "Popover") {
              expect(
                await dispatchMenuHostKey(
                  origin,
                  { key: "Tab", shiftKey: direction === "backward" },
                  "keyDown",
                ),
              ).toBe(true);
              expect(trigger.props.accessibilityState.expanded).toBe(true);
            }
            // These routes receive the outside host's actual focus transition
            // after platform traversal. The renderer supplies that destination.
            await focusMenuHost(destination);
          }
          await act(async () => jest.advanceTimersByTimeAsync(32));
          expectMenuFocus(destination);
          expect(screen.getByTestId("popup", hidden)).toHaveProp("data-ending-style", "");
          expect(finished).not.toHaveBeenCalled();
          await act(async () => jest.advanceTimersByTimeAsync(240));
          expect(finished).toHaveBeenCalledTimes(1);
          expect(screen.queryByTestId("popup", hidden)).toBeNull();
          expectMenuFocus(destination);
          expect(trigger).toHaveProp("focusable", tabIndex === 0);
        } finally {
          jest.useRealTimers();
        }
      },
    );
  });
});
