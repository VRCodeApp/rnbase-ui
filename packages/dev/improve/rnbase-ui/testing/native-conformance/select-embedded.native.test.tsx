import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { PortalHost, type PortalHostHandle } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
import { Select } from "@rnbase-ui/react/select";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { DeviceEventEmitter, Dimensions, View } from "react-native";
import { nativePublicHost } from "#overlay-fixture";

const { renderFixture, queryNativeRole } = require("#fixture");
const {
  expectSelectKeyboardFocus,
  focusSelectKeyboardHost,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");

type Measure = (x: number, y: number, width: number, height: number) => void;
const anchor = { measureInWindow: (callback: Measure) => callback(90, 118, 108, 30) };
const selectAnchor = { measureInWindow: (callback: Measure) => callback(115, 158, 108, 30) };
const host = (testID: string) => screen.getByTestId(testID, { includeHiddenElements: true });

function Choice({ value, children }: { value: string; children?: React.ReactNode }) {
  const id = `item-${value}`;
  return (
    <Select.Item value={value} testID={id} ref={selectKeyboardRef(id)}>
      {children ?? value}
    </Select.Item>
  );
}

function PopoverFrame({
  children,
  modal,
  defaultOpen = true,
  onOpenChange,
}: {
  children: React.ReactNode;
  modal?: Popover.Root.Props["modal"];
  defaultOpen?: boolean;
  onOpenChange?: Popover.Root.Props["onOpenChange"];
}) {
  return (
    <PortalHost>
      <Popover.Root defaultOpen={defaultOpen} modal={modal} onOpenChange={onOpenChange}>
        <Popover.Trigger testID="popover-trigger">Open popover</Popover.Trigger>
        <Popover.Portal>
          <Popover.Backdrop testID="popover-backdrop" />
          <Popover.Positioner anchor={anchor}>
            <Popover.Popup testID="popover-popup" initialFocus={false}>
              {children}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </PortalHost>
  );
}

function EmbeddedSelect({
  open,
  defaultValue,
  onOpenChange,
  onValueChange,
  modal = false,
  children,
  popupRef,
  measured = false,
  label,
  placeholder = "Pick one",
  withList = false,
}: {
  open?: boolean;
  defaultValue?: string;
  onOpenChange?: Select.Root.Props<string>["onOpenChange"];
  onValueChange?: Select.Root.Props<string>["onValueChange"];
  modal?: boolean;
  children?: React.ReactNode;
  popupRef?: React.RefCallback<React.ComponentRef<typeof Select.Popup>>;
  measured?: boolean;
  label?: string;
  placeholder?: string;
  withList?: boolean;
}) {
  const trackPopup = selectKeyboardRef("select-popup");
  const trackTrigger = selectKeyboardRef("select-trigger");
  const parent = React.useRef<React.ComponentRef<typeof View> | null>(null);
  const content = children ?? (
    <>
      <Choice value="one">One</Choice>
      <Choice value="two">Two</Choice>
    </>
  );
  const popup = (
    <Select.Positioner
      anchor={selectAnchor}
      testID="select-positioner"
      sideOffset={withList ? 8 : undefined}
      ref={(element) => {
        if (!measured || !element) return;
        Object.defineProperties(element, {
          measureInWindow: {
            configurable: true,
            value: (receive: Measure) => receive(115, 188, 132, 72),
          },
          parentElement: { configurable: true, get: () => parent.current },
        });
      }}
    >
      <Select.Popup
        testID="select-popup"
        ref={(element) => {
          trackPopup(element);
          popupRef?.(element);
        }}
      >
        {withList ? (
          <>
            <Select.ScrollUpArrow />
            <Select.List>{content}</Select.List>
            <Select.ScrollDownArrow />
          </>
        ) : (
          content
        )}
      </Select.Popup>
    </Select.Positioner>
  );
  return (
    <Select.Root
      open={open}
      defaultValue={defaultValue}
      onOpenChange={onOpenChange}
      onValueChange={onValueChange}
      modal={modal}
    >
      {label && <Select.Label>{label}</Select.Label>}
      <Select.Trigger
        testID="select-trigger"
        ref={(element) => {
          if (measured && element)
            Object.defineProperty(element, "measureInWindow", {
              configurable: true,
              value: selectAnchor.measureInWindow,
            });
          trackTrigger(element);
        }}
      >
        <Select.Value
          testID="select-value"
          placeholder={placeholder}
          ref={(element) => {
            if (measured && element)
              Object.defineProperty(element, "measureInWindow", {
                configurable: true,
                value: (receive: Measure) => receive(122, 164, 62, 18),
              });
          }}
        />
      </Select.Trigger>
      <Select.Portal>
        {measured ? (
          <View
            ref={(element) => {
              if (element)
                Object.defineProperty(element, "measureInWindow", {
                  configurable: true,
                  value: (receive: Measure) => receive(0, 0, 400, 720),
                });
              parent.current = element;
            }}
          >
            {popup}
          </View>
        ) : (
          popup
        )}
      </Select.Portal>
    </Select.Root>
  );
}

describe("<Select.Root />", () => {
  it("keeps its list exposed when a second portal of the popup mounts above it", async () => {
    await renderFixture(
      <PortalHost>
        <View testID="underlay">
          <Select.Root defaultOpen>
            <Select.Trigger>Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner anchor={selectAnchor} alignItemWithTrigger={false}>
                <Select.Popup testID="select-popup">
                  <Select.List>
                    <Select.Item value="apple" testID="apple">
                      Apple
                    </Select.Item>
                  </Select.List>
                  <Select.Portal>
                    <Button testID="portalled">Portalled content</Button>
                  </Select.Portal>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </View>
      </PortalHost>,
    );
    await waitFor(() => expect(screen.getByTestId("portalled")).toBeOnTheScreen());
    expect(screen.getByTestId("apple")).toBeOnTheScreen();
    // The modal popup still hides what it does not own.
    expect(screen.queryByTestId("underlay")).toBeNull();
    expect(screen.queryByTestId("underlay", { includeHiddenElements: true })).not.toBeNull();
  });

  it("does not dismiss when pressing portalled content inside the popup but outside the list", async () => {
    const onOpenChange = jest.fn();
    const press = jest.fn();
    const destination = React.createRef<PortalHostHandle>();
    const { user } = await renderSelectKeyboardFixture(
      renderFixture,
      <>
        <PortalHost ref={destination} testID="destination" />
        <PortalHost>
          <Select.Root defaultOpen onOpenChange={onOpenChange}>
            <Select.Trigger>Open</Select.Trigger>
            <Select.Portal>
              <Select.Positioner anchor={selectAnchor}>
                <Select.Popup testID="select-popup">
                  <Select.List>
                    <Choice value="apple">Apple</Choice>
                  </Select.List>
                  <Popover.Root defaultOpen>
                    <Popover.Portal container={destination}>
                      <Button onPress={press}>Portalled content</Button>
                    </Popover.Portal>
                  </Popover.Root>
                </Select.Popup>
              </Select.Positioner>
            </Select.Portal>
          </Select.Root>
        </PortalHost>
      </>,
    );
    const button = screen.getByRole("button", { name: "Portalled content" });
    expect(button).toBeVisible();
    const destinationHost = screen.getByTestId("destination");
    expect(destinationHost).toContainElement(button);
    await user.press(button);
    expect(press).toHaveBeenCalledTimes(1);
    expect(queryNativeRole("getByRole", "list")).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  describe("select inside popover", () => {
    function withMouseClock(test: () => Promise<void>) {
      return async () => {
        jest.useFakeTimers();
        const window = Dimensions.get("window");
        const screenSize = Dimensions.get("screen");
        await act(() =>
          DeviceEventEmitter.emit("didUpdateDimensions", {
            window: { ...window, width: 400, height: 720 },
            screen: screenSize,
          }),
        );
        try {
          await test();
        } finally {
          await act(() =>
            DeviceEventEmitter.emit("didUpdateDimensions", { window, screen: screenSize }),
          );
          jest.useRealTimers();
        }
      };
    }

    async function sendPointer(
      target: string,
      type: "pointerDown" | "pointerMove" | "pointerUp",
      x = 169,
      y = 173,
    ) {
      await selectKeyboardPointer(host(target), type, {
        pointerType: "mouse",
        pointerId: 12,
        isPrimary: true,
        button: 0,
        buttons: type === "pointerUp" ? 0 : 1,
        screenX: x,
        screenY: y,
        pageX: x,
        pageY: y,
      });
    }

    async function openAligned() {
      await sendPointer("select-trigger", "pointerDown");
      expect(host("select-trigger").props.accessibilityState.expanded).toBe(true);
      await fireEvent.layout(host("select-positioner"), {
        x: 115,
        y: 188,
        width: 132,
        height: 72,
      });
      await waitFor(() => expect(host("select-positioner")).toHaveProp("data-side", "none"));
    }

    async function outsideHold() {
      const backdrop = host("popover-backdrop");
      const outside = { pageX: 400, pageY: 20, identifier: 1 };
      await fireEvent(backdrop, "touchStart", {
        nativeEvent: { ...outside, touches: [outside] },
      });
      await act(() => jest.advanceTimersByTimeAsync(50));
      await fireEvent(backdrop, "touchEnd", {
        nativeEvent: { ...outside, touches: [], changedTouches: [outside] },
      });
      await fireEvent.press(backdrop, { nativeEvent: outside });
    }

    async function verifyReopening(reopen: boolean) {
      const popoverChange = jest.fn();
      const onValueChange = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <PopoverFrame defaultOpen={!reopen} onOpenChange={popoverChange}>
          <EmbeddedSelect
            modal
            measured
            defaultValue={reopen ? undefined : "gala"}
            label={reopen ? "Apple" : undefined}
            placeholder={reopen ? "Select apple" : "Pick one"}
            withList={reopen}
            onValueChange={onValueChange}
          >
            <Choice value="gala">Gala</Choice>
            <Choice value="fuji">Fuji</Choice>
            {reopen && <Choice value="honeycrisp">Honeycrisp</Choice>}
          </EmbeddedSelect>
        </PopoverFrame>,
      );
      if (reopen) {
        await user.press(host("popover-trigger"));
        await user.press(host("select-trigger"));
        await user.press(host("item-gala"));
        expect(host("select-trigger").props.accessibilityState.expanded).toBe(false);
        expect(onValueChange).toHaveBeenCalledWith(
          "gala",
          expect.objectContaining({ reason: "item-press" }),
        );
      }
      expect(host("popover-popup")).toBeVisible();
      await openAligned();
      expect(host("item-gala").props.accessibilityState.selected).toBe(true);
      const callCount = onValueChange.mock.calls.length;
      await sendPointer("item-gala", "pointerUp");
      expect(onValueChange).toHaveBeenCalledTimes(callCount);
      expect(host("select-trigger").props.accessibilityState.expanded).toBe(true);
      await user.press(host("item-fuji"));
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(
        reopen ? ["gala", "fuji"] : ["fuji"],
      );
      expect(host("select-value")).toHaveTextContent(/^fuji$/);
      expect(host("select-trigger").props.accessibilityState.expanded).toBe(false);
      expect(queryNativeRole("queryByRole", "list")).toBeNull();
      expect(host("popover-popup")).toBeVisible();

      await outsideHold();
      await waitFor(() => expect(screen.queryByTestId("popover-popup")).toBeNull());
      expect(popoverChange.mock.calls).toEqual([
        ...(reopen ? [[true, expect.objectContaining({ reason: "trigger-press" })]] : []),
        [false, expect.objectContaining({ reason: "outside-press" })],
      ]);
    }

    it(
      "dismisses the popover with one outside press after reopening an aligned select",
      withMouseClock(() => verifyReopening(false)),
    );

    it(
      "dismisses the popover after reopening a selected aligned select",
      withMouseClock(() => verifyReopening(true)),
    );

    it(
      "does not consume the next outside press after a native drag from a modal select trigger outside all popups",
      withMouseClock(async () => {
        const popoverChange = jest.fn();
        const selectChange = jest.fn();
        await renderSelectKeyboardFixture(
          renderFixture,
          <PopoverFrame onOpenChange={popoverChange}>
            <EmbeddedSelect measured modal onOpenChange={selectChange} />
          </PopoverFrame>,
        );
        await openAligned();
        await sendPointer("select-trigger", "pointerMove", 400, 20);
        await sendPointer("select-trigger", "pointerUp", 400, 20);
        expect(host("select-trigger").props.accessibilityState.expanded).toBe(false);
        expect(queryNativeRole("queryByRole", "list")).toBeNull();
        expect(selectChange.mock.calls).toEqual([
          [true, expect.objectContaining({ reason: "trigger-press" })],
          [
            false,
            expect.objectContaining({
              reason: "cancel-open",
              event: expect.objectContaining({ screenX: 400, screenY: 20 }),
            }),
          ],
        ]);
        expect(host("popover-popup")).toBeVisible();
        expect(popoverChange).not.toHaveBeenCalled();

        await fireEvent.press(host("popover-backdrop"));
        await waitFor(() => expect(screen.queryByTestId("popover-popup")).toBeNull());
        expect(popoverChange.mock.calls).toEqual([
          [false, expect.objectContaining({ reason: "outside-press" })],
        ]);
      }),
    );

    it("keeps a modal popover open when choosing a non-modal aligned select item", async () => {
      const popoverChange = jest.fn();
      const selectChange = jest.fn();
      const valueChange = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <PopoverFrame modal onOpenChange={popoverChange}>
          <EmbeddedSelect onOpenChange={selectChange} onValueChange={valueChange} />
        </PopoverFrame>,
      );
      await selectKeyboardPointer(host("select-trigger"), "pointerDown");
      await user.press(host("select-trigger"));
      expect(queryNativeRole("getByRole", "list")).toBeVisible();
      await user.press(screen.getByRole("option", { name: "Two" }));
      expect(queryNativeRole("queryByRole", "list")).toBeNull();
      expect(host("popover-popup")).toBeVisible();
      expect(popoverChange).not.toHaveBeenCalled();
      expect(selectChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press" })],
        [false, expect.objectContaining({ reason: "item-press" })],
      ]);
      expect(valueChange).toHaveBeenCalledTimes(1);
      expect(valueChange).toHaveBeenCalledWith(
        "two",
        expect.objectContaining({ reason: "item-press" }),
      );
      expect(valueChange.mock.lastCall?.[1].event).toBe(selectChange.mock.lastCall?.[1].event);
    });

    it("does not bubble Escape from a non-modal select to the popover", async () => {
      const popoverChange = jest.fn();
      const selectChange = jest.fn();
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <PopoverFrame onOpenChange={popoverChange}>
          <EmbeddedSelect onOpenChange={selectChange} />
        </PopoverFrame>,
      );
      await user.press(host("select-trigger"));
      expect(queryNativeRole("getByRole", "list")).toBeVisible();
      await focusSelectKeyboardHost(host("select-popup"));
      await selectKeyboard("{Escape}");
      expect(queryNativeRole("queryByRole", "list")).toBeNull();
      expect(host("popover-popup")).toBeVisible();
      expect(popoverChange).not.toHaveBeenCalled();
      expect(selectChange.mock.calls).toEqual([
        [true, expect.objectContaining({ reason: "trigger-press" })],
        [false, expect.objectContaining({ reason: "escape-key" })],
      ]);
    });

    it("returns focus to the opener when a select is opened programmatically inside a popover", async () => {
      const openerRef = React.createRef<React.ComponentRef<typeof Button>>();
      const popupRef = React.createRef<React.ComponentRef<typeof Select.Popup>>();
      const valueChange = jest.fn();
      const openChange = jest.fn();
      let requestPopupFocus: ReturnType<typeof observeFocus> | undefined;

      function observeFocus(element: { focus: () => void }) {
        const focus = jest.fn(element.focus.bind(element));
        Object.defineProperty(element, "focus", { configurable: true, value: focus });
        return focus;
      }

      const trackPopup: React.RefCallback<React.ComponentRef<typeof Select.Popup>> = (element) => {
        popupRef.current = element;
        if (element && !requestPopupFocus) requestPopupFocus = observeFocus(element);
      };

      async function deliverCapture(
        node: ReturnType<typeof host>,
        phase: "focus" | "blur",
        target: object,
      ) {
        const handler = phase === "focus" ? "onFocusCapture" : "onBlurCapture";
        const path: (typeof node)[] = [];
        for (let ancestor: typeof node | null = node; ancestor; ancestor = ancestor.parent) {
          if (typeof ancestor.type === "string" && typeof ancestor.props[handler] === "function") {
            path.push(ancestor);
          }
        }
        // Fabric visits every host in capture order. fireEvent only invokes the nearest handler.
        const event = { target, currentTarget: target, nativeEvent: { target } };
        await act(() => {
          for (const ancestor of path.reverse()) {
            event.currentTarget = nativePublicHost(ancestor);
            ancestor.props[handler](event);
          }
        });
      }

      function Controlled() {
        const [open, setOpen] = React.useState(false);
        const trackOpener = selectKeyboardRef("select-opener");
        return (
          <PopoverFrame>
            <Button
              testID="select-opener"
              ref={(host) => {
                openerRef.current = host;
                trackOpener(host);
              }}
              onPress={() => setOpen(true)}
            >
              Open select programmatically
            </Button>
            <EmbeddedSelect
              open={open}
              modal
              popupRef={trackPopup}
              onOpenChange={(next, details) => {
                openChange(next, details.reason);
                setOpen(next);
              }}
              onValueChange={(next, details) => valueChange(next, details.reason)}
            />
          </PopoverFrame>
        );
      }

      const { user } = await renderSelectKeyboardFixture(renderFixture, <Controlled />);
      const opener = screen.getByRole("button", { name: "Open select programmatically" });
      await focusSelectKeyboardHost(opener);
      if (!openerRef.current) throw new Error("Missing native opener host");
      // PortalHost tracks capture separately from the focus notification delivered by the fixture.
      await deliverCapture(opener, "focus", openerRef.current);
      await user.press(opener);
      expect(queryNativeRole("getByRole", "list")).toBeVisible();
      await waitFor(() => expect(requestPopupFocus).toHaveBeenCalled());
      if (!popupRef.current) throw new Error("Missing native popup host");
      await deliverCapture(opener, "blur", openerRef.current);
      await deliverCapture(host("select-popup"), "focus", popupRef.current);
      const returnFocus = observeFocus(openerRef.current);

      await user.press(screen.getByRole("option", { name: "Two" }));
      await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
      await waitFor(() => expect(returnFocus).toHaveBeenCalledTimes(1));
      expect(host("popover-popup")).toBeVisible();
      expect(openChange.mock.calls).toEqual([[false, "item-press"]]);
      expect(valueChange.mock.calls).toEqual([["two", "item-press"]]);
    });
  });
});

