import { Combobox } from "@rnbase-ui/react/combobox";
import { act, fireEvent, render, screen, userEvent, waitFor } from "@testing-library/react-native";
import { createRef, useState, type ComponentRef } from "react";
import { Text, TextInput } from "react-native";

type InputHost = ComponentRef<typeof TextInput>;
const inputRegistry: {
  focusInput: (host: InputHost) => void;
  blurInput: (host: InputHost) => void;
} = require("react-native/Libraries/Components/TextInput/TextInputState").default;

describe("native Combobox dismissal", () => {
  it.each(["default", "controlled"])(
    "requests a trigger close before the retained exit completes (%s open)",
    async (mode) => {
      let allowClose = false;
      const actionsRef = { current: null as Combobox.Root.Actions | null };
      const triggerRef = createRef<ComponentRef<typeof Combobox.Trigger>>();
      const onOpenChange = jest.fn();
      const onOpenChangeComplete = jest.fn();
      const closeFromTrigger = jest.fn();
      function App() {
        const [open, setOpen] = useState(false);
        return (
          <Combobox.Root
            {...(mode === "controlled" ? { open } : { defaultOpen: false })}
            actionsRef={actionsRef}
            onOpenChange={(next, details) => {
              onOpenChange(next, details.reason);
              if (!next) {
                closeFromTrigger(Object.is(details.trigger, triggerRef.current));
                if (!allowClose) {
                  details.cancel();
                  return;
                }
                details.preventUnmountOnClose();
              }
              setOpen(next);
            }}
            onOpenChangeComplete={onOpenChangeComplete}
          >
            <Combobox.Input testID="input" />
            <Combobox.Trigger ref={triggerRef} testID="trigger">
              Open
            </Combobox.Trigger>
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup testID="popup">
                  <Combobox.List>
                    <Combobox.Item value="a">a</Combobox.Item>
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        );
      }

      const user = userEvent.setup();
      await render(<App />);
      const key = { key: "ArrowDown", type: "keydown" };
      await fireEvent(screen.getByTestId("input"), "keyPress", {
        nativeEvent: key,
        preventDefault: jest.fn(),
        stopPropagation: jest.fn(),
      });
      expect(await screen.findByRole("option", { name: "a" })).toBeOnTheScreen();
      expect(onOpenChange.mock.calls).toEqual([[true, "list-navigation"]]);
      await waitFor(() => expect(onOpenChangeComplete).toHaveBeenCalledWith(true));

      await user.press(screen.getByTestId("trigger", { includeHiddenElements: true }));
      expect(onOpenChange).toHaveBeenLastCalledWith(false, "trigger-press");
      expect(screen.getByRole("option", { name: "a" })).toBeOnTheScreen();

      allowClose = true;
      await user.press(screen.getByTestId("trigger", { includeHiddenElements: true }));
      expect(onOpenChange.mock.calls).toEqual([
        [true, "list-navigation"],
        [false, "trigger-press"],
        [false, "trigger-press"],
      ]);
      expect(closeFromTrigger.mock.calls).toEqual([[true], [true]]);
      expect(screen.getByTestId("popup", { includeHiddenElements: true })).toHaveProp(
        "data-ending-style",
        "",
      );
      expect(onOpenChangeComplete).not.toHaveBeenCalledWith(false);
      await act(() => actionsRef.current!.unmount());
      await waitFor(() => {
        expect(screen.queryByRole("option", { name: "a" })).toBeNull();
        // Without an items prop, the trigger prepares the retained typeahead registry.
        const retained = screen.getByTestId("popup", { includeHiddenElements: true });
        expect(retained).toHaveProp("data-closed", "");
        expect(retained).not.toHaveProp("data-ending-style");
        expect(onOpenChangeComplete.mock.calls).toEqual([[true], [false]]);
      });
    },
  );

  it.each(["default", "controlled", "disabled", "readOnly"])(
    "keeps the touched popup open when the external clear control is pressed (%s value)",
    async (mode) => {
      let editor: InputHost | null = null;
      const onOpenChange = jest.fn();
      const onValueChange = jest.fn();
      const focus = jest.fn((host: InputHost) => inputRegistry.focusInput(host));
      function App() {
        const [value, setValue] = useState<string | null>("a");
        return (
          <Combobox.Root
            items={["a", "b"]}
            readOnly={mode === "readOnly"}
            {...(mode === "controlled" ? { value } : { defaultValue: "a" })}
            onOpenChange={onOpenChange}
            onValueChange={(next, details) => {
              onValueChange(next, details.reason);
              setValue(next);
            }}
          >
            <Combobox.Trigger testID="trigger">
              <Text>
                <Combobox.Value placeholder="None" />
              </Text>
            </Combobox.Trigger>
            <Combobox.Clear testID="clear" keepMounted disabled={mode === "disabled"} />
            <Combobox.Portal>
              <Combobox.Positioner>
                <Combobox.Popup>
                  <Combobox.Input
                    testID="input"
                    ref={(host) => {
                      editor = host;
                      if (host)
                        Object.defineProperty(host, "focus", {
                          configurable: true,
                          value: () => focus(host),
                        });
                    }}
                  />
                  <Combobox.List>
                    {(item: string) => (
                      <Combobox.Item key={item} value={item}>
                        {item}
                      </Combobox.Item>
                    )}
                  </Combobox.List>
                </Combobox.Popup>
              </Combobox.Positioner>
            </Combobox.Portal>
          </Combobox.Root>
        );
      }

      const user = userEvent.setup();
      await render(<App />);
      await user.press(screen.getByTestId("trigger"));
      const input = await screen.findByTestId("input");
      const host = editor!;
      expect(host).not.toBeNull();
      expect(TextInput.State.currentlyFocusedInput() === host).toBe(false);
      inputRegistry.focusInput(host);
      await fireEvent(input, "focus", { nativeEvent: {} });
      try {
        const clear = screen.getByTestId("clear", { includeHiddenElements: true });
        await user.press(clear);
        const accepted = mode === "default" || mode === "controlled";
        expect(screen.getByRole("option", { name: "a" })).toHaveProp(
          "accessibilityState",
          expect.objectContaining({ selected: !accepted }),
        );
        expect(onValueChange.mock.calls).toEqual(accepted ? [[null, "clear-press"]] : []);
        expect(onOpenChange.mock.calls.map(([open]) => open)).toEqual([true]);
        expect(TextInput.State.currentlyFocusedInput() === host).toBe(true);
        expect(focus).toHaveBeenCalledTimes(accepted ? 1 : 0);
      } finally {
        inputRegistry.blurInput(host);
      }
    },
  );
});
