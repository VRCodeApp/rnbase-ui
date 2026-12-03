import * as React from "react";
import { AlertDialog } from "@rnbase-ui/react/alert-dialog";
import { Dialog } from "@rnbase-ui/react/dialog";
import { Menu } from "@rnbase-ui/react/menu";
import { Select } from "@rnbase-ui/react/select";
import { Toolbar } from "@rnbase-ui/react/toolbar";
import { fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo, Platform, Pressable, TextInput, View } from "react-native";

type Host = ReturnType<typeof screen.getByTestId>;
type ViewRef = React.ComponentRef<typeof View>;

function keyEvent(key: string, target?: ViewRef | null) {
  const stopPropagation = jest.fn();
  return {
    type: "keydown",
    key,
    target,
    currentTarget: target,
    nativeEvent: { key, type: "keydown" },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
    stopPropagation,
    isPropagationStopped() {
      return stopPropagation.mock.calls.length > 0;
    },
  };
}

async function activate(button: Host, key: "Enter" | " ") {
  const down = keyEvent(key);
  await fireEvent(button, "keyDown", down);
  await fireEvent(button, "keyUp", keyEvent(key));
  if (key === "Enter" && Platform.OS === "android") {
    expect(down.defaultPrevented).toBe(false);
    await userEvent.setup().press(button);
  }
}

async function popupKey(item: Host, popup: Host, key: string) {
  const event = keyEvent(key);
  await fireEvent(item, "keyDown", event);
  // RNTL calls the nearest handler. A key event on the native item continues
  // to the popup unless the item consumed it.
  if (!event.isDefaultPrevented() && !event.isPropagationStopped()) {
    await fireEvent(popup, "keyDown", event);
  }
}

function observeFocus(request: jest.Mock) {
  return (node: ViewRef | null) => {
    if (node) Object.defineProperty(node, "focus", { configurable: true, value: request });
  };
}

