import * as React from "react";
import { NavigationMenu } from "@rnbase-ui/react/navigation-menu";
import { act, screen } from "@testing-library/react-native";
import { Animated, StyleSheet } from "react-native";
import { nativeClock, renderUnderPortalHost } from "#overlay-fixture";

const duration = 240;
const hidden = { includeHiddenElements: true };
const popup = () => screen.getByTestId("popup-root", hidden);
const queryPopup = () => screen.queryByTestId("popup-root", hidden);

function setup() {
  const actionsRef = React.createRef<NavigationMenu.Root.Actions>();
  const onOpenChangeComplete = jest.fn();
  const onValueChange = jest.fn(
    (value: string | null, details: NavigationMenu.Root.ChangeEventDetails) => {
      if (value == null) details.preventUnmountOnClose();
    },
  );
  const opacity = new Animated.Value(1);
  const animationEnded = jest.fn();
  const onExit = jest.fn((complete: () => void) => {
    opacity.setValue(1);
    const animation = Animated.timing(opacity, { toValue: 0, duration, useNativeDriver: false });
    animation.start(({ finished }) => {
      animationEnded(finished);
      if (finished) complete();
    });
    return () => {
      animation.stop();
      opacity.setValue(1);
    };
  });

  function ControlledNavigationMenu({ value }: { value: string | null }) {
    return (
      <NavigationMenu.Root
        value={value}
        actionsRef={actionsRef}
        onOpenChangeComplete={onOpenChangeComplete}
        onValueChange={onValueChange}
      >
        <NavigationMenu.List>
          <NavigationMenu.Item value="item-1">
            <NavigationMenu.Trigger testID="trigger-1">Item 1</NavigationMenu.Trigger>
            <NavigationMenu.Content testID="panel">
              <NavigationMenu.Link href="#link-1">Link 1</NavigationMenu.Link>
            </NavigationMenu.Content>
          </NavigationMenu.Item>
        </NavigationMenu.List>
        <NavigationMenu.Portal>
          <NavigationMenu.Positioner>
            <NavigationMenu.Popup
              testID="popup-root"
              onExit={(complete) => onExit(complete)}
              render={(host) => <Animated.View {...host} style={[host.style, { opacity }]} />}
            >
              <NavigationMenu.Viewport />
            </NavigationMenu.Popup>
          </NavigationMenu.Positioner>
        </NavigationMenu.Portal>
      </NavigationMenu.Root>
    );
  }

  return {
    ControlledNavigationMenu,
    actionsRef,
    onOpenChangeComplete,
    onValueChange,
    onExit,
    animationEnded,
  };
}

describe("<NavigationMenu.Root />", () => {
  describe("prop: actionsRef", () => {
    nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

    it("unmounts immediately when called while the popup is closing", async () => {
      const {
        ControlledNavigationMenu,
        actionsRef,
        onOpenChangeComplete,
        onValueChange,
        onExit,
        animationEnded,
      } = setup();
      const menu = await renderUnderPortalHost(<ControlledNavigationMenu value="item-1" />);
      const originalPopup = popup();
      const originalPanel = screen.getByTestId("panel", hidden);
      expect(onExit).not.toHaveBeenCalled();

      await menu.setProps({ value: null });
      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("trigger-1")).toBeCollapsed();
      expect(queryPopup()).toBe(originalPopup);
      expect(originalPopup).toHaveProp("data-ending-style", "");
      expect(screen.getByTestId("panel", hidden)).toBe(originalPanel);

      await nativeClock.tickAsync(80);
      const opacity = StyleSheet.flatten(popup().props.style)?.opacity;
      expect(opacity).toBeGreaterThan(0);
      expect(opacity).toBeLessThan(1);
      await menu.setProps({ value: null });
      expect(StyleSheet.flatten(popup().props.style)?.opacity).toBe(opacity);
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(animationEnded).not.toHaveBeenCalled();
      expect(onOpenChangeComplete).not.toHaveBeenCalled();

      await act(() => actionsRef.current!.unmount());
      expect(queryPopup()).toBeNull();
      expect(screen.queryByTestId("panel", hidden)).toBeNull();
      expect(animationEnded.mock.calls).toEqual([[false]]);
      expect(onOpenChangeComplete.mock.calls).toEqual([[false]]);
      expect(onValueChange).not.toHaveBeenCalled();

      await act(() => onExit.mock.calls[0][0]());
      await nativeClock.tickAsync(duration);
      await act(() => actionsRef.current!.unmount());
      expect(queryPopup()).toBeNull();
      expect(animationEnded.mock.calls).toEqual([[false]]);
      expect(onOpenChangeComplete.mock.calls).toEqual([[false]]);
    });
  });
});

describe("native NavigationMenu exit", () => {
  nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

  it("finishes automatically after a canceled exit and a subsequent controlled close", async () => {
    const {
      ControlledNavigationMenu,
      actionsRef,
      onOpenChangeComplete,
      onValueChange,
      onExit,
      animationEnded,
    } = setup();
    const menu = await renderUnderPortalHost(<ControlledNavigationMenu value="item-1" />);
    const originalPopup = popup();

    await menu.setProps({ value: null });
    await nativeClock.tickAsync(80);
    expect(onExit).toHaveBeenCalledTimes(1);
    const staleComplete = onExit.mock.calls[0][0];
    const staleUnmount = actionsRef.current!.unmount;
    await menu.setProps({ value: "item-1" });
    expect(animationEnded.mock.calls).toEqual([[false]]);
    expect(popup()).toBe(originalPopup);
    expect(popup()).not.toHaveProp("data-ending-style");
    expect(StyleSheet.flatten(popup().props.style)?.opacity).toBe(1);

    await act(staleUnmount);
    expect(popup()).toBe(originalPopup);
    expect(onOpenChangeComplete).not.toHaveBeenCalled();

    await menu.setProps({ value: null });
    await act(staleComplete);
    expect(popup()).toBe(originalPopup);
    expect(onExit).toHaveBeenCalledTimes(2);
    expect(onOpenChangeComplete).not.toHaveBeenCalled();

    await nativeClock.tickAsync(duration + 32);
    expect(queryPopup()).toBeNull();
    expect(animationEnded.mock.calls).toEqual([[false], [true]]);
    expect(onOpenChangeComplete.mock.calls).toEqual([[false]]);
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("honors a controlled close request's manual hold after the native animation finishes", async () => {
    const {
      ControlledNavigationMenu,
      actionsRef,
      onOpenChangeComplete,
      onValueChange,
      onExit,
      animationEnded,
    } = setup();
    const menu = await renderUnderPortalHost(<ControlledNavigationMenu value="item-1" />);
    const originalPopup = popup();

    await act(() => actionsRef.current!.close());
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ reason: "imperative-action" }),
    );
    expect(screen.getByTestId("trigger-1")).toBeExpanded();
    expect(onExit).not.toHaveBeenCalled();

    await menu.setProps({ value: null });
    await nativeClock.tickAsync(duration + 32);
    expect(animationEnded.mock.calls).toEqual([[true]]);
    expect(popup()).toBe(originalPopup);
    expect(popup()).toHaveProp("data-ending-style", "");
    expect(onOpenChangeComplete).not.toHaveBeenCalled();

    await act(() => actionsRef.current!.unmount());
    expect(queryPopup()).toBeNull();
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onOpenChangeComplete.mock.calls).toEqual([[false]]);
  });
});
