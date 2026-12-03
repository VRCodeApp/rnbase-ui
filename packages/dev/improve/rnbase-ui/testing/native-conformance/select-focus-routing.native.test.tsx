import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Select } from "@rnbase-ui/react/select";
import { Toolbar } from "@rnbase-ui/react/toolbar";
import { screen, waitFor } from "@testing-library/react-native";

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
const countries = [
  { value: "au", label: "Australia" },
  { value: "fr", label: "France" },
  { value: "de", label: "Germany" },
  { value: "jp", label: "Japan" },
];

function Filtered({
  root,
  provider,
  items = countries,
}: {
  root?: Select.Root.Props<string>;
  provider?: Select.FilterProvider.Props;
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
          <Select.Positioner>
            <Select.Popup testID="popup" ref={selectKeyboardRef("popup")}>
              <Select.Input
                testID="input"
                aria-label="Filter countries"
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
