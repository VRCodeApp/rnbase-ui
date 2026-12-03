import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Pressable, Text } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const {
  comboboxClear,
  comboboxEditingRef,
  comboboxKeyboard,
  comboboxKeyDown,
  comboboxPointer,
  focusComboboxHost,
  renderComboboxEditing,
} = require("#combobox-editing-fixture");

function renderAutocomplete(element: ReactNode) {
  return renderComboboxEditing(renderFixture, element);
}

function Editor(props: Autocomplete.Input.Props) {
  return <Autocomplete.Input ref={comboboxEditingRef("input", true)} testID="input" {...props} />;
}

function Popup({ children }: { children: ReactNode }) {
  return (
    <Autocomplete.Portal>
      <Autocomplete.Positioner>
        <Autocomplete.Popup>
          <Autocomplete.List>{children}</Autocomplete.List>
        </Autocomplete.Popup>
      </Autocomplete.Positioner>
    </Autocomplete.Portal>
  );
}

function Outside() {
  return (
    <Pressable
      accessibilityRole="button"
      ref={comboboxEditingRef("outside", false)}
      testID="outside"
    >
      <Text>Outside</Text>
    </Pressable>
  );
}

describe("<Autocomplete.Root />", () => {
  describe("keyboard interactions", () => {
    it("closes popup on Tab after selecting with Enter and typing again", async () => {
      const onOpenChange = jest.fn();
      const onBlur = jest.fn();
      const { user } = await renderAutocomplete(
        <Autocomplete.Root
          items={["alpha", "alpine", "beta"]}
          autoHighlight
          onOpenChange={onOpenChange}
        >
          <Editor onBlur={onBlur} />
          <Autocomplete.Portal>
            <Autocomplete.Positioner>
              <Autocomplete.Popup>
                <Autocomplete.List>
                  {(item) => (
                    <Autocomplete.Item key={item} value={item}>
                      {item}
                    </Autocomplete.Item>
                  )}
                </Autocomplete.List>
              </Autocomplete.Popup>
            </Autocomplete.Positioner>
          </Autocomplete.Portal>
          <Outside />
        </Autocomplete.Root>,
      );
      const input = screen.getByTestId("input");
      await user.press(input);
      await user.type(input, "al", { skipBlur: true });
      expect(await screen.findByRole("option", { name: "alpha" })).toHaveProp(
        "data-highlighted",
        "",
      );

      await comboboxKeyboard("{Enter}");
      expect(input).toHaveDisplayValue("alpha");
      await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());

      await comboboxClear(input);
      await user.type(input, "a", { skipBlur: true });
      expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();

      onOpenChange.mockClear();
      onBlur.mockClear();
      await comboboxKeyDown(input, { key: "Tab" });
      await focusComboboxHost(screen.getByTestId("outside"));
      await waitFor(() => expect(queryNativeRole("queryByRole", "list")).toBeNull());
      expect(onBlur).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      expect(onOpenChange).toHaveBeenCalledWith(
        false,
        expect.objectContaining({ reason: "focus-out" }),
      );
      expect(onOpenChange.mock.lastCall?.[1].event).toBe(onBlur.mock.lastCall?.[0].nativeEvent);
    });
  });

  it("opens the list with the arrow keys but does not commit on item press when readOnly", async () => {
    const onValueChange = jest.fn();
    const { user } = await renderAutocomplete(
      <Autocomplete.Root defaultValue="" readOnly onValueChange={onValueChange}>
        <Editor />
        <Popup>
          <Autocomplete.Item value="alpha">alpha</Autocomplete.Item>
          <Autocomplete.Item value="beta">beta</Autocomplete.Item>
        </Popup>
      </Autocomplete.Root>,
    );
    const input = screen.getByTestId("input");
    await user.press(input);
    await comboboxKeyboard("{ArrowDown}");
    expect(await queryNativeRole("findByRole", "list")).toBeOnTheScreen();
    expect(input).toHaveProp("editable", false);

    await user.press(await screen.findByRole("option", { name: "beta" }));

    expect(onValueChange).not.toHaveBeenCalled();
    expect(input).toHaveDisplayValue("");
  });

  it("should pass autoComplete to the visible input", async () => {
    await renderFixture(
      <Autocomplete.Root name="search">
        <Autocomplete.Input autoComplete="email" />
        <Popup>
          <Autocomplete.Item value="alpha">alpha</Autocomplete.Item>
          <Autocomplete.Item value="beta">beta</Autocomplete.Item>
        </Popup>
      </Autocomplete.Root>,
    );
    const input = screen.getByRole("combobox");
    expect(input).toHaveProp("name", "search");
    expect(input).toHaveProp("autoComplete", "email");
    expect(screen.container.queryAll((node) => node.type === "TextInput")).toEqual([input]);
  });

  describe("prop: onItemHighlighted", () => {
    it("passes native mouse and pointer events for pointer highlights", async () => {
      const onItemHighlighted = jest.fn();
      await renderAutocomplete(
        <Autocomplete.Root open onItemHighlighted={onItemHighlighted}>
          <Editor />
          <Popup>
            <Autocomplete.Item
              value="apple"
              testID="apple"
              ref={comboboxEditingRef("apple", false)}
            >
              Apple
            </Autocomplete.Item>
          </Popup>
        </Autocomplete.Root>,
      );
      const option = screen.getByRole("option", { name: "Apple" });
      const move = await comboboxPointer(option, "pointerMove");
      expect(onItemHighlighted).toHaveBeenLastCalledWith(
        "apple",
        expect.objectContaining({ reason: "pointer", event: move }),
      );
      expect(onItemHighlighted.mock.lastCall?.[1].event).toBe(move);

      const leave = await comboboxPointer(option, "pointerLeave");
      expect(onItemHighlighted).toHaveBeenLastCalledWith(
        undefined,
        expect.objectContaining({ reason: "pointer", event: leave }),
      );
      expect(onItemHighlighted.mock.lastCall?.[1].event).toBe(leave);
    });
  });

  describe("prop: autoHighlight", () => {
    it("does not highlight on open via click or when pressing arrow keys initially", async () => {
      const { user } = await renderAutocomplete(
        <>
          <Autocomplete.Root items={["apple", "banana"]} autoHighlight openOnInputClick>
            <Editor />
            <Autocomplete.Portal>
              <Autocomplete.Positioner>
                <Autocomplete.Popup>
                  <Autocomplete.List>
                    {(item) => (
                      <Autocomplete.Item key={item} value={item}>
                        {item}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.List>
                </Autocomplete.Popup>
              </Autocomplete.Positioner>
            </Autocomplete.Portal>
          </Autocomplete.Root>
          <Outside />
        </>,
      );
      const input = screen.getByTestId("input");
      const outside = screen.getByTestId("outside");
      await focusComboboxHost(outside);
      // The original fireEvent.click does not focus the editor. React Native's pressIn is
      // used below by the full press gesture, after the isolated press and unfocused keys.
      await fireEvent(input, "press");
      expect(input).not.toHaveProp("aria-activedescendant");
      await comboboxKeyDown(outside, { key: "ArrowDown" });
      expect(input).not.toHaveProp("aria-activedescendant");
      await comboboxKeyDown(outside, { key: "ArrowDown" });
      expect(input).not.toHaveProp("aria-activedescendant");

      await comboboxKeyDown(outside, { key: "Escape" });
      await user.press(input);
      expect(input).not.toHaveProp("aria-activedescendant");

      await comboboxKeyboard("{ArrowUp}");
      await waitFor(() => expect(input.props["aria-activedescendant"]).toEqual(expect.any(String)));
    });

    it('keeps the latest pointer highlight on outside blur when behavior is "always"', async () => {
      await renderAutocomplete(
        <>
          <Autocomplete.Root
            items={["apple", "banana", "cherry"]}
            autoHighlight="always"
            keepHighlight
            open
            inline
          >
            <Editor />
            <Autocomplete.List>
              {(item) => (
                <Autocomplete.Item
                  key={item}
                  value={item}
                  testID={item}
                  ref={comboboxEditingRef(item, false)}
                >
                  {item}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Root>
          <Outside />
        </>,
      );
      const input = screen.getByTestId("input");
      const banana = screen.getByRole("option", { name: "banana" });
      await focusComboboxHost(input);
      await comboboxPointer(banana);
      await waitFor(() => expect(banana).toHaveProp("data-highlighted", ""));
      expect(input).toHaveProp("aria-activedescendant", banana.props.nativeID);

      const outside = screen.getByTestId("outside");
      await comboboxPointer(outside, "pointerDown");
      await focusComboboxHost(outside);

      expect(banana).toHaveProp("data-highlighted", "");
      expect(input).toHaveProp("aria-activedescendant", banana.props.nativeID);
      expect(screen.getByRole("option", { name: "apple" })).not.toHaveProp("data-highlighted");
    });

    describe("asynchronous items", () => {
      it.each([true, "always"] as const)(
        "handles asynchronous results after an inline input blurs with autoHighlight=%s",
        async (autoHighlight) => {
          function Scenario({ items = [] }: { items?: string[] }) {
            return (
              <>
                <Autocomplete.Root inline defaultOpen autoHighlight={autoHighlight} items={items}>
                  <Editor />
                  <Autocomplete.List>
                    {(item) => (
                      <Autocomplete.Item key={item} value={item}>
                        {item}
                      </Autocomplete.Item>
                    )}
                  </Autocomplete.List>
                </Autocomplete.Root>
                <Outside />
              </>
            );
          }
          const { user, setProps } = await renderAutocomplete(<Scenario />);
          const input = screen.getByTestId("input");
          await user.type(input, "32", { skipBlur: true });
          await focusComboboxHost(screen.getByTestId("outside"));
          await setProps({ items: ["32"] });

          const option = screen.getByRole("option");
          expect(option.props["data-highlighted"] !== undefined).toBe(autoHighlight === "always");
          expect(input.props["aria-activedescendant"] ?? null).toBe(
            autoHighlight === "always" ? option.props.nativeID : null,
          );
        },
      );
    });
  });
});