describe("<Toolbar.Button />", () => {
  describe("prop: nativeButton", () => {
    async function customActivation(key: "Enter" | " ") {
      const renderedPress = jest.fn();
      const toolbarPress = jest.fn();
      await render(
        <Toolbar.Root>
          <Toolbar.Button
            nativeButton={false}
            onPress={toolbarPress}
            render={<Pressable onPress={renderedPress} />}
          >
            Save
          </Toolbar.Button>
        </Toolbar.Root>,
      );
      const button = screen.getByRole("button", { name: "Save" });
      expect(button).toHaveProp("data-composite-highlighted", "");
      await fireEvent(button, "focus", { nativeEvent: {} });
      await activate(button, key);
      expect(renderedPress).toHaveBeenCalledTimes(1);
      expect(toolbarPress).toHaveBeenCalledTimes(1);
    }

    it("custom element: dispatches real clicks from Space keyboard activation", async () => {
      await customActivation(" ");
    });

    it("custom element: dispatches real clicks from Enter keyboard activation", async () => {
      await customActivation("Enter");
    });
  });

  describe("prop: disabled", () => {
    it("allows hover handlers while blocking activation", async () => {
      const onPress = jest.fn();
      const onPointerMove = jest.fn();
      await render(
        <Toolbar.Root>
          <Toolbar.Button disabled onPress={onPress} onPointerMove={onPointerMove} />
        </Toolbar.Root>,
      );
      const button = screen.getByRole("button", { disabled: true });
      expect(button).toHaveProp("focusable", true);
      expect(button).toHaveProp("data-disabled", "");
      await fireEvent(button, "pointerMove", { nativeEvent: { pointerType: "mouse" } });
      expect(onPointerMove).toHaveBeenCalledTimes(1);
      await userEvent.setup().press(button);
      expect(onPress).not.toHaveBeenCalled();
    });
  });

  describe("rendering other Base UI components", () => {
    async function popupInsideToolbar(kind: "modal" | "nonmodal") {
      const onOpenChange = jest.fn();
      const focus = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation(() => {});
      const popupRef = React.createRef<ViewRef>();
      const triggerRef = React.createRef<ViewRef>();
      const siblingFocus = jest.fn();
      const modal = kind === "modal";
      const button = (
        <Toolbar.Button
          render={
            modal ? <AlertDialog.Trigger ref={triggerRef} /> : <Dialog.Trigger ref={triggerRef} />
          }
        >
          Open
        </Toolbar.Button>
      );
      await render(
        <Toolbar.Root>
          {modal ? (
            <AlertDialog.Root onOpenChange={onOpenChange}>
              {button}
              <AlertDialog.Portal>
                <AlertDialog.Backdrop />
                <AlertDialog.Popup ref={popupRef} testID="popup">
                  <AlertDialog.Title>title text</AlertDialog.Title>
                </AlertDialog.Popup>
              </AlertDialog.Portal>
            </AlertDialog.Root>
          ) : (
            <Dialog.Root modal={false} onOpenChange={onOpenChange}>
              {button}
              <Dialog.Portal>
                <Dialog.Popup ref={popupRef} testID="popup" />
              </Dialog.Portal>
            </Dialog.Root>
          )}
          <Toolbar.Button ref={observeFocus(siblingFocus)} testID="sibling">
            Empty
          </Toolbar.Button>
        </Toolbar.Root>,
      );
      const trigger = screen.getByRole("button", { name: "Open" });
      expect(screen.queryByTestId("popup")).toBeNull();
      async function expectFocus(ref: React.RefObject<ViewRef | null>) {
        await waitFor(() => {
          expect(
            focus.mock.calls.some(([target, event]) => target === ref.current && event === "focus"),
          ).toBe(true);
        });
      }
      return { modal, trigger, onOpenChange, expectFocus, popupRef, triggerRef, siblingFocus };
    }

    async function expectKeyIsolation(kind: "modal" | "nonmodal") {
      const { trigger, expectFocus, popupRef, siblingFocus, modal } =
        await popupInsideToolbar(kind);
      await userEvent.setup().press(trigger);
      const popup = await screen.findByTestId("popup");
      expect(popup).toHaveProp("role", modal ? "alertdialog" : "dialog");
      await expectFocus(popupRef);
      const arrow = keyEvent("ArrowRight");
      await fireEvent(popup, "keyDown", arrow);
      expect(arrow.stopPropagation).toHaveBeenCalled();
      expect(siblingFocus).not.toHaveBeenCalled();
      expect(trigger).toHaveProp("data-composite-highlighted", "");
      expect(screen.getByTestId("popup")).toBeVisible();
    }

    describe("Dialog", () => {
      it("prevents composite keydowns from escaping", async () => {
        await expectKeyIsolation("nonmodal");
      });
    });

    describe("AlertDialog", () => {
      it("handles interactions", async () => {
        const { trigger, onOpenChange, expectFocus, popupRef, triggerRef } =
          await popupInsideToolbar("modal");
        expect(trigger).toHaveProp("data-composite-highlighted", "");
        await fireEvent(trigger, "focus", { nativeEvent: {} });
        expect(onOpenChange).not.toHaveBeenCalled();

        await activate(trigger, "Enter");
        const popup = await screen.findByTestId("popup");
        expect(screen.getByText("title text")).toBeVisible();
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenNthCalledWith(1, true, expect.anything());
        await expectFocus(popupRef);

        await fireEvent(popup, "keyDown", keyEvent("Escape"));
        await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
        expect(onOpenChange).toHaveBeenCalledTimes(2);
        expect(onOpenChange).toHaveBeenNthCalledWith(2, false, expect.anything());
        await expectFocus(triggerRef);
      });

      it("prevents composite keydowns from escaping", async () => {
        await expectKeyIsolation("modal");
      });
    });

    describe("Menu", () => {
      it("handles interactions", async () => {
        const onOpenChange = jest.fn();
        const onClick = jest.fn();
        const triggerFocus = jest.fn();
        const itemFocus = Array.from({ length: 3 }, () => jest.fn());
        await render(
          <Toolbar.Root>
            <Menu.Root onOpenChange={onOpenChange}>
              <Toolbar.Button
                onClick={onClick}
                render={<Menu.Trigger ref={observeFocus(triggerFocus)}>Toggle</Menu.Trigger>}
              />
              <Menu.Portal>
                <Menu.Positioner>
                  <Menu.Popup testID="popup">
                    {itemFocus.map((focus, index) => (
                      <Menu.Item key={index} ref={observeFocus(focus)} testID={`item-${index}`}>
                        {index + 1}
                      </Menu.Item>
                    ))}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.Root>
          </Toolbar.Root>,
        );
        const trigger = screen.getByRole("button", { name: "Toggle" });
        expect(screen.queryByTestId("popup")).toBeNull();
        expect(trigger).toHaveProp("data-composite-highlighted", "");
        await fireEvent(trigger, "focus", { nativeEvent: {} });
        await activate(trigger, "Enter");
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenCalledTimes(1);
        expect(onOpenChange).toHaveBeenLastCalledWith(true, expect.anything());
        const popup = screen.getByTestId("popup");
        expect(popup).toHaveProp("role", "menu");

        async function expectHighlighted(index: number) {
          const item = screen.getByTestId(`item-${index}`);
          await waitFor(() => expect(item).toHaveProp("data-highlighted", ""));
          expect(itemFocus[index]).toHaveBeenCalled();
          return item;
        }
        await popupKey(await expectHighlighted(0), popup, "ArrowDown");
        await popupKey(await expectHighlighted(1), popup, "ArrowDown");
        await popupKey(await expectHighlighted(2), popup, "ArrowUp");
        await popupKey(await expectHighlighted(1), popup, "Escape");
        await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
        expect(onOpenChange).toHaveBeenCalledTimes(2);
        expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything());
        await waitFor(() => expect(triggerFocus).toHaveBeenCalled());
      });
    });

    describe("Select", () => {
      it("handles interactions", async () => {
        const onValueChange = jest.fn();
        const triggerFocus = jest.fn();
        const triggerRef = React.createRef<ViewRef>();
        const firstFocus = jest.fn();
        const secondFocus = jest.fn();
        await render(
          <Toolbar.Root>
            <Select.Root defaultValue="a" onValueChange={onValueChange}>
              <Toolbar.Button
                render={
                  <Select.Trigger
                    nativeButton={false}
                    ref={(node) => {
                      triggerRef.current = node;
                      observeFocus(triggerFocus)(node);
                    }}
                  />
                }
              />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup testID="popup">
                    <Select.Item value="a" ref={observeFocus(firstFocus)}>
                      a
                    </Select.Item>
                    <Select.Item value="b" ref={observeFocus(secondFocus)}>
                      b
                    </Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Toolbar.Root>,
        );
        const trigger = screen.getByRole("combobox");
        expect(screen.queryByTestId("popup")).toBeNull();
        expect(trigger).toHaveProp("data-composite-highlighted", "");
        await fireEvent(trigger, "focus", { nativeEvent: {} });
        await fireEvent(trigger, "keyDown", keyEvent("ArrowDown", triggerRef.current));

        const popup = screen.getByTestId("popup");
        expect(popup).toHaveProp("role", "list");
        const a = screen.getByRole("option", { name: "a" });
        const b = screen.getByRole("option", { name: "b" });
        await waitFor(() => expect(a).toHaveProp("data-highlighted", ""));
        expect(firstFocus).toHaveBeenCalled();
        await popupKey(a, popup, "ArrowDown");
        await waitFor(() => expect(b).toHaveProp("data-highlighted", ""));
        expect(secondFocus).toHaveBeenCalled();
        await activate(b, "Enter");
        await waitFor(() => expect(screen.queryByTestId("popup")).toBeNull());
        await waitFor(() => expect(triggerFocus).toHaveBeenCalled());
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange).toHaveBeenCalledWith("b", expect.anything());
      });
    });
  });
});

