import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { ContextMenu } from "@rnbase-ui/react/context-menu";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { PortalHost } from "@rnbase-ui/react/host";
import { Menu } from "@rnbase-ui/react/menu";
import { useState, type ComponentRef, type Ref } from "react";
import { TextInput } from "react-native";

const { queryNativeRole } = require("#fixture");

const anchor = {
  measureInWindow(
    this: void,
    receive: (x: number, y: number, width: number, height: number) => void,
  ) {
    receive(40, 80, 80, 32);
  },
};

function layout(id: string) {
  return fireEvent.layout(screen.getByTestId(id), { x: 0, y: 0, width: 160, height: 124 });
}

async function keyDown(
  input: ReturnType<typeof screen.getByTestId>,
  key: string,
  popupID?: string,
) {
  const event = {
    type: "keydown",
    key,
    nativeEvent: { key, type: "keydown" },
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
  };
  await fireEvent(input, "keyPress", event);
  if (popupID && !event.stopPropagation.mock.calls.length) {
    // The renderer stops at the first host with a handler. Forward the unhandled key to the popup.
    await fireEvent(screen.getByTestId(popupID), "keyDown", event);
  }
}

type InputHost = ComponentRef<typeof TextInput>;
type NativeNode = ReturnType<typeof screen.getByTestId>;

function responderTouch(target: NativeNode, pageX: number, pageY: number) {
  const touch = { identifier: 0, pageX, pageY, locationX: pageX - 70, locationY: pageY - 70 };
  return {
    currentTarget: target,
    target,
    nativeEvent: { ...touch, touches: [touch], changedTouches: [touch] },
    persist: jest.fn(),
    preventDefault: jest.fn(),
    stopPropagation: jest.fn(),
  };
}

async function renderContextGesture() {
  const onOpenChange = jest.fn();
  await render(
    <ContextMenu.Root onOpenChange={onOpenChange}>
      <ContextMenu.Trigger testID="trigger">Long press me</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Backdrop testID="context-outside" />
        <ContextMenu.Positioner>
          <ContextMenu.Popup />
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>,
  );
  const trigger = screen.getByTestId("trigger");
  // Give Pressability the bounds it would measure on the native surface.
  Object.defineProperty(trigger, "measure", {
    configurable: true,
    value(callback: (...coordinates: number[]) => void) {
      callback(0, 0, 80, 80, 70, 70);
    },
  });
  return { trigger, onOpenChange };
}

