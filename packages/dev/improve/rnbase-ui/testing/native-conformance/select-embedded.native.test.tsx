import * as React from "react";
import { Button } from "@rnbase-ui/react/button";
import { PortalHost, type PortalHostHandle } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
import { Select } from "@rnbase-ui/react/select";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";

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
}: {
  open?: boolean;
  defaultValue?: string;
  onOpenChange?: Select.Root.Props<string>["onOpenChange"];
  onValueChange?: Select.Root.Props<string>["onValueChange"];
  modal?: boolean;
  children?: React.ReactNode;
  popupRef?: React.RefCallback<React.ComponentRef<typeof Select.Popup>>;
}) {
  const trackPopup = selectKeyboardRef("select-popup");
  return (
    <Select.Root
      open={open}
      defaultValue={defaultValue}
      onOpenChange={onOpenChange}
      onValueChange={onValueChange}
      modal={modal}
    >
      <Select.Trigger testID="select-trigger" ref={selectKeyboardRef("select-trigger")}>
        <Select.Value placeholder="Pick one" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner anchor={selectAnchor} testID="select-positioner">
          <Select.Popup
            testID="select-popup"
            ref={(element) => {
              trackPopup(element);
              popupRef?.(element);
            }}
          >
            {children ?? (
              <>
                <Choice value="one">One</Choice>
                <Choice value="two">Two</Choice>
              </>
            )}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}

describe("<Select.Root />", () => {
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
        await fireEvent(node, `${phase}Capture`, { target, nativeEvent: { target } });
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
      // RNTL dispatches each focus phase separately. PortalHost tracks the native capture phase.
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