describe("<Toolbar.Input />", () => {
  describe("pointer interactions", () => {
    it("does not steal focus while disabled and becomes pointer-focusable when enabled", async () => {
      function Input({ disabled }: { disabled: boolean }) {
        return (
          <Toolbar.Root>
            <Toolbar.Button testID="before" />
            <Toolbar.Input testID="input" disabled={disabled} />
          </Toolbar.Root>
        );
      }
      const { rerender } = await render(<Input disabled />);
      const before = screen.getByTestId("before");
      const input = screen.getByTestId("input");
      await fireEvent(before, "focus", { nativeEvent: {} });
      const pointerDown = {
        nativeEvent: { button: 0, pointerType: "mouse" },
        preventDefault: jest.fn(),
      };
      await fireEvent(input, "pointerDown", pointerDown);
      expect(input).toHaveProp("editable", false);
      expect(before).toHaveProp("data-composite-highlighted", "");

      await rerender(<Input disabled={false} />);
      pointerDown.preventDefault.mockClear();
      await fireEvent(input, "pointerDown", pointerDown);
      expect(pointerDown.preventDefault).not.toHaveBeenCalled();
      expect(input).not.toHaveProp("editable", false);
      await fireEvent(input, "focus", { nativeEvent: {} });
      expect(input).toHaveProp("data-composite-highlighted", "");
    });
  });

  describe("keyboard navigation", () => {
    it.each([
      { orientation: "horizontal", nextKey: "ArrowRight", prevKey: "ArrowLeft" },
      { orientation: "vertical", nextKey: "ArrowDown", prevKey: "ArrowUp" },
    ] as const)("orientation: $orientation", async ({ orientation, nextKey, prevKey }) => {
      const beforeFocus = jest.fn();
      const afterFocus = jest.fn();
      const inputFocus = jest.fn();
      const inputRef = React.createRef<React.ComponentRef<typeof TextInput>>();
      await render(
        <Toolbar.Root orientation={orientation}>
          <Toolbar.Button ref={observeFocus(beforeFocus)} testID="before" />
          <Toolbar.Input
            testID="input"
            defaultValue="abcd"
            ref={(node) => {
              inputRef.current = node;
              if (node)
                Object.defineProperty(node, "focus", { configurable: true, value: inputFocus });
            }}
          />
          <Toolbar.Button ref={observeFocus(afterFocus)} testID="after" />
        </Toolbar.Root>,
      );
      const before = screen.getByTestId("before");
      const input = screen.getByTestId("input");
      const after = screen.getByTestId("after");
      expect(before).toHaveProp("data-composite-highlighted", "");
      await fireEvent(before, "focus", { nativeEvent: {} });
      await fireEvent(before, "keyDown", keyEvent(nextKey));
      expect(inputFocus).toHaveBeenCalledTimes(1);
      expect(input).toHaveProp("selectTextOnFocus", true);
      expect(input).toHaveDisplayValue("abcd");

      async function select(start: number, end: number) {
        await fireEvent(input, "selectionChange", { nativeEvent: { selection: { start, end } } });
      }
      await fireEvent(input, "focus", { nativeEvent: {} });
      await select(0, 4);
      await fireEvent(input, "keyDown", keyEvent("ArrowRight", inputRef.current));
      expect(afterFocus).not.toHaveBeenCalled();
      await select(4, 4);
      await fireEvent(input, "keyDown", keyEvent(nextKey, inputRef.current));
      expect(afterFocus).toHaveBeenCalledTimes(1);
      expect(after).toHaveProp("data-composite-highlighted", "");

      await fireEvent(after, "focus", { nativeEvent: {} });
      await fireEvent(after, "keyDown", keyEvent(prevKey));
      expect(inputFocus).toHaveBeenCalledTimes(2);
      await fireEvent(input, "focus", { nativeEvent: {} });
      await select(0, 4);
      await fireEvent(input, "keyDown", keyEvent("ArrowLeft", inputRef.current));
      expect(beforeFocus).not.toHaveBeenCalled();
      await select(0, 0);
      await fireEvent(input, "keyDown", keyEvent(prevKey, inputRef.current));
      expect(beforeFocus).toHaveBeenCalledTimes(1);
      expect(before).toHaveProp("data-composite-highlighted", "");
    });
  });

  describe("disabled", () => {
    it("does not trap keyboard focus when disabled", async () => {
      const inputFocus = jest.fn();
      await render(
        <>
          <Toolbar.Root>
            <Toolbar.Button testID="before" />
            <Toolbar.Input
              testID="input"
              defaultValue="abcd"
              disabled
              ref={(node) => {
                if (node)
                  Object.defineProperty(node, "focus", { configurable: true, value: inputFocus });
              }}
            />
          </Toolbar.Root>
          <Pressable testID="after" />
        </>,
      );
      const before = screen.getByTestId("before");
      const input = screen.getByTestId("input");
      const after = screen.getByTestId("after");
      await fireEvent(before, "focus", { nativeEvent: {} });
      await fireEvent(before, "keyDown", keyEvent("ArrowRight"));
      expect(inputFocus).toHaveBeenCalledTimes(1);
      expect(input).toHaveProp("data-composite-highlighted", "");
      const tab = keyEvent("Tab");
      await fireEvent(input, "keyDown", tab);
      expect(tab.defaultPrevented).toBe(false);
      expect(tab.stopPropagation).not.toHaveBeenCalled();

      await fireEvent(input, "blur", { nativeEvent: {} });
      await fireEvent(after, "focus", { nativeEvent: {} });
      expect(input).toHaveProp("data-composite-highlighted", "");
      const reverse = { ...keyEvent("Tab"), shiftKey: true };
      await fireEvent(after, "keyDown", reverse);
      expect(reverse.defaultPrevented).toBe(false);
      expect(input).toHaveProp("data-composite-highlighted", "");
    });
  });
});