describe("<ContextMenu.Trigger />", () => {
  describe("long press", () => {
    it("should open menu on long press on touchscreen devices", async () => {
      await render(
        <ContextMenu.Root>
          <ContextMenu.Trigger testID="trigger">Long press me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );
      await userEvent.setup().longPress(screen.getByTestId("trigger"), { duration: 500 });
      expect(queryNativeRole("queryByRole", "menu")).not.toBeNull();
    });

    it("does not open on long press when disabled", async () => {
      const onOpenChange = jest.fn();
      await render(
        <ContextMenu.Root disabled onOpenChange={onOpenChange}>
          <ContextMenu.Trigger testID="trigger">Long press me</ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup testID="popup" />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>,
      );
      await userEvent.setup().longPress(screen.getByTestId("trigger"), { duration: 500 });
      expect(screen.queryByTestId("popup")).toBeNull();
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    it("should cancel long press when touch moves beyond threshold", async () => {
      jest.useFakeTimers();
      try {
        const { trigger, onOpenChange } = await renderContextGesture();
        await fireEvent(trigger, "responderGrant", responderTouch(trigger, 100, 100));
        await fireEvent(trigger, "responderMove", responderTouch(trigger, 120, 100));
        await act(() => jest.advanceTimersByTime(500));
        expect(queryNativeRole("queryByRole", "menu")).toBeNull();
        expect(onOpenChange).not.toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    });

    it("keeps a pending long press when touch movement stays within the threshold", async () => {
      jest.useFakeTimers();
      try {
        const { trigger } = await renderContextGesture();
        await fireEvent(trigger, "responderGrant", responderTouch(trigger, 100, 100));
        await fireEvent(trigger, "responderMove", responderTouch(trigger, 105, 105));
        await act(() => jest.advanceTimersByTime(500));
        expect(queryNativeRole("queryByRole", "menu")).not.toBeNull();
      } finally {
        jest.useRealTimers();
      }
    });

    it("cancels a pending long press when the touch ends", async () => {
      jest.useFakeTimers();
      try {
        const { trigger, onOpenChange } = await renderContextGesture();
        const touch = responderTouch(trigger, 100, 100);
        await fireEvent(trigger, "responderGrant", touch);
        await fireEvent(trigger, "responderRelease", {
          ...touch,
          nativeEvent: { ...touch.nativeEvent, touches: [] },
        });
        await act(() => jest.advanceTimersByTime(500));
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(queryNativeRole("queryByRole", "menu")).toBeNull();
      } finally {
        jest.useRealTimers();
      }
    });

    it("cancels a pending long press when the gesture becomes multi-touch", async () => {
      jest.useFakeTimers();
      try {
        const { trigger, onOpenChange } = await renderContextGesture();
        const first = responderTouch(trigger, 100, 100);
        const second = {
          ...responderTouch(trigger, 120, 100).nativeEvent.touches[0],
          identifier: 1,
        };
        const both = {
          ...first,
          nativeEvent: { ...first.nativeEvent, touches: [first.nativeEvent.touches[0], second] },
        };

        await fireEvent(trigger, "touchStart", first);
        await fireEvent(trigger, "responderGrant", first);
        await fireEvent(trigger, "touchMove", both);
        await fireEvent(trigger, "responderMove", both);
        await fireEvent(trigger, "touchMove", first);
        await fireEvent(trigger, "responderMove", first);
        await act(() => jest.advanceTimersByTime(500));
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(queryNativeRole("queryByRole", "menu")).toBeNull();

        const end = { ...first, nativeEvent: { ...first.nativeEvent, touches: [] } };
        await fireEvent(trigger, "touchEnd", end);
        await fireEvent(trigger, "responderRelease", end);
        await fireEvent(trigger, "touchStart", first);
        await fireEvent(trigger, "responderGrant", first);
        await fireEvent(trigger, "touchStart", both);
        await act(() => jest.advanceTimersByTime(500));
        expect(onOpenChange).not.toHaveBeenCalled();
        expect(queryNativeRole("queryByRole", "menu")).toBeNull();

        await fireEvent(trigger, "touchEnd", end);
        await fireEvent(trigger, "responderRelease", end);
        await fireEvent(trigger, "touchStart", first);
        await fireEvent(trigger, "responderGrant", first);
        await act(() => jest.advanceTimersByTime(500));
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(queryNativeRole("queryByRole", "menu")).toBeOnTheScreen();
      } finally {
        jest.useRealTimers();
      }
    });

    it("delays outside-press dismissal after opening from a long press", async () => {
      jest.useFakeTimers();
      try {
        const { trigger } = await renderContextGesture();
        const touch = responderTouch(trigger, 100, 100);
        await fireEvent(trigger, "touchStart", touch);
        await fireEvent(trigger, "responderGrant", touch);
        await act(() => jest.advanceTimersByTime(500));

        const outside = screen.getByTestId("context-outside", { includeHiddenElements: true });
        async function pressOutside() {
          const outsideTouch = responderTouch(outside, 16, 16);
          await fireEvent(outside, "touchStart", outsideTouch);
          await fireEvent.press(outside, {
            ...outsideTouch,
            nativeEvent: { ...outsideTouch.nativeEvent, touches: [] },
          });
        }
        await pressOutside();
        expect(queryNativeRole("queryByRole", "menu")).not.toBeNull();

        await act(() => jest.advanceTimersByTime(500));
        await pressOutside();
        expect(queryNativeRole("queryByRole", "menu")).toBeNull();
      } finally {
        jest.useRealTimers();
      }
    });
  });

  it("should handle nested context menus correctly", async () => {
    await render(
      <PortalHost>
        <ContextMenu.Root>
          <ContextMenu.Trigger testID="outer-trigger">
            outer
            <ContextMenu.Root>
              <ContextMenu.Trigger testID="inner-trigger">inner</ContextMenu.Trigger>
              <ContextMenu.Portal>
                <ContextMenu.Backdrop testID="inner-backdrop" />
                <ContextMenu.Positioner>
                  <ContextMenu.Popup testID="inner-menu" />
                </ContextMenu.Positioner>
              </ContextMenu.Portal>
            </ContextMenu.Root>
          </ContextMenu.Trigger>
          <ContextMenu.Portal>
            <ContextMenu.Positioner>
              <ContextMenu.Popup testID="outer-menu" />
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      </PortalHost>,
    );

    async function openWithSecondaryButton(id: string) {
      const target = screen.getByTestId(id);
      const stopPropagation = jest.fn();
      await fireEvent(target, "pointerDown", {
        currentTarget: target,
        target,
        nativeEvent: { button: 2, pointerType: "mouse", clientX: 24, clientY: 48 },
        preventDefault: jest.fn(),
        stopPropagation,
      });
      expect(stopPropagation).toHaveBeenCalledTimes(1);
    }

    await openWithSecondaryButton("inner-trigger");
    expect(await screen.findByTestId("inner-menu")).toBeOnTheScreen();
    expect(screen.queryByTestId("outer-menu")).toBeNull();

    await userEvent
      .setup()
      .press(screen.getByTestId("inner-backdrop", { includeHiddenElements: true }));
    await waitFor(() => expect(screen.queryByTestId("inner-menu")).toBeNull());

    await openWithSecondaryButton("outer-trigger");
    expect(await screen.findByTestId("outer-menu")).toBeOnTheScreen();
    expect(screen.queryByTestId("inner-menu")).toBeNull();
  });
});

describe("<Menu.Trigger />", () => {
  describe("style hooks", () => {
    it("keeps the data-popup-open attribute and handle.isOpen when a controlled close is vetoed", async () => {
      const handle = Menu.createHandle();
      const onOpenChange = jest.fn();

      function Test() {
        const [open, setOpen] = useState(false);
        return (
          <PortalHost>
            <Menu.Root
              handle={handle}
              open={open}
              onOpenChange={(nextOpen, details) => {
                onOpenChange(nextOpen, details.reason);
                if (nextOpen) setOpen(true);
              }}
            >
              <Menu.Trigger>Actions</Menu.Trigger>
              <Menu.Portal>
                <Menu.Backdrop testID="outside" />
                <Menu.Positioner anchor={anchor} testID="actions-positioner">
                  <Menu.Popup>
                    <Menu.Item>Item</Menu.Item>
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </PortalHost>
        );
      }

      const user = userEvent.setup();
      await render(<Test />);
      const trigger = screen.getByRole("button", { name: "Actions" });
      await user.press(trigger);
      await layout("actions-positioner");
      await queryNativeRole("findByRole", "menu");
      expect(trigger).toHaveProp("data-popup-open", "");
      expect(handle.isOpen).toBe(true);

      await user.press(screen.getByTestId("outside", { includeHiddenElements: true }));
      expect(onOpenChange).toHaveBeenLastCalledWith(false, "outside-press");
      expect(queryNativeRole("getByRole", "menu")).toHaveProp("data-open", "");
      expect(trigger).toHaveProp("data-popup-open", "");
      expect(handle.isOpen).toBe(true);
    });
  });
});

function FilterableSubmenu({
  direction,
  parent,
  child,
}: {
  direction: "ltr" | "rtl";
  parent: Ref<InputHost>;
  child: Ref<InputHost>;
}) {
  return (
    <PortalHost>
      <DirectionProvider direction={direction}>
        <Menu.FilterProvider>
          <Menu.Root defaultOpen>
            <Menu.Trigger>Actions</Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner anchor={anchor} testID="actions-positioner">
                <Menu.Popup>
                  <Menu.Input
                    ref={parent}
                    testID="actions-input"
                    accessibilityLabel="Filter actions"
                  />
                  <Menu.List>
                    <Menu.FilterProvider>
                      <Menu.SubmenuRoot>
                        <Menu.SubmenuTrigger
                          ref={(handle) => {
                            if (handle) handle.measureInWindow = anchor.measureInWindow;
                          }}
                        >
                          Move to folder
                        </Menu.SubmenuTrigger>
                        <Menu.Portal>
                          <Menu.Positioner testID="folders-positioner">
                            <Menu.Popup testID="folders-popup">
                              <Menu.Input
                                ref={child}
                                testID="folders-input"
                                accessibilityLabel="Filter folders"
                              />
                              <Menu.List>
                                <Menu.Item>Documents</Menu.Item>
                              </Menu.List>
                            </Menu.Popup>
                          </Menu.Positioner>
                        </Menu.Portal>
                      </Menu.SubmenuRoot>
                    </Menu.FilterProvider>
                    <Menu.Item>Delete</Menu.Item>
                  </Menu.List>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
        </Menu.FilterProvider>
      </DirectionProvider>
    </PortalHost>
  );
}

describe("<Menu.FilterProvider><Menu.Root/></Menu.FilterProvider>", () => {
  describe("filtering", () => {
    it("opens a virtually focused submenu with the keyboard", async () => {
      const parentFocus = jest.fn();
      const childFocus = jest.fn();
      let focusedInput: InputHost | undefined;
      jest.spyOn(TextInput.State, "currentlyFocusedInput").mockImplementation(() => focusedInput);
      await render(
        <FilterableSubmenu
          direction="ltr"
          parent={(input) => {
            if (input) {
              Object.defineProperty(input, "focus", {
                configurable: true,
                value() {
                  focusedInput = input;
                  parentFocus();
                },
              });
            }
          }}
          child={(input) => {
            if (input) {
              Object.defineProperty(input, "focus", {
                configurable: true,
                value() {
                  focusedInput = input;
                  childFocus();
                },
              });
            }
          }}
        />,
      );
      await layout("actions-positioner");

      const parentInput = screen.getByTestId("actions-input");
      // The RN test renderer records the native focus request without moving device focus.
      await waitFor(() => expect(parentFocus).toHaveBeenCalled());
      parentFocus.mockClear();
      await fireEvent(parentInput, "focus", { nativeEvent: {} });
      await keyDown(parentInput, "ArrowDown");

      const trigger = screen.getByRole("menuitem", { name: "Move to folder" });
      expect(trigger.props.nativeID).toEqual(expect.any(String));
      expect(parentInput).toHaveProp("aria-activedescendant", trigger.props.nativeID);
      await keyDown(parentInput, "ArrowRight");
      await layout("folders-positioner");

      const submenuInput = screen.getByTestId("folders-input");
      await waitFor(() => expect(childFocus).toHaveBeenCalled());
      await fireEvent(parentInput, "blur", { nativeEvent: {} });
      await fireEvent(submenuInput, "focus", { nativeEvent: {} });
      expect(submenuInput.props["data-highlighted"]).toBeUndefined();
      const documents = screen.getByRole("menuitem", { name: "Documents" });
      expect(documents.props.nativeID).toEqual(expect.any(String));
      expect(submenuInput).toHaveProp("aria-activedescendant", documents.props.nativeID);
      expect(parentInput.props["aria-activedescendant"]).toBeUndefined();

      await keyDown(submenuInput, "ArrowLeft", "folders-popup");
      await waitFor(() => expect(parentFocus).toHaveBeenCalled());
      await fireEvent(parentInput, "focus", { nativeEvent: {} });
      expect(parentInput).toHaveProp("aria-activedescendant", trigger.props.nativeID);

      await keyDown(parentInput, "ArrowDown");
      const next = screen.getByRole("menuitem", { name: "Delete" });
      expect(next.props.nativeID).toEqual(expect.any(String));
      expect(parentInput).toHaveProp("aria-activedescendant", next.props.nativeID);
    });
  });
});
