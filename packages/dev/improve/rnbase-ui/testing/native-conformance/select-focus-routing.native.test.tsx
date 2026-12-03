import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Select } from "@rnbase-ui/react/select";
import { Toolbar } from "@rnbase-ui/react/toolbar";
import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as React from "react";
import { TextInput, View } from "react-native";

const { queryNativeRole, renderFixture } = require("#fixture");
const {
  activateSelectKeyboardHost,
  expectSelectKeyboardFocus,
  focusSelectKeyboardHost,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardPointer,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");

const host = (id: string) => screen.getByTestId(id, { includeHiddenElements: true });
const trigger = () => host("trigger");
type InputHost = React.ComponentRef<typeof TextInput>;
const inputFocus: { focusInput(host: InputHost): void; blurInput(host: InputHost): void } =
  require("react-native/Libraries/Components/TextInput/TextInputState").default;
const countries = [
  { value: "au", label: "Australia" },
  { value: "fr", label: "France" },
  { value: "de", label: "Germany" },
  { value: "jp", label: "Japan" },
];

function Filtered({
  onInputBlur,
  root,
  provider,
  positioner,
  items = countries,
}: {
  onInputBlur?: Select.Input.Props["onBlur"];
  root?: Select.Root.Props<string>;
  provider?: Select.FilterProvider.Props;
  positioner?: Select.Positioner.Props;
  items?: typeof countries;
}) {
  return (
    <Select.FilterProvider {...provider}>
      <Select.Root items={items} {...root}>
        <Select.Label>Country</Select.Label>
        <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner {...positioner}>
            <Select.Popup testID="popup" ref={selectKeyboardRef("popup")}>
              <Select.Input
                testID="input"
                aria-label="Filter countries"
                onBlur={onInputBlur}
                ref={selectKeyboardRef("input")}
              />
              <Select.Clear aria-label="Clear filter" />
              <Select.Empty>No matches</Select.Empty>
              <Select.List testID="list" ref={selectKeyboardRef("list")}>
                {items.map(({ value, label }) => (
                  <Select.Item
                    key={value}
                    value={value}
                    testID={value}
                    ref={selectKeyboardRef(value)}
                  >
                    <Select.ItemText>{label}</Select.ItemText>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </Select.FilterProvider>
  );
}

describe("<Select.Popup />", () => {
  it("keeps text and navigation keys with an embedded native editor", async () => {
    const editor = React.createRef<InputHost>();
    const positioner = React.createRef<React.ComponentRef<typeof Select.Positioner>>();
    const trackEditor = selectKeyboardRef("editor");
    const trackPopup = selectKeyboardRef("popup");
    const popupFocused = jest.fn();
    const onChangeText = jest.fn();
    const onItemHighlighted = jest.fn();
    const onValueChange = jest.fn();
    const editorKeys: string[] = [];
    await renderSelectKeyboardFixture(
      renderFixture,
      <Select.Root
        defaultOpen
        modal={false}
        onItemHighlighted={onItemHighlighted}
        onValueChange={onValueChange}
      >
        <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")}>
          <Select.Value />
        </Select.Trigger>
        <Select.Portal>
          <Select.Positioner alignItemWithTrigger={false} ref={positioner}>
            <Select.Popup
              testID="popup"
              ref={(element) => {
                trackPopup(element);
                if (!element) return;
                const focus = element.focus.bind(element);
                Object.defineProperty(element, "focus", {
                  configurable: true,
                  value() {
                    focus();
                    popupFocused();
                  },
                });
              }}
              onKeyDown={(event) => {
                if (event.target === (editor.current as unknown)) {
                  editorKeys.push((event.nativeEvent as { key: string }).key);
                }
              }}
            >
              <TextInput
                testID="editor"
                ref={(element) => {
                  editor.current = element;
                  trackEditor(element);
                }}
                onFocus={() => inputFocus.focusInput(editor.current!)}
                onBlur={() => inputFocus.blurInput(editor.current!)}
                onChangeText={onChangeText}
              />
              <Select.Item value="one" testID="one" ref={selectKeyboardRef("one")}>
                One
              </Select.Item>
              <Select.Item value="two" testID="two" ref={selectKeyboardRef("two")}>
                Two
              </Select.Item>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>,
    );

    await waitFor(() => expect(popupFocused).toHaveBeenCalled());
    expect(host("popup")).toContainElement(host("editor"));
    // The renderer does not expose Fabric's native ancestry for the mocked TextInput.
    Object.defineProperty(positioner.current!, "contains", {
      configurable: true,
      value: (target: unknown) => target === editor.current,
    });
    await focusSelectKeyboardHost(host("editor"));
    expect(TextInput.State.currentlyFocusedInput()).toBe(editor.current);
    onItemHighlighted.mockClear();

    await selectKeyboard("t{ArrowDown}{End}");
    await fireEvent.changeText(host("editor"), "t");
    expect(onItemHighlighted.mock.calls.map(([value, details]) => [value, details.reason])).toEqual(
      [],
    );
    expect(editorKeys).toEqual(["t", "ArrowDown", "End"]);
    expectSelectKeyboardFocus(host("editor"));
    expect(onChangeText.mock.calls).toEqual([["t"]]);
    expect(host("popup")).toHaveProp("data-open", "");
    expect(onValueChange).not.toHaveBeenCalled();

    await focusSelectKeyboardHost(host("one"));
    await selectKeyboard("{ArrowDown}");
    expectSelectKeyboardFocus(host("two"));
    await selectKeyboard("{Enter}");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      "two",
      expect.objectContaining({
        reason: "item-press",
        event: expect.objectContaining({ key: "Enter" }),
      }),
    );
  });

  it("keeps arrow keys inside the popup when the trigger lives in a toolbar", async () => {
    const onToolbarKeyDown = jest.fn();
    await renderSelectKeyboardFixture(
      renderFixture,
      <Toolbar.Root onKeyDown={onToolbarKeyDown}>
        <Select.Root defaultValue="a">
          <Toolbar.Button
            render={<Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")} />}
          >
            <Select.Value />
          </Toolbar.Button>
          <Select.Positioner>
            <Select.Popup testID="popup">
              {["a", "b"].map((value) => (
                <Select.Item
                  value={value}
                  testID={value}
                  key={value}
                  ref={selectKeyboardRef(value)}
                >
                  {value}
                </Select.Item>
              ))}
            </Select.Popup>
          </Select.Positioner>
        </Select.Root>
        <Toolbar.Button testID="next" ref={selectKeyboardRef("next")}>
          Next
        </Toolbar.Button>
      </Toolbar.Root>,
    );

    await focusSelectKeyboardHost(trigger());
    await selectKeyboard("{Enter}");
    expect(queryNativeRole("getByRole", "list")).toBe(host("popup"));
    expectSelectKeyboardFocus(host("a"));
    onToolbarKeyDown.mockClear();
    await selectKeyboard("{ArrowRight}");
    expect(onToolbarKeyDown).not.toHaveBeenCalled();
    expectSelectKeyboardFocus(host("next"), false);
    expectSelectKeyboardFocus(host("a"));
  });
});

describe("<Select.Root />", () => {
  describe("Field", () => {
    async function enterPopup() {
      const validate = jest.fn(() => "error");
      const { user } = await renderSelectKeyboardFixture(
        renderFixture,
        <>
          <Field.Root validationMode="onBlur" validate={validate}>
            <Select.Root>
              <Select.Trigger testID="trigger" ref={selectKeyboardRef("trigger")} />
              <Select.Portal>
                <Select.Positioner>
                  <Select.Popup testID="popup" ref={selectKeyboardRef("popup")}>
                    <Select.Item value="1">Option 1</Select.Item>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Field.Root>
          <Button testID="outside" ref={selectKeyboardRef("outside")}>
            Outside
          </Button>
        </>,
      );

      await focusSelectKeyboardHost(trigger());
      await selectKeyboardPointer(trigger(), "pointerDown");
      await user.press(trigger());
      const popup = queryNativeRole("getByRole", "list");
      await focusSelectKeyboardHost(popup);
      expectSelectKeyboardFocus(popup);
      expect(validate).not.toHaveBeenCalled();
      return validate;
    }

    it("does not mark as touched when focus moves into the popup", async () => {
      await enterPopup();
      expect(trigger()).toHaveProp("data-focused", "");
      expect(trigger()).not.toHaveProp("data-touched");
      expect(trigger()).not.toHaveProp("aria-invalid", true);
    });

    it("validates when the popup is blurred", async () => {
      const validate = await enterPopup();
      await focusSelectKeyboardHost(host("outside"));
      await waitFor(() => expect(validate).toHaveBeenCalledTimes(1));
      expectSelectKeyboardFocus(host("outside"));
      expect(trigger()).toHaveProp("data-touched", "");
      expect(trigger()).not.toHaveProp("data-focused");
      expect(trigger()).toHaveProp("aria-invalid", true);
    });
  });
});

describe("<Select.FilterProvider /> with a screen reader press", () => {
  it("opens the popup, focuses the input, and highlights the first option", async () => {
    const onOpenChange = jest.fn();
    await renderSelectKeyboardFixture(
      renderFixture,
      <Filtered items={countries.slice(0, 2)} root={{ onOpenChange }} />,
    );
    await activateSelectKeyboardHost(trigger());
    expect(queryNativeRole("getByRole", "dialog")).toBe(host("popup"));
    expect(host("popup")).toHaveProp("data-open", "");
    expectSelectKeyboardFocus(host("input"));
    expect(host("au").props.nativeID).toEqual(expect.any(String));
    expect(host("input")).toHaveProp("aria-activedescendant", host("au").props.nativeID);
    expect(onOpenChange.mock.calls).toEqual([
      [
        true,
        expect.objectContaining({ reason: "trigger-press", event: { actionName: "activate" } }),
      ],
    ]);
  });
});

describe("<Select.FilterProvider><Select.Root/></Select.FilterProvider>", () => {
  describe("focus", () => {
    it.each([
      { name: "modal", modal: true },
      { name: "non-modal", modal: false },
    ])("closes and moves focus past the popup on Tab from a $name select", async ({ modal }) => {
      const onOpenChange = jest.fn();
      const onInputBlur = jest.fn();
      const anchor = {
        measureInWindow(receive: (x: number, y: number, width: number, height: number) => void) {
          receive(40, 80, 100, 36);
        },
      };
      await renderSelectKeyboardFixture(
        renderFixture,
        <View>
          <Filtered
            onInputBlur={onInputBlur}
            root={{ modal, onOpenChange }}
            provider={{ defaultValue: "a" }}
            positioner={{ anchor, testID: "positioner" }}
          />
          <TextInput testID="after" ref={selectKeyboardRef("after")} />
        </View>,
      );
      await focusSelectKeyboardHost(trigger());
      await selectKeyboard("[Enter]");
      const input = host("input");
      expectSelectKeyboardFocus(input);
      expect(input).toHaveProp("value", "a");
      await fireEvent.layout(host("positioner"), { x: 40, y: 116, width: 160, height: 124 });
      await waitFor(() => expect(queryNativeRole("getByRole", "dialog")).toBe(host("popup")));
      expect(onOpenChange).toHaveBeenCalledTimes(1);

      await selectKeyboard("{Tab}");
      expect(onOpenChange).toHaveBeenCalledTimes(1);
      const after = host("after");
      await focusSelectKeyboardHost(after);
      expect(onInputBlur).toHaveBeenCalledTimes(1);
      const blur = onInputBlur.mock.lastCall?.[0];
      // The renderer stops at the input's handler, so deliver the same notification to the popup.
      await fireEvent(host("popup"), "blur", blur);
      expect(onOpenChange).toHaveBeenCalledTimes(2);
      expect(onOpenChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({
          reason: "focus-out",
          event: blur.nativeEvent,
        }),
      );
      await waitFor(() => expect(queryNativeRole("queryByRole", "dialog")).toBeNull());
      expectSelectKeyboardFocus(after);
    });
  });

  describe("screen reader focus on the list", () => {
    async function focusList() {
      const onValueChange = jest.fn();
      await renderSelectKeyboardFixture(
        renderFixture,
        <Filtered root={{ defaultOpen: true }} provider={{ onValueChange }} />,
      );
      expectSelectKeyboardFocus(host("input"));
      await focusSelectKeyboardHost(host("list"));
      expectSelectKeyboardFocus(host("list"));
      return onValueChange;
    }

    it("moves a typed character into the input", async () => {
      const onValueChange = await focusList();
      await selectKeyboard("g");
      expectSelectKeyboardFocus(host("input"));
      expect(host("input")).toHaveProp("value", "g");
      expect(screen.getAllByRole("option").map(({ props }) => props.accessibilityLabel)).toEqual([
        "Germany",
      ]);
      expect(onValueChange.mock.calls).toEqual([
        [
          "g",
          expect.objectContaining({
            reason: "input-change",
            event: expect.objectContaining({ key: "g", type: "keydown" }),
          }),
        ],
      ]);
    });

    it("moves a character typed on a focused option into the input", async () => {
      const onValueChange = await focusList();
      await focusSelectKeyboardHost(host("fr"));
      expectSelectKeyboardFocus(host("fr"));
      await selectKeyboard("g");
      expectSelectKeyboardFocus(host("input"));
      expect(host("input")).toHaveProp("value", "g");
      expect(onValueChange.mock.calls).toEqual([
        [
          "g",
          expect.objectContaining({
            reason: "input-change",
            event: expect.objectContaining({ key: "g", type: "keydown" }),
          }),
        ],
      ]);
    });
  });
});
