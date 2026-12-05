import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Form } from "@rnbase-ui/react/form";
import { PortalHost } from "@rnbase-ui/react/host";
import { Input } from "@rnbase-ui/react/input";
import { Menu } from "@rnbase-ui/react/menu";
import { Popover } from "@rnbase-ui/react/popover";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { Animated, Platform, Pressable, Text, TextInput, View } from "react-native";
import {
  deliverPressEvent,
  flushOverlayCloseFocus,
  internalBackdropBeside,
  measureNestedFixtureAnchor,
  nativeBubble,
  nativeFocusObserved,
  nativeOutsidePress,
  nativePublicHost,
  nativePointer,
  placeNestedFixturePopover,
  renderUnderPortalHost,
  nativeClock,
} from "#overlay-fixture";

afterAll(flushOverlayCloseFocus);

const arrangements = [
  "contained triggers",
  "detached triggers",
  "multiple detached triggers",
] as const;

function PopoverArrangement({
  arrangement,
  rootProps,
  triggerProps,
  portalProps,
  children,
}: {
  arrangement: (typeof arrangements)[number];
  rootProps?: Popover.Root.Props;
  triggerProps?: Popover.Trigger.Props;
  portalProps?: Popover.Portal.Props;
  children: React.ReactNode;
}) {
  const [handle] = React.useState(() => Popover.createHandle());
  const popup = (
    <Popover.Portal {...portalProps}>
      <Popover.Positioner testID="popover-popup-positioner">
        <Popover.Popup testID="popover-popup">{children}</Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
  if (arrangement === "contained triggers") {
    return (
      <Popover.Root {...rootProps}>
        <Popover.Trigger {...triggerProps}>Toggle</Popover.Trigger>
        {popup}
      </Popover.Root>
    );
  }
  return (
    <>
      <Popover.Trigger {...triggerProps} handle={handle}>
        Toggle
      </Popover.Trigger>
      {arrangement === "multiple detached triggers" && (
        <Popover.Trigger handle={handle}>Toggle another</Popover.Trigger>
      )}
      <Popover.Root {...rootProps} handle={handle}>
        {popup}
      </Popover.Root>
    </>
  );
}

function escape(target: ReturnType<typeof screen.getByTestId>) {
  return nativeBubble(target, "onKeyDown", { key: "Escape", nativeEvent: { key: "Escape" } });
}

describe("<Popover.Root />", () => {
  describe.each(arrangements.map((arrangement) => ({ name: arrangement })))(
    "when using $name",
    ({ name: arrangement }) => {
      describe("outside press event with backdrops", () => {
        async function renderedDestination(veto = false) {
          const container = React.createRef<React.ComponentRef<typeof PortalHost>>();
          const change = jest.fn<void, [boolean, Popover.Root.ChangeEventDetails]>(
            (_open, details) => {
              if (veto) details.cancel();
            },
          );
          const outsideClick = jest.fn();
          await render(
            <View>
              <PortalHost testID="app-surface" onClick={outsideClick}>
                <PortalHost ref={container} testID="destination">
                  <View testID="outside" accessibilityRole="button" />
                  <PortalHost testID="source">
                    <PopoverArrangement
                      arrangement={arrangement}
                      rootProps={{ defaultOpen: true, onOpenChange: change }}
                      portalProps={{ container }}
                    >
                      <View testID="inside" />
                    </PopoverArrangement>
                  </PortalHost>
                </PortalHost>
                <PortalHost testID="neighbor" />
              </PortalHost>
              <PortalHost testID="other-surface" />
            </View>,
          );
          const source = within(screen.getByTestId("source"));
          const destination = within(screen.getByTestId("destination"));
          const [expanded, ...others] = source.getAllByRole("button", { expanded: true });
          expect(others).toHaveLength(0);
          const trigger = nativePublicHost(expanded!);
          expect(source.queryByTestId("popover-popup", { includeHiddenElements: true })).toBeNull();
          await placeNestedFixturePopover("Toggle", "popover-popup");
          expect(destination.getByTestId("popover-popup")).toBeVisible();
          await deliverPressEvent(destination.getByTestId("inside"), "Click", {});
          await deliverPressEvent(screen.getByTestId("other-surface"), "Click", {});
          await deliverPressEvent(screen.getByTestId("neighbor"), "Click", {});
          expect(change).not.toHaveBeenCalled();
          outsideClick.mockClear();
          return { change, outsideClick, trigger };
        }

        async function verifyOutside(target: "outside" | "app-surface") {
          const { change, outsideClick, trigger } = await renderedDestination();
          const activation = {};
          await deliverPressEvent(screen.getByTestId(target), "Click", activation);
          expect(outsideClick).toHaveBeenCalledTimes(1);
          expect(outsideClick.mock.lastCall?.[0].nativeEvent).toBe(activation);
          expect(change).toHaveBeenCalledTimes(1);
          const [open, details] = change.mock.calls[0]!;
          expect(open).toBe(false);
          expect(details.reason).toBe("outside-press");
          expect(details.event).toBe(activation);
          expect(details.trigger).toBe(trigger);
          await waitFor(() =>
            expect(
              screen.queryByTestId("popover-popup", { includeHiddenElements: true }),
            ).toBeNull(),
          );
        }

        it("closing via outside press: works when clicking another element inside the same shadow root", () =>
          verifyOutside("outside"));

        it("closing via outside press: works when clicking outside the shadow root", () =>
          verifyOutside("app-surface"));

        it("preserves an open native popup after a vetoed activation on the enclosing host", async () => {
          const { change, trigger } = await renderedDestination(true);
          const activation = {};
          await deliverPressEvent(screen.getByTestId("app-surface"), "Click", activation);
          expect(change).toHaveBeenCalledTimes(1);
          const [open, details] = change.mock.calls[0]!;
          expect(open).toBe(false);
          expect(details.event).toBe(activation);
          expect(details.trigger).toBe(trigger);
          expect(details.isCanceled).toBe(true);
          expect(screen.getByTestId("popover-popup")).toBeVisible();
        });
      });

      describe("nested menu interactions", () => {
        async function renderSharedContainer(includeItem: boolean) {
          function SharedContainer() {
            const container = React.useRef<React.ComponentRef<typeof PortalHost>>(null);
            return (
              <PortalHost ref={container}>
                <PopoverArrangement arrangement={arrangement} portalProps={{ container }}>
                  <Menu.Root>
                    <Menu.Trigger>Open nested</Menu.Trigger>
                    <Menu.Portal container={container}>
                      <Menu.Positioner testID="menu-popup-positioner">
                        <Menu.Popup testID="menu-popup">
                          {includeItem ? (
                            <Menu.Item closeOnClick={false}>Item</Menu.Item>
                          ) : (
                            "Nested Menu"
                          )}
                        </Menu.Popup>
                      </Menu.Positioner>
                    </Menu.Portal>
                  </Menu.Root>
                </PopoverArrangement>
              </PortalHost>
            );
          }
          await render(<SharedContainer />);
        }

        async function focusAndEnter(label: string) {
          const target = await screen.findByRole("button", { name: label });
          await act(() => nativePublicHost(target).focus());
          await nativeBubble(target, "onKeyDown", { key: "Enter", nativeEvent: { key: "Enter" } });
        }

        it("keeps the popover open when a nested menu opens via Enter using a shared container", async () => {
          jest.replaceProperty(Platform, "OS", "ios");
          await renderSharedContainer(false);
          await focusAndEnter("Toggle");
          await placeNestedFixturePopover("Toggle", "popover-popup");
          await focusAndEnter("Open nested");
          await placeNestedFixturePopover("Open nested", "menu-popup");
          expect(screen.getByTestId("menu-popup")).toBeVisible();
          expect(screen.getByTestId("popover-popup")).toBeVisible();
        });

        it("keeps the popover open when a nested menu opens via pointer using a shared container", async () => {
          await renderSharedContainer(true);
          await fireEvent.press(screen.getByRole("button", { name: "Toggle" }));
          await placeNestedFixturePopover("Toggle", "popover-popup");
          await fireEvent.press(screen.getByRole("button", { name: "Open nested" }));
          await placeNestedFixturePopover("Open nested", "menu-popup");
          await fireEvent.press(await screen.findByRole("menuitem", { name: "Item" }));
          expect(screen.getByTestId("popover-popup")).toBeVisible();
          expect(screen.getByTestId("menu-popup")).toBeVisible();
        });
      });

      describe("focus management", () => {
        it("focuses the trigger after the popover is closed but not unmounted", async () => {
          await renderUnderPortalHost(
            <View>
              <TextInput />
              <PopoverArrangement arrangement={arrangement} portalProps={{ keepMounted: true }}>
                <Popover.Close>Close</Popover.Close>
              </PopoverArrangement>
              <TextInput />
            </View>,
          );
          const trigger = screen.getByRole("button", { name: "Toggle" });
          await fireEvent.press(trigger);
          await placeNestedFixturePopover("Toggle", "popover-popup");
          expect(nativeFocusObserved(trigger)).toBe(false);
          await fireEvent.press(screen.getByRole("button", { name: "Close" }));
          const popup = screen.getByTestId("popover-popup", { includeHiddenElements: true });
          expect(popup).not.toHaveProp("data-open");
          await waitFor(() => expect(nativeFocusObserved(trigger)).toBe(true));
        });
      });

      describe("prop: modal › with openOnHover", () => {
        nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

        it("enables modal behavior after a hover-open is clicked", async () => {
          await renderUnderPortalHost(
            <PopoverArrangement
              arrangement={arrangement}
              rootProps={{ modal: true }}
              triggerProps={{ openOnHover: true, delay: 0 }}
            >
              Content
            </PopoverArrangement>,
          );
          const trigger = screen.getByRole("button", { name: "Toggle" });
          await nativePointer(trigger, "pointerEnter");
          await nativePointer(trigger, "pointerMove");
          await placeNestedFixturePopover("Toggle", "popover-popup");
          const positioner = screen.getByTestId("popover-popup-positioner");
          expect(internalBackdropBeside(positioner)).toBeNull();

          await nativeClock.tickAsync(499);
          await fireEvent.press(trigger, {
            nativeEvent: { type: "click", pointerType: "mouse", detail: 1 },
          });
          await waitFor(() =>
            expect(internalBackdropBeside(positioner)).toHaveProp("role", "presentation"),
          );
          expect(screen.getByTestId("popover-popup")).toBeVisible();
        });

        it("reopens on hover after an impatient click is followed by a close button press", async () => {
          await renderUnderPortalHost(
            <PopoverArrangement
              arrangement={arrangement}
              triggerProps={{ openOnHover: true, delay: 100 }}
            >
              <Popover.Close>Close</Popover.Close>
            </PopoverArrangement>,
          );
          const trigger = screen.getByRole("button", { name: "Toggle" });
          async function hover() {
            await nativePointer(trigger, "pointerEnter");
            await nativePointer(trigger, "pointerMove");
            await nativeClock.tickAsync(99);
            expect(screen.queryByTestId("popover-popup")).toBeNull();
            await nativeClock.tickAsync(1);
            await placeNestedFixturePopover("Toggle", "popover-popup");
            expect(screen.getByTestId("popover-popup")).toBeVisible();
          }
          await hover();
          await nativeClock.tickAsync(499);
          await fireEvent.press(trigger, {
            nativeEvent: { type: "click", pointerType: "mouse", detail: 1 },
          });
          expect(screen.getByTestId("popover-popup")).toBeVisible();
          await fireEvent.press(screen.getByRole("button", { name: "Close" }));
          expect(screen.queryByTestId("popover-popup", { includeHiddenElements: true })).toBeNull();
          await hover();
        });
      });

      describe("hover close transitions", () => {
        nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

        it("reopens immediately when re-hovering the trigger during a hover close transition", async () => {
          const actionsRef = React.createRef<Popover.Root.Actions>();
          const opacity = new Animated.Value(1);
          const complete = jest.fn();
          const animatedExit = Animated.timing(opacity, {
            toValue: 0.01,
            duration: 10_000,
            useNativeDriver: false,
          });
          await renderUnderPortalHost(
            <PopoverArrangement
              arrangement={arrangement}
              triggerProps={{ openOnHover: true, delay: 1 }}
              portalProps={{ keepMounted: true }}
              rootProps={{
                actionsRef,
                onOpenChange(open, details) {
                  if (open) {
                    animatedExit.stop();
                    opacity.setValue(1);
                  } else {
                    details.preventUnmountOnClose();
                    animatedExit.start(({ finished }) => {
                      complete(finished);
                      if (finished) actionsRef.current?.unmount();
                    });
                  }
                },
              }}
            >
              <Animated.View style={{ opacity }}>
                <Text>Content</Text>
              </Animated.View>
            </PopoverArrangement>,
          );
          const trigger = screen.getByRole("button", { name: "Toggle" });
          const popup = screen.getByTestId("popover-popup", { includeHiddenElements: true });
          await nativePointer(trigger, "pointerEnter");
          expect(popup).not.toHaveProp("data-open");
          await nativeClock.tickAsync(1);
          expect(popup).toHaveProp("data-open", "");
          await nativePointer(trigger, "pointerLeave");
          await nativeClock.tickAsync(40);
          expect(popup).toHaveProp("data-ending-style", "");
          expect(complete).not.toHaveBeenCalled();

          await nativePointer(trigger, "pointerEnter");
          expect(popup).toHaveProp("data-open", "");
          expect(popup).not.toHaveProp("data-closed");
          expect(complete).toHaveBeenCalledTimes(1);
          expect(complete).toHaveBeenCalledWith(false);
          await nativeClock.tickAsync(10_000);
          expect(popup).toHaveProp("data-open", "");
        });
      });

      describe("nested popup interactions", () => {
        it("keeps the parent popover open when press starts in nested popover and ends outside", async () => {
          await renderUnderPortalHost(
            <>
              <Pressable testID="outside">
                <Text>Outside</Text>
              </Pressable>
              <PopoverArrangement arrangement={arrangement} rootProps={{ defaultOpen: true }}>
                <Popover.Root>
                  <Popover.Trigger>Child</Popover.Trigger>
                  <Popover.Portal>
                    <Popover.Positioner testID="child-popup-positioner">
                      <Popover.Popup testID="child-popup">Child content</Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </PopoverArrangement>
            </>,
          );
          await placeNestedFixturePopover("Toggle", "popover-popup");
          await fireEvent.press(screen.getByRole("button", { name: "Child" }));
          await placeNestedFixturePopover("Child", "child-popup");
          const child = screen.getByTestId("child-popup");
          const outside = screen.getByTestId("outside");
          const contact = { identifier: 1, pageX: 20, pageY: 20 };
          await nativeBubble(child, "onTouchStart", {
            nativeEvent: { ...contact, timestamp: 1, touches: [contact] },
          });
          await fireEvent.press(outside);
          await nativeBubble(outside, "onTouchEnd", {
            nativeEvent: { ...contact, timestamp: 130, touches: [], changedTouches: [contact] },
          });
          expect(screen.getByTestId("popover-popup")).toBeVisible();
          expect(child).toBeVisible();

          await nativeOutsidePress(outside);
          await waitFor(() => expect(screen.queryByTestId("child-popup")).toBeNull());
          expect(screen.getByTestId("popover-popup")).toBeVisible();
        });

        it("should not close popover when scrolling nested popup on touch", async () => {
          const fruits = Array.from({ length: 50 }, (_, index) => `Fruit ${index}`);
          await renderUnderPortalHost(
            <PopoverArrangement arrangement={arrangement} rootProps={{ defaultOpen: true }}>
              <Combobox.Root items={fruits} defaultOpen>
                <Combobox.Input placeholder="Choose a fruit" />
                <Combobox.Portal>
                  <Combobox.Positioner testID="combobox-positioner">
                    <Combobox.Popup testID="combobox-popup" style={{ maxHeight: 200 }}>
                      <Combobox.List testID="fruit-list" style={{ maxHeight: 200 }}>
                        {(item: string) => (
                          <Combobox.Item key={item} value={item} style={{ height: 100 }}>
                            {item}
                          </Combobox.Item>
                        )}
                      </Combobox.List>
                    </Combobox.Popup>
                  </Combobox.Positioner>
                </Combobox.Portal>
              </Combobox.Root>
            </PopoverArrangement>,
          );
          await placeNestedFixturePopover("Toggle", "popover-popup");
          measureNestedFixtureAnchor(screen.getByPlaceholderText("Choose a fruit"));
          await fireEvent.layout(
            screen.getByTestId("combobox-positioner", { includeHiddenElements: true }),
            { x: 0, y: 0, width: 160, height: 200 },
          );
          const popup = screen.getByTestId("combobox-popup", { includeHiddenElements: true });
          await waitFor(() => expect(popup).toBeVisible());
          const list = screen.getByTestId("fruit-list");
          const start = { identifier: 1, pageX: 100, pageY: 100 };
          const end = { ...start, pageY: 50 };
          await nativeBubble(list, "onTouchStart", {
            nativeEvent: { ...start, timestamp: 1, touches: [start] },
          });
          await nativeBubble(list, "onTouchMove", {
            nativeEvent: { ...end, timestamp: 40, touches: [end] },
          });
          await fireEvent.scroll(list, { nativeEvent: { contentOffset: { x: 0, y: 50 } } });
          await nativeBubble(list, "onTouchEnd", {
            nativeEvent: { ...end, timestamp: 130, touches: [], changedTouches: [end] },
          });
          expect(screen.getByTestId("popover-popup")).toBeVisible();
          expect(popup).toBeVisible();
        });
      });
    },
  );

  describe("data-instant with a controlled `open` prop", () => {
    async function renderControlled() {
      jest.replaceProperty(Platform, "OS", "ios");
      const setOpenRef = React.createRef<(open: boolean) => void>();
      function Controlled() {
        const [open, setOpen] = React.useState(false);
        React.useImperativeHandle(setOpenRef, () => setOpen, []);
        return (
          <Popover.Root open={open} onOpenChange={setOpen}>
            <Popover.Trigger>Trigger</Popover.Trigger>
            <Popover.Portal keepMounted>
              <Popover.Positioner>
                <Popover.Popup testID="popup">Content</Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        );
      }
      await render(<Controlled />);
      const trigger = screen.getByRole("button", { name: "Trigger" });
      await fireEvent(trigger, "focus", { nativeEvent: {} });
      await nativeBubble(trigger, "onKeyDown", { key: "Enter", nativeEvent: { key: "Enter" } });
      const popup = screen.getByTestId("popup", { includeHiddenElements: true });
      expect(popup).toHaveProp("data-open", "");
      expect(popup).toHaveProp("data-instant", "click");
      return { popup, setOpen: (open: boolean) => act(() => setOpenRef.current!(open)) };
    }

    it("keeps the instant type of a close request the parent accepts", async () => {
      const { popup } = await renderControlled();
      await escape(popup);
      await waitFor(() => expect(popup).not.toHaveProp("data-open"));
      expect(popup).toHaveProp("data-instant", "dismiss");
    });

    it("drops the instant type of the open request when the prop closes the popup", async () => {
      const { popup, setOpen } = await renderControlled();
      await setOpen(false);
      await waitFor(() => expect(popup).not.toHaveProp("data-open"));
      expect(popup).not.toHaveProp("data-instant");
    });

    it("drops the instant type of a dismissal when the prop reopens the popup", async () => {
      const { popup, setOpen } = await renderControlled();
      await escape(popup);
      await waitFor(() => expect(popup).not.toHaveProp("data-open"));
      await setOpen(true);
      await waitFor(() => expect(popup).toHaveProp("data-open", ""));
      expect(popup).not.toHaveProp("data-instant");
    });
  });

  describe("hover open after a dismissal", () => {
    nativeClock.withFakeTimers();

    it("renders the open popup without the dismissal instant type", async () => {
      const renders: Pick<Popover.Popup.State, "open" | "instant">[] = [];
      await render(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={0}>
            Trigger
          </Popover.Trigger>
          <Popover.Portal keepMounted>
            <Popover.Positioner>
              <Popover.Popup
                testID="popup"
                style={(state) => {
                  renders.push({ open: state.open, instant: state.instant });
                  return undefined;
                }}
              >
                Content
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const trigger = screen.getByRole("button", { name: "Trigger" });
      await fireEvent.press(trigger);
      const popup = screen.getByTestId("popup", { includeHiddenElements: true });
      expect(popup).toHaveProp("data-open", "");
      await escape(popup);
      expect(popup).not.toHaveProp("data-open");
      expect(popup).toHaveProp("data-instant", "dismiss");
      await nativePointer(trigger, "pointerLeave");
      renders.length = 0;
      await nativePointer(trigger, "pointerEnter");
      await waitFor(() => expect(popup).toHaveProp("data-open", ""));
      expect(renders.find((entry) => entry.open)).toEqual({ open: true, instant: undefined });
    });

    it("cancels a pending hover open when the `close` action is called", async () => {
      const onOpenChange = jest.fn();
      const actionsRef = React.createRef<Popover.Root.Actions>();
      await render(
        <Popover.Root actionsRef={actionsRef} onOpenChange={onOpenChange}>
          <Popover.Trigger openOnHover delay={100}>
            Trigger
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup testID="popup">Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const trigger = screen.getByRole("button", { name: "Trigger" });
      await nativePointer(trigger, "pointerEnter");
      await act(() => actionsRef.current!.close());
      await nativeClock.tickAsync(200);
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.queryByTestId("popup")).toBeNull();

      await nativePointer(trigger, "pointerLeave");
      await nativePointer(trigger, "pointerEnter");
      await nativeClock.tickAsync(99);
      expect(onOpenChange).not.toHaveBeenCalled();
      await nativeClock.tickAsync(1);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        true,
        expect.objectContaining({ reason: "trigger-hover" }),
      );
    });
  });

  describe("hover intent across opens › with multiple triggers", () => {
    nativeClock.withFakeTimers({ doNotFake: ["queueMicrotask"] });

    function MultipleTriggers({
      delay = 0,
      onOpenChange,
    }: {
      delay?: number;
      onOpenChange?: Popover.Root.Props<string>["onOpenChange"];
    }) {
      return (
        <Popover.Root<string> onOpenChange={onOpenChange}>
          {({ payload }) => (
            <>
              <Popover.Trigger payload="A" openOnHover delay={delay} closeDelay={0}>
                A
              </Popover.Trigger>
              <Popover.Trigger payload="B" openOnHover delay={delay} closeDelay={0}>
                B
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner>
                  <Popover.Popup testID="popup">Details for {payload}</Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </>
          )}
        </Popover.Root>
      );
    }

    function trigger(name: string) {
      return screen.getByRole("button", { name });
    }

    function assertPayload(payload: string) {
      expect(screen.getByTestId("popup", { includeHiddenElements: true })).toHaveTextContent(
        `Details for ${payload}`,
      );
    }

    async function pressTrigger(target: ReturnType<typeof trigger>) {
      await nativePointer(target, "pointerDown", { pointerType: "mouse" });
      await fireEvent(target, "pressIn", { nativeEvent: { pointerType: "mouse" } });
      await nativePointer(target, "pointerUp", { pointerType: "mouse" });
      await fireEvent.press(target, {
        nativeEvent: { type: "click", pointerType: "mouse", detail: 1 },
      });
    }

    it("keeps a click-opened popup open when the pointer leaves its trigger", async () => {
      await render(<MultipleTriggers />);
      const first = trigger("A");
      await nativePointer(first, "pointerEnter");
      await pressTrigger(first);
      assertPayload("A");
      await nativePointer(first, "pointerLeave");
      await nativeClock.tickAsync(100);
      assertPayload("A");
    });

    it("closes on leave when hovering another trigger takes over a click-opened popup", async () => {
      await render(<MultipleTriggers />);
      const first = trigger("A");
      const second = trigger("B");
      await nativePointer(first, "pointerEnter");
      await pressTrigger(first);
      assertPayload("A");
      await nativePointer(first, "pointerLeave");
      await nativePointer(second, "pointerEnter");
      assertPayload("B");
      await nativePointer(second, "pointerLeave");
      await nativeClock.tickAsync(100);
      expect(screen.queryByTestId("popup", { includeHiddenElements: true })).toBeNull();
    });

    it("does not move back to a clicked trigger when its pending hover delay elapses after another trigger takes over", async () => {
      const onOpenChange = jest.fn();
      await render(<MultipleTriggers delay={300} onOpenChange={onOpenChange} />);
      const first = trigger("A");
      const second = trigger("B");
      await nativePointer(first, "pointerEnter");
      await nativeClock.tickAsync(100);
      await pressTrigger(first);
      assertPayload("A");
      await nativePointer(first, "pointerLeave");
      await nativePointer(second, "pointerEnter");
      assertPayload("B");
      onOpenChange.mockClear();
      await nativeClock.tickAsync(300);
      expect(onOpenChange).not.toHaveBeenCalled();
      assertPayload("B");
    });
  });

  describe("nested popups from other families", () => {
    async function renderPopoverWithMenuTriggers(
      onOpenChange?: Popover.Root.Props["onOpenChange"],
    ) {
      const handle = Menu.createHandle<number>();
      await renderUnderPortalHost(
        <Popover.Root defaultOpen onOpenChange={onOpenChange}>
          <Popover.Trigger>Popover</Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner testID="popover-popup-positioner">
              <Popover.Popup testID="popover-popup">
                <Menu.Trigger handle={handle} id="menu-trigger-1" payload={1}>
                  Menu 1
                </Menu.Trigger>
                <Menu.Trigger handle={handle} id="menu-trigger-2" payload={2}>
                  Menu 2
                </Menu.Trigger>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
          <Menu.Root handle={handle}>
            {({ payload }) => (
              <Menu.Portal>
                <Menu.Positioner testID="menu-popup-positioner">
                  <Menu.Popup testID="menu-popup">
                    <Menu.Item>{`Item ${String(payload)}`}</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            )}
          </Menu.Root>
        </Popover.Root>,
      );
      await placeNestedFixturePopover("Popover", "popover-popup");
      const first = screen.getByRole("button", { name: "Menu 1" });
      const second = screen.getByRole("button", { name: "Menu 2" });
      await fireEvent.press(first);
      await placeNestedFixturePopover("Menu 1", "menu-popup");
      await screen.findByRole("menuitem", { name: "Item 1" });
      expect(first).toHaveProp("data-popup-open", "");
      expect(first).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));
      await fireEvent.press(second);
      await placeNestedFixturePopover("Menu 2", "menu-popup");
      const item = await screen.findByRole("menuitem", { name: "Item 2" });
      return { first, second, item };
    }

    it("keeps the popover open while pressing between the triggers of a nested menu", async () => {
      const onOpenChange = jest.fn();
      const { first, second } = await renderPopoverWithMenuTriggers(onOpenChange);
      expect(first).not.toHaveProp("data-popup-open");
      expect(second).toHaveProp("data-popup-open", "");
      expect(first).toHaveProp("accessibilityState", expect.objectContaining({ expanded: false }));
      expect(second).toHaveProp("accessibilityState", expect.objectContaining({ expanded: true }));
      expect(screen.getByTestId("popover-popup")).toBeVisible();
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("closes on Escape after a nested menu that switched triggers has closed", async () => {
      const { item, second } = await renderPopoverWithMenuTriggers();
      await escape(item);
      await waitFor(() => expect(screen.queryByTestId("menu-popup")).toBeNull());
      expect(screen.getByTestId("popover-popup")).toBeVisible();
      await escape(second);
      await waitFor(() => expect(screen.queryByTestId("popover-popup")).toBeNull());
    });
  });

  describe("popup tree membership", () => {
    async function hoverParent({ hoverChild }: { hoverChild: boolean }) {
      await renderUnderPortalHost(
        <Popover.Root>
          <Popover.Trigger openOnHover delay={0} closeDelay={0}>
            Parent
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner testID="parent-positioner">
              <Popover.Popup testID="parent">
                <Popover.Root>
                  <Popover.Trigger openOnHover={hoverChild} delay={0} closeDelay={0}>
                    Child
                  </Popover.Trigger>
                  <Popover.Portal keepMounted={!hoverChild}>
                    <Popover.Positioner testID="child-positioner">
                      <Popover.Popup testID="child">Child content</Popover.Popup>
                    </Popover.Positioner>
                  </Popover.Portal>
                </Popover.Root>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const trigger = screen.getByRole("button", { name: "Parent" });
      await nativePointer(trigger, "pointerEnter");
      await placeNestedFixturePopover("Parent", "parent");
      const parent = screen.getByTestId("parent");
      await nativePointer(trigger, "pointerLeave", { relatedTarget: parent });
      await nativePointer(parent, "pointerEnter");
      expect(parent).toBeVisible();
      return parent;
    }

    it("closes a hover-opened popover on leave while a kept-mounted popover nested in it is closed", async () => {
      const parent = await hoverParent({ hoverChild: false });
      const child = screen.getByTestId("child", { includeHiddenElements: true });
      expect(child).not.toBeVisible();
      await nativePointer(parent, "pointerLeave");
      await waitFor(() => expect(screen.queryByTestId("parent")).toBeNull());
    });

    it("keeps a hover-opened popover open when the pointer leaves it for an open popover nested in it", async () => {
      const parent = await hoverParent({ hoverChild: true });
      const childTrigger = screen.getByRole("button", { name: "Child" });
      await nativePointer(childTrigger, "pointerEnter");
      await placeNestedFixturePopover("Child", "child");
      const child = screen.getByTestId("child");
      await nativePointer(childTrigger, "pointerLeave", { relatedTarget: child });
      await nativePointer(parent, "pointerLeave", { relatedTarget: child });
      await nativePointer(child, "pointerEnter");
      await act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));
      expect(parent).toBeVisible();
      expect(child).toBeVisible();
      await nativePointer(child, "pointerLeave");
      await waitFor(() => expect(screen.queryByTestId("parent")).toBeNull());
      expect(screen.queryByTestId("child")).toBeNull();
    });
  });

  describe("outside press in a dialog outside its React tree", () => {
    it.each([
      { name: "clicking a button", submits: false },
      { name: "pressing Enter in a form input", submits: true },
    ])("stays open when $name inside a modal dialog opened after it", async ({ submits }) => {
      jest.replaceProperty(Platform, "OS", "ios");
      const handle = Dialog.createHandle();
      const onPopoverOpenChange = jest.fn();
      const onSubmit = jest.fn((event: Parameters<NonNullable<Form.Props["onSubmit"]>>[0]) =>
        event.preventDefault(),
      );
      const input = React.createRef<React.ComponentRef<typeof Input>>();
      const insidePress = jest.fn();
      await renderUnderPortalHost(
        <>
          <Popover.Root defaultOpen onOpenChange={onPopoverOpenChange}>
            <Popover.Portal>
              <Popover.Positioner>
                <Popover.Popup testID="popover">
                  <Dialog.Trigger handle={handle}>Open dialog</Dialog.Trigger>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <Dialog.Root handle={handle}>
            <Dialog.Portal>
              <Dialog.Popup testID="dialog" initialFocus={input}>
                <Form onSubmit={onSubmit}>
                  <Input testID="input" ref={input} />
                  <Button type="submit">Submit</Button>
                </Form>
                <Pressable testID="inside-dialog" onPress={insidePress}>
                  <Text>Inside dialog</Text>
                </Pressable>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </>,
      );
      await fireEvent.press(screen.getByRole("button", { name: "Open dialog" }));
      expect(await screen.findByTestId("dialog")).toBeVisible();
      expect(screen.getByTestId("popover", { includeHiddenElements: true })).toBeOnTheScreen();
      const field = screen.getByTestId("input");
      await waitFor(() => expect(nativeFocusObserved(field)).toBe(true));
      if (submits) {
        await nativeBubble(field, "onSubmitEditing", { nativeEvent: { text: "" } });
      } else {
        const button = screen.getByTestId("inside-dialog");
        await nativeOutsidePress(button);
      }
      expect(insidePress).toHaveBeenCalledTimes(submits ? 0 : 1);
      expect(onSubmit).toHaveBeenCalledTimes(submits ? 1 : 0);
      expect(screen.getByTestId("dialog")).toBeVisible();
      expect(screen.getByTestId("popover", { includeHiddenElements: true })).toBeOnTheScreen();
      expect(onPopoverOpenChange).not.toHaveBeenCalled();
    });

    it("closes when pressing inside a modal dialog opened before it", async () => {
      const handle = Popover.createHandle();
      const onOpenChange = jest.fn();
      await renderUnderPortalHost(
        <>
          <Dialog.Root defaultOpen>
            <Dialog.Portal>
              <Dialog.Popup testID="dialog">
                <Popover.Trigger handle={handle}>Open popover</Popover.Trigger>
                <Pressable testID="inside" onPointerDown={(event) => event.preventDefault()}>
                  <Text>Inside dialog</Text>
                </Pressable>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
          <Popover.Root handle={handle} onOpenChange={onOpenChange}>
            <Popover.Portal>
              <Popover.Positioner testID="popover-positioner">
                <Popover.Popup testID="popover" />
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </>,
      );
      await fireEvent.press(screen.getByRole("button", { name: "Open popover" }));
      await placeNestedFixturePopover("Open popover", "popover");
      onOpenChange.mockClear();
      await nativeOutsidePress(screen.getByTestId("inside"));
      await waitFor(() => expect(screen.queryByTestId("popover")).toBeNull());
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "outside-press" }),
      );
      expect(screen.getByTestId("dialog")).toBeVisible();
    });
  });
});

