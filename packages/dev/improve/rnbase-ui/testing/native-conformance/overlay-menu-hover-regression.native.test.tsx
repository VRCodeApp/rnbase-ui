import * as React from "react";
import { Menu } from "@rnbase-ui/react/menu";
import { render, screen } from "@testing-library/react-native";
import { nativeClock, nativePointer } from "#overlay-fixture";

describe("native controlled Menu hover coordination", () => {
  nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

  it.each([false, true])(
    "respects the request when delayed hover leaves with cancellation=%s",
    async (cancel) => {
      const onOpenChange = jest.fn<void, [boolean, string]>();
      await render(
        <Menu.Root
          open={false}
          onOpenChange={(open, details) => {
            onOpenChange(open, details.reason);
            if (open && cancel) details.cancel();
          }}
        >
          <Menu.Trigger openOnHover delay={0} closeDelay={100}>
            Menu
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner>
              <Menu.Popup testID="menu">
                <Menu.Item>Item</Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>,
      );
      const trigger = screen.getByRole("button", { name: "Menu" });
      await nativePointer(trigger, "pointerEnter");
      expect(onOpenChange.mock.calls).toEqual([[true, "trigger-hover"]]);
      expect(screen.queryByTestId("menu", { includeHiddenElements: true })).toBeNull();
      await nativePointer(trigger, "pointerLeave");
      await nativeClock.tickAsync(99);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      await nativeClock.tickAsync(1);
      expect(onOpenChange.mock.calls).toEqual(
        cancel
          ? [[true, "trigger-hover"]]
          : [
              [true, "trigger-hover"],
              [false, "trigger-hover"],
            ],
      );
      expect(screen.queryByTestId("menu", { includeHiddenElements: true })).toBeNull();
    },
  );
});