describe("<Select.Popup />", () => {
  it("moves focus into the items when the boundary item is already highlighted", async () => {
    await renderSelectKeyboardFixture(
      renderFixture,
      <EmbeddedSelect defaultValue="a">
        <Button type="button" testID="select-all" ref={selectKeyboardRef("select-all")}>
          Select all
        </Button>
        <Select.List>
          <Choice value="a" />
          <Choice value="b" />
          <Choice value="c" />
        </Select.List>
      </EmbeddedSelect>,
    );
    await focusSelectKeyboardHost(host("select-trigger"));
    await selectKeyboard("{Enter}");
    expect(host("item-a")).toHaveProp("data-highlighted", "");
    await focusSelectKeyboardHost(host("select-all"));
    expect(host("item-a")).toHaveProp("data-highlighted", "");
    await selectKeyboard("{ArrowDown}");
    expectSelectKeyboardFocus(host("item-a"));
    await selectKeyboard("{ArrowDown}");
    expectSelectKeyboardFocus(host("item-b"));
  });

  it("passes the keyboard close type of an item press to a finalFocus function", async () => {
    const finalFocus = jest.fn(() => true as const);
    const onOpenChange = jest.fn();
    await renderSelectKeyboardFixture(
      renderFixture,
      <Select.Root onOpenChange={onOpenChange}>
        <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
          Open
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner anchor={selectAnchor}>
            <Select.Popup finalFocus={finalFocus} testID="popup" ref={selectKeyboardRef("popup")}>
              <Choice value="a" />
              <Choice value="b" />
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );
    await focusSelectKeyboardHost(host("trigger"));
    await selectKeyboard("{ArrowDown}");
    expect(queryNativeRole("getByRole", "list")).toBeVisible();
    expectSelectKeyboardFocus(host("item-a"));
    await selectKeyboard("{Enter}");
    await waitFor(() =>
      expect(host("trigger").props.accessibilityState).toMatchObject({ expanded: false }),
    );
    expect(onOpenChange.mock.lastCall?.[1]).toMatchObject({ reason: "item-press" });
    expect(finalFocus).toHaveBeenLastCalledWith("keyboard");
  });
});