describe("<Popover.Popup /> › openOnHover: delay + click", () => {
  nativeClock.withFakeTimers();

  it("returns focus to the trigger if opened by click before the hover delay completes", async () => {
    await renderUnderPortalHost(
      <Popover.Root>
        <Popover.Trigger openOnHover delay={300}>
          Open
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner testID="popup-positioner">
            <Popover.Popup testID="popup">
              <Popover.Close>Close</Popover.Close>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );
    const trigger = screen.getByRole("button", { name: "Open" });
    await nativePointer(trigger, "pointerEnter");
    await nativePointer(trigger, "pointerMove");
    await nativeClock.tickAsync(100);
    await nativePointer(trigger, "pointerDown");
    await fireEvent(trigger, "pressIn", { nativeEvent: { pointerType: "mouse" } });
    await fireEvent.press(trigger, {
      nativeEvent: { type: "click", pointerType: "mouse", detail: 1 },
    });
    await placeNestedFixturePopover("Open", "popup");
    expect(screen.getByRole("button", { name: "Close" })).toBeVisible();
    await nativeClock.tickAsync(1000);
    expect(nativeFocusObserved(trigger)).toBe(false);
    await fireEvent.press(screen.getByRole("button", { name: "Close" }));
    await nativeClock.tickAsync(50);
    expect(screen.queryByTestId("popup")).toBeNull();
    expect(nativeFocusObserved(trigger)).toBe(true);
  });
});

