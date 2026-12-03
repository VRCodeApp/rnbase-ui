import { Combobox } from "@rnbase-ui/react/combobox";
import { Dialog } from "@rnbase-ui/react/dialog";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";

const { collectionKeyEvent } = require("#collection-fixture");
const { queryNativeRole, renderFixture } = require("#fixture");
const { nativePublicHost } = require("#overlay-fixture");
const {
  comboboxEditingRef,
  comboboxKeyDown,
  comboboxKeyboard,
  comboboxPointerDown,
  expectComboboxAccessibilityFocus,
  expectComboboxHostFocus,
  flushComboboxFocus,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

const items = ["Apple", "Banana"];

async function pointerPress(target: ReturnType<typeof screen.getByTestId>, pointerType = "mouse") {
  const host = nativePublicHost(target);
  const event = collectionKeyEvent({ target: host, currentTarget: host, pointerType });
  event.type = event.nativeEvent.type = "press";
  await fireEvent.press(target, event);
}

describe("<Combobox.Root />", () => {
  describe("dialog pattern", () => {
    it.each([
      [false, ""],
      [false, "Ba"],
      [true, ""],
      [true, "Ba"],
    ] as const)(
      'clears the highlight when a keepMounted dialog closes (multiple=%s, query="%s")',
      async (multiple, query) => {
        const onItemHighlighted = jest.fn();
        const onValueChange = jest.fn();
        const onTrigger = jest.fn();
        const onDone = jest.fn();
        const onDialogChange = jest.fn();
        const onItemClick = jest.fn();

        function Fixture() {
          const [open, setOpen] = useState(false);
          return (
            <Combobox.Root
              inline
              multiple={multiple}
              items={items}
              open={open}
              onOpenChange={setOpen}
              onItemHighlighted={onItemHighlighted}
              onValueChange={(value, details) => {
                onValueChange(value, details);
                setOpen(false);
              }}
            >
              <Dialog.Root
                open={open}
                onOpenChange={(next, details) => {
                  onDialogChange(next, details);
                  setOpen(next);
                }}
              >
                <Dialog.Trigger
                  testID="choose"
                  ref={comboboxEditingRef("choose", false)}
                  onClick={onTrigger}
                >
                  Choose fruit
                </Dialog.Trigger>
                <Dialog.Portal keepMounted>
                  <Dialog.Popup
                    aria-label="Fruit chooser"
                    testID="fruit-chooser"
                    ref={comboboxEditingRef("fruit-chooser", false)}
                  >
                    <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
                    <Combobox.List>
                      {(item: string) => (
                        <Combobox.Item key={item} value={item} onClick={onItemClick}>
                          {item}
                        </Combobox.Item>
                      )}
                    </Combobox.List>
                    <Dialog.Close testID="done" onClick={onDone}>
                      Done
                    </Dialog.Close>
                  </Dialog.Popup>
                </Dialog.Portal>
              </Dialog.Root>
            </Combobox.Root>
          );
        }

        const { user } = await renderComboboxEditing(renderFixture, <Fixture />, true);
        const trigger = screen.getByTestId("choose");

        async function openEditor() {
          await comboboxPointerDown(trigger, "mouse");
          await focusComboboxHost(trigger);
          await pointerPress(trigger);
          const [next, details] = onDialogChange.mock.lastCall!;
          expect(next).toBe(true);
          expect(details.reason).toBe("trigger-press");
          expect(details.trigger === nativePublicHost(trigger)).toBe(true);
          expect(details.event === onTrigger.mock.lastCall?.[0].nativeEvent).toBe(true);
          expect(details.event.pointerType).toBe("mouse");
          await screen.findByTestId("fruit-chooser");
          const input = screen.getByTestId("input");
          await waitFor(() => expectComboboxAccessibilityFocus(input));
          expect(nativePublicHost(input).isFocused()).toBe(true);
          // Deliver the response to the default command without issuing another focus request.
          await flushComboboxFocus();
          expectComboboxHostFocus(input, true);
          return input;
        }

        const input = await openEditor();
        const retainedHost = nativePublicHost(input);
        let previousHost = retainedHost;
        if (query) {
          await user.type(input, query, { skipBlur: true });
        }
        await comboboxKeyboard(query ? "{ArrowDown}" : "{ArrowDown}{ArrowDown}", true);
        const banana = screen.getByRole("option", { name: "Banana" });
        const bananaHost = nativePublicHost(banana);
        expect(banana).toHaveProp("data-highlighted", "");
        expect(input).toHaveProp("aria-activedescendant", banana.props.nativeID);
        onItemHighlighted.mockClear();

        const enter = await comboboxKeyDown(input, { key: "Enter" }, true);
        await waitFor(() => expect(queryNativeRole("queryByRole", "dialog")).toBeNull());
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange).toHaveBeenLastCalledWith(
          multiple ? ["Banana"] : "Banana",
          expect.objectContaining({ reason: "item-press" }),
        );
        expect(onValueChange.mock.lastCall?.[1].event === enter.nativeEvent).toBe(true);
        const activated = onItemClick.mock.lastCall?.[0];
        expect(activated.nativeEvent === enter.nativeEvent).toBe(true);
        expect(activated.currentTarget === bananaHost).toBe(true);
        expect(enter.nativeEvent.target === retainedHost).toBe(true);
        expect(onItemHighlighted.mock.calls.map(([value]) => value)).toEqual([undefined]);

        async function reopenAndNavigate(closeWithEscape = false) {
          const retainedInput = await openEditor();
          const nativeEditor = nativePublicHost(retainedInput);
          // The Dialog stays configured as keepMounted, while the native Modal recreates its host.
          expect(nativeEditor === previousHost).toBe(false);
          previousHost = nativeEditor;
          expect(retainedInput).not.toHaveProp("aria-activedescendant");
          onValueChange.mockClear();
          await comboboxKeyboard("{Enter}", true);
          expect(onValueChange).not.toHaveBeenCalled();
          await comboboxKeyboard("{ArrowDown}", true);
          if (closeWithEscape) {
            const escape = await comboboxKeyDown(retainedInput, { key: "Escape" }, true);
            const [next, details] = onDialogChange.mock.lastCall!;
            expect(next).toBe(false);
            expect(details.reason).toBe("escape-key");
            expect(details.event === escape.nativeEvent).toBe(true);
          } else {
            await pointerPress(screen.getByTestId("done"));
            const [next, details] = onDialogChange.mock.lastCall!;
            expect(next).toBe(false);
            expect(details.reason).toBe("close-press");
            expect(details.event === onDone.mock.lastCall?.[0].nativeEvent).toBe(true);
          }
          await waitFor(() => expect(queryNativeRole("queryByRole", "dialog")).toBeNull());
        }

        await reopenAndNavigate(true);
        await reopenAndNavigate();
        await reopenAndNavigate();
      },
    );

    it("clears the highlight when an inline list in an unbound dialog unmounts", async () => {
      const onItemHighlighted = jest.fn();
      await renderComboboxEditing(
        renderFixture,
        <Combobox.Root
          inline
          items={["Apple", "Banana", "Cherry"]}
          onItemHighlighted={onItemHighlighted}
        >
          <Dialog.Root>
            <Dialog.Trigger testID="choose" ref={comboboxEditingRef("choose", false)}>
              Choose fruit
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Popup
                aria-label="Fruit chooser"
                testID="fruit-chooser"
                ref={comboboxEditingRef("fruit-chooser", false)}
              >
                <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
                <Combobox.List>
                  {(item: string) => (
                    <Combobox.Item key={item} value={item}>
                      {item}
                    </Combobox.Item>
                  )}
                </Combobox.List>
              </Dialog.Popup>
            </Dialog.Portal>
          </Dialog.Root>
        </Combobox.Root>,
        true,
      );
      const trigger = screen.getByTestId("choose");
      async function openEditor() {
        await comboboxPointerDown(trigger, "mouse");
        await pointerPress(trigger);
        await screen.findByTestId("fruit-chooser");
        const input = screen.getByTestId("input");
        await waitFor(() => expectComboboxAccessibilityFocus(input));
        expect(nativePublicHost(input).isFocused()).toBe(true);
        await flushComboboxFocus();
        return input;
      }

      const input = await openEditor();
      const originalHost = nativePublicHost(input);
      await comboboxKeyDown(input, { key: "ArrowDown" });
      await comboboxKeyDown(input, { key: "ArrowDown" });
      expect(screen.getByRole("option", { name: "Banana" })).toHaveProp("data-highlighted", "");
      expect(onItemHighlighted).toHaveBeenLastCalledWith(
        "Banana",
        expect.objectContaining({ reason: "keyboard", index: 1 }),
      );

      await comboboxKeyDown(input, { key: "Escape" }, true);
      await waitFor(() => expect(queryNativeRole("queryByRole", "dialog")).toBeNull());
      expect(screen.queryByTestId("input")).toBeNull();

      const reopened = await openEditor();
      expect(nativePublicHost(reopened) === originalHost).toBe(false);
      expect(reopened).not.toHaveProp("aria-activedescendant");
      await comboboxKeyDown(reopened, { key: "ArrowDown" });
      const apple = screen.getByRole("option", { name: "Apple" });
      expect(apple).toHaveProp("data-highlighted", "");
      expect(reopened).toHaveProp("aria-activedescendant", apple.props.nativeID);
    });
  });
});

it("directs native touch initial focus to the Dialog popup", async () => {
  await renderComboboxEditing(
    renderFixture,
    <Dialog.Root>
      <Dialog.Trigger testID="choose" ref={comboboxEditingRef("choose", false)}>
        Choose fruit
      </Dialog.Trigger>
      <Dialog.Portal keepMounted>
        <Dialog.Popup
          aria-label="Fruit chooser"
          testID="popup"
          ref={comboboxEditingRef("popup", false)}
        >
          <Combobox.Root inline>
            <Combobox.Input testID="input" ref={comboboxEditingRef("input", true)} />
          </Combobox.Root>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>,
    true,
  );
  const trigger = screen.getByTestId("choose");
  await comboboxPointerDown(trigger, "touch");
  await pointerPress(trigger, "touch");
  const popup = await screen.findByTestId("popup");
  await waitFor(() => expectComboboxAccessibilityFocus(popup));
  expectComboboxHostFocus(screen.getByTestId("input"), false);
});
