import * as React from "react";
import { View, Text } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Popover } from "@rnbase-ui/react/popover";

describe("<Popover.Trigger />", () => {
  describe("openOnHover opened by touch", () => {
    async function openThenHover(pointerType: "mouse" | "touch") {
      const oneRef = React.createRef<React.ComponentRef<typeof View>>();
      const twoRef = React.createRef<React.ComponentRef<typeof View>>();
      const change = jest.fn();
      const onPress = jest.fn();

      await render(
        <Popover.Root<string> onOpenChange={change}>
          {({ payload }) => (
            <>
              <Popover.Trigger
                ref={oneRef}
                onPress={onPress}
                payload="One"
                openOnHover
                delay={0}
                closeDelay={0}
              >
                One
              </Popover.Trigger>
              <Popover.Trigger ref={twoRef} payload="Two" openOnHover delay={0} closeDelay={0}>
                Two
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup>
                    <Text testID="content">{payload}</Text>
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </>
          )}
        </Popover.Root>,
      );

      const one = screen.getByRole("button", { name: "One" });
      const two = screen.getByRole("button", { name: "Two" });
      await fireEvent(one, "pointerDown", { nativeEvent: { type: "pointerdown", pointerType } });
      // React Native's press event need not repeat the pointer type from pointer down.
      const press = pointerType === "mouse" ? { type: "press" } : { type: "press", pointerType };
      await fireEvent.press(one, { nativeEvent: press });
      expect(screen.getByTestId("content")).toHaveTextContent("One");
      expect(one).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));
      expect(one).toHaveProp("data-pressed", "");
      expect(change).toHaveBeenCalledTimes(1);
      const [nextOpen, details] = change.mock.calls[0];
      expect(nextOpen).toBe(true);
      expect(details.reason).toBe("trigger-press");
      expect(details.trigger).toBe(oneRef.current);
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(details.event).toBe(onPress.mock.calls[0][0].nativeEvent);
      expect(details.event).toEqual(expect.objectContaining(press));

      const hover = { type: "pointerenter", pointerType: "mouse" };
      await fireEvent(two, "pointerEnter", { nativeEvent: hover });
      return { one, two, twoRef, change, hover };
    }

    it("keeps ownership on the tapped trigger when a sibling trigger is hovered", async () => {
      const { one, two, change } = await openThenHover("touch");

      expect(screen.getByTestId("content")).toHaveTextContent("One");
      expect(one).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));
      expect(two).toHaveProp("accessibilityState", expect.objectContaining({ expanded: false }));
      expect(change).toHaveBeenCalledTimes(1);
    });

    it("hands ownership to a hovered sibling trigger when opened by mouse", async () => {
      const { one, two, twoRef, change, hover } = await openThenHover("mouse");

      expect(screen.getByTestId("content")).toHaveTextContent("Two");
      expect(one).toHaveProp("accessibilityState", expect.objectContaining({ expanded: false }));
      expect(two).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));
      expect(two).not.toHaveProp("data-pressed");
      expect(change).toHaveBeenCalledTimes(2);
      const [nextOpen, details] = change.mock.calls[1];
      expect(nextOpen).toBe(true);
      expect(details.reason).toBe("trigger-hover");
      expect(details.trigger).toBe(twoRef.current);
      expect(details.event).toBe(hover);
    });
  });
});