describe("<Popover.Trigger />", () => {
  describe("prop: disabled", () => {
    async function assertDisabled(custom = false) {
      const onOpenChange = jest.fn();
      await render(
        <Popover.Root onOpenChange={onOpenChange}>
          <Popover.Trigger
            disabled
            {...(custom ? { render: <View />, nativeButton: false } : {})}
          />
          <Popover.Portal>
            <Popover.Positioner>
              <Popover.Popup>Content</Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>,
      );
      const trigger = screen.getByRole("button", { disabled: true });
      expect(trigger).toHaveProp("data-disabled", "");
      expect(trigger).toHaveProp("focusable", false);
      if (custom) expect(trigger).not.toHaveProp("disabled");
      await fireEvent.press(trigger);
      expect(screen.queryByText("Content")).toBeNull();
      expect(onOpenChange).not.toHaveBeenCalled();
    }

    it("disables the popover", () => assertDisabled());
    it("custom element", () => assertDisabled(true));
  });

  it("should toggle closed with Enter or Space when rendering a <div>", async () => {
    jest.replaceProperty(Platform, "OS", "ios");
    await render(
      <Popover.Root>
        <Popover.Trigger render={<View />} nativeButton={false} testID="trigger">
          Toggle
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner>
            <Popover.Popup testID="popup">Content</Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>,
    );
    const trigger = screen.getByTestId("trigger");
    async function key(key: "Enter" | " ") {
      await nativeBubble(trigger, "onKeyDown", { key, nativeEvent: { key } });
      await nativeBubble(trigger, "onKeyUp", { key, nativeEvent: { key } });
    }
    async function focusTrigger() {
      await act(() => nativePublicHost(trigger).focus());
      await fireEvent(trigger, "focus", { nativeEvent: {} });
    }
    const popupOptions = { includeHiddenElements: true };
    await focusTrigger();
    await key("Enter");
    expect(screen.getByTestId("popup", popupOptions)).toHaveProp("data-open", "");
    await focusTrigger();
    await key("Enter");
    await waitFor(() => expect(screen.queryByTestId("popup", popupOptions)).toBeNull());
    await key("Enter");
    expect(screen.getByTestId("popup", popupOptions)).toHaveProp("data-open", "");
    await focusTrigger();
    await key(" ");
    await waitFor(() => expect(screen.queryByTestId("popup", popupOptions)).toBeNull());
    await key(" ");
    expect(screen.getByTestId("popup", popupOptions)).toHaveProp("data-open", "");
    await focusTrigger();
    await key(" ");
    await waitFor(() => expect(screen.queryByTestId("popup", popupOptions)).toBeNull());
  });
});
