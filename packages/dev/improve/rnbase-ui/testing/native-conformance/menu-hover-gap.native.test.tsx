// Install the Android view-manager boundary before loading the public package.
import {
  hoverMenuPointer,
  menuCallbackHost,
  moveMenuPointer,
  observeMenuHost,
  renderMenuKeyboard,
  sendMenuPointer,
} from "#menu-keyboard-fixture";
import { measureNativeFixture } from "#overlay-fixture";
import { Menu } from "@rnbase-ui/react/menu";
import { act, render, screen } from "@testing-library/react-native";
import { findNodeHandle, StyleSheet, View } from "react-native";

async function advanceTime(ms: number) {
  await act(() => {
    jest.advanceTimersByTime(ms);
  });
}

describe("<Menu.Root />", () => {
  describe("hover opening", () => {
    // A 24 point gap takes up to 240 ms at the slowest speed upstream's safe polygon accepts.
    it.each([
      ["into the gap waits for a slow crossing", 1, 200, true],
      ["into the gap closes after the slowest crossing", 1, 300, false],
      ["away from the popup closes at once", -80, 60, false],
    ])("a leave %s", async (_, offset, elapsed, open) => {
      jest.useFakeTimers({ doNotFake: ["setInterval", "clearInterval"] });
      try {
        await renderMenuKeyboard(
          render,
          <Menu.Root modal={false}>
            <Menu.Trigger
              testID="trigger"
              data-test-menu-host="trigger"
              ref={observeMenuHost("trigger")}
              openOnHover
              delay={0}
            >
              Open
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner
                testID="positioner"
                data-test-collection-positioner=""
                side="bottom"
                sideOffset={24}
              >
                <Menu.Popup testID="popup">
                  <Menu.Item style={{ width: 160 }}>One</Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>,
          { observeContainment: true },
        );
        const trigger = screen.getByTestId("trigger");
        await hoverMenuPointer(trigger);
        await advanceTime(32);
        const [left, top, width, height] = await new Promise<[number, number, number, number]>(
          (resolve) => {
            menuCallbackHost(trigger).measureInWindow((...rect) => resolve(rect));
          },
        );
        const position = StyleSheet.flatten(screen.getByTestId("positioner").props.style);
        const positionerLeft = Number(position.left);
        // The renderer does not lay out, so the positioner reports its committed placement.
        measureNativeFixture(screen.getByTestId("positioner"), () => ({
          x: positionerLeft,
          y: Number(position.top),
          width: 160,
          height: 40,
        }));
        await sendMenuPointer(trigger, "pointerLeave", {
          pageX: Math.max(left, positionerLeft) + Math.min(width, 20) / 2,
          pageY: top + height + offset,
        });
        await advanceTime(elapsed);
        expect(screen.queryByTestId("popup") != null).toBe(open);
      } finally {
        jest.useRealTimers();
      }
    });

    it("stays open while the pointer crosses the gap from the trigger to the popup", async () => {
      const crossing = jest.fn();
      jest.useFakeTimers({ doNotFake: ["setInterval", "clearInterval"] });

      try {
        await renderMenuKeyboard(
          render,
          <>
            <View
              testID="gap"
              data-test-menu-host="gap"
              ref={observeMenuHost("gap")}
              onPointerMove={(event) => crossing(event.nativeEvent.pageY)}
            />
            <Menu.Root modal={false}>
              <Menu.Trigger
                testID="trigger"
                data-test-menu-host="trigger"
                ref={observeMenuHost("trigger")}
                openOnHover
                delay={0}
              >
                Open
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Positioner
                  testID="positioner"
                  data-test-collection-positioner=""
                  side="bottom"
                  sideOffset={24}
                >
                  <Menu.Popup testID="popup">
                    <Menu.Item
                      testID="item"
                      style={{ width: 160 }}
                      data-test-menu-host="item"
                      ref={observeMenuHost("item")}
                    >
                      One
                    </Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </>,
          { observeContainment: true },
        );

        const trigger = screen.getByTestId("trigger");
        const gap = screen.getByTestId("gap");
        await hoverMenuPointer(trigger);
        expect(trigger.props.accessibilityState?.expanded).toBe(true);
        await advanceTime(32);

        const [triggerLeft, triggerTop, triggerWidth, triggerHeight] = await new Promise<
          [number, number, number, number]
        >((resolve) => {
          menuCallbackHost(trigger).measureInWindow((left, top, width, height) => {
            resolve([left, top, width, height]);
          });
        });
        const triggerBottom = triggerTop + triggerHeight;
        const nativePosition = StyleSheet.flatten(screen.getByTestId("positioner").props.style);
        const itemTop = Number(nativePosition.top);
        const itemRight = Number(nativePosition.left) + 160;
        expect(itemTop - triggerBottom).toBeGreaterThanOrEqual(20);
        const x = Math.min(triggerLeft + triggerWidth, itemRight) - 5;

        const leave = {
          pageX: x,
          pageY: triggerBottom + 1,
          relatedTarget: findNodeHandle(menuCallbackHost(gap)),
        };
        await sendMenuPointer(trigger, "pointerLeave", leave);
        const steps = [];
        for (let y = triggerBottom + 4; y < itemTop; y += 4) {
          steps.push(y);
          await moveMenuPointer(gap, { pageX: x, pageY: y });
        }
        expect(crossing.mock.calls.map(([y]) => y)).toEqual(steps);
        const enter = { pageX: x, pageY: itemTop + 2 };
        await sendMenuPointer(screen.getByTestId("popup"), "pointerEnter", enter);
        await sendMenuPointer(screen.getByTestId("item"), "pointerEnter", enter);
        await moveMenuPointer(screen.getByTestId("item"), enter);
        await advanceTime(64);

        expect(trigger.props.accessibilityState?.expanded).toBe(true);
        expect(screen.getByTestId("popup")).toBeVisible();

        // A leave that ends at the outside view still dismisses the popup.
        await sendMenuPointer(screen.getByTestId("popup"), "pointerLeave", leave);
        await advanceTime(200);
        expect(screen.queryByTestId("popup")).toBeNull();
      } finally {
        jest.useRealTimers();
      }
    });
  });
});
