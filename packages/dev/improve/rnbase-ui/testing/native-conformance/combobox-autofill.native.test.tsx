import * as React from "react";
import { Autocomplete } from "@rnbase-ui/react/autocomplete";
import { Combobox } from "@rnbase-ui/react/combobox";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { findNodeHandle } from "react-native";
import autofillEvents from "#combobox-autofill-events";

const { nativeChangeText } = require("#fixture");

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const manager = "RnbaseNumberFieldAutofill";
  const mode = process.env.RNBASE_TEST_COMBOBOX_AUTOFILL;
  const tags = new WeakMap<object, number>();
  let nextTag = 20;
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") {
        return {
          ...native.Platform,
          OS: mode === "ios" ? "ios" : "android",
          Version: mode === "api30" ? 30 : 35,
        };
      }
      if (property === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: string) =>
            name === manager ? mode !== "old-bridge" : native.UIManager.hasViewManagerConfig(name),
        };
      }
      if (property === "requireNativeComponent") {
        return (name: string) =>
          name === manager
            ? (props: Record<string, unknown>) =>
                react.createElement(native.View, { ...props, testID: "autofill-registration" })
            : native.requireNativeComponent(name);
      }
      if (property === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          const tag = tags.get(host) ?? ++nextTag;
          tags.set(host, tag);
          return tag;
        };
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

const hidden = { includeHiddenElements: true };
const editor = () => screen.getByTestId("editor");
const registration = () => screen.getByTestId("autofill-registration", hidden);
const queryRegistration = () => screen.queryByTestId("autofill-registration", hidden);
const visibleList = () => screen.queryByTestId("list");

async function autofill(text: keyof typeof autofillEvents, inputTag?: number) {
  const host = registration();
  // Retarget the JVM payload to this renderer's mounted TextInput tag.
  const nativeEvent = { ...autofillEvents[text], inputTag: inputTag ?? host.props.inputTag };
  await fireEvent(host, "numberFieldAutofill", { nativeEvent });
  return nativeEvent;
}

function expectSelected(name: string) {
  expect(screen.getByRole("option", { name })).toBeSelected();
}

function ChoiceList({
  children,
  popupInput,
}: {
  children: Combobox.List.Props["children"];
  popupInput?: React.ReactNode;
}) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner>
        <Combobox.Popup>
          {popupInput}
          <Combobox.List testID="list">{children}</Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}

function Letters({ children, ...props }: Combobox.Root.Props<string>) {
  return (
    <Combobox.Root {...props}>
      <Combobox.Input testID="editor" enableNativeAutofill />
      {children ?? (
        <ChoiceList>
          <Combobox.Item value="a">a</Combobox.Item>
          <Combobox.Item value="b">b</Combobox.Item>
          <Combobox.Item value="c">c</Combobox.Item>
        </ChoiceList>
      )}
    </Combobox.Root>
  );
}

const countries = [
  { country: "United States", code: "US" },
  { country: "Canada", code: "CA" },
];

describe("<Combobox.Root />", () => {
  describe("selection behavior", () => {
    describe("single", () => {
      it("should not auto-close during browser autofill", async () => {
        const onOpenChange = jest.fn();
        await render(<Letters defaultOpen onOpenChange={onOpenChange} items={["a", "b", "c"]} />);
        expect(visibleList()).toBeOnTheScreen();
        await autofill("b");
        expect(visibleList()).toBeOnTheScreen();
        expectSelected("b");
        expect(onOpenChange).not.toHaveBeenCalled();
      });
    });
  });

  it("should handle browser autofill", async () => {
    const onInputValueChange = jest.fn();
    const onOpenChange = jest.fn();
    const ref = React.createRef<React.ComponentRef<typeof Combobox.Input>>();
    await render(
      <Combobox.Root
        name="test"
        onInputValueChange={onInputValueChange}
        onOpenChange={onOpenChange}
      >
        <Combobox.Input testID="editor" ref={ref} autoComplete="country" />
        <ChoiceList>
          <Combobox.Item value="a">a</Combobox.Item>
          <Combobox.Item value="b">b</Combobox.Item>
        </ChoiceList>
      </Combobox.Root>,
    );
    expect(editor()).toHaveProp("autoComplete", "country");
    expect(editor()).not.toHaveProp("enableNativeAutofill");
    expect(registration()).toHaveProp("inputTag", findNodeHandle(ref.current));
    expect(registration()).toHaveProp("importantForAccessibility", "no-hide-descendants");
    expect(registration()).toHaveProp("accessible", false);
    expect(registration()).toHaveProp("focusable", false);
    const event = await autofill("b");
    expect(onInputValueChange).toHaveBeenCalledTimes(1);
    expect(onInputValueChange).toHaveBeenCalledWith(
      "b",
      expect.objectContaining({ reason: "none", event }),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(visibleList()).toBeNull();
    await userEvent.setup().press(editor());
    expectSelected("b");
  });

  it.each([
    ["readOnly", "inside Field"],
    ["disabled", "inside Field"],
    ["readOnly", "outside Field"],
    ["disabled", "outside Field"],
  ])("ignores Android autofill when %s %s", async (lock, location) => {
    const onValueChange = jest.fn();
    const onInputValueChange = jest.fn();
    const withField = location === "inside Field";
    const fixture = (locked: boolean) => {
      const part = (
        <Letters
          name={withField ? undefined : "test"}
          readOnly={locked && lock === "readOnly"}
          disabled={locked && lock === "disabled"}
          onValueChange={onValueChange}
          onInputValueChange={onInputValueChange}
        />
      );
      return withField ? (
        <Form errors={{ test: "test" }}>
          <Field.Root name="test">
            {part}
            <Field.Error testID="error" />
          </Field.Root>
        </Form>
      ) : (
        part
      );
    };
    const { rerender } = await render(fixture(false));
    const { onNumberFieldAutofill, inputTag } = registration().props;
    await rerender(fixture(true));
    expect(queryRegistration()).toBeNull();
    await act(() => onNumberFieldAutofill({ nativeEvent: { ...autofillEvents.b, inputTag } }));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onInputValueChange).not.toHaveBeenCalled();
    expect(editor()).toHaveDisplayValue("");
    if (withField) expect(screen.getByTestId("error")).toHaveTextContent("test");
  });

  it("shows all items when opening after browser autofill", async () => {
    await render(
      <Combobox.Root name="test" items={["a", "b", "c"]}>
        <Combobox.Input testID="editor" autoComplete="country" />
        <ChoiceList>
          {(item: string) => (
            <Combobox.Item key={item} value={item}>
              {item}
            </Combobox.Item>
          )}
        </ChoiceList>
      </Combobox.Root>,
    );
    await autofill("b");
    expect(editor()).toHaveDisplayValue("b");
    expect(visibleList()).toBeNull();
    await userEvent.setup().press(editor());
    expect(visibleList()).toBeOnTheScreen();
    for (const name of ["a", "b", "c"]) {
      expect(screen.getByRole("option", { name })).toBeOnTheScreen();
    }
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expectSelected("b");
  });

  it("keeps the autofilled spelling without opening or filtering the popup", async () => {
    const onValueChange = jest.fn();
    const onOpenChange = jest.fn();
    await render(
      <Letters
        items={["a", "b", "c"]}
        defaultValue="b"
        onOpenChange={onOpenChange}
        onValueChange={onValueChange}
      />,
    );
    await autofill("B");
    expect(editor()).toHaveDisplayValue("B");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(visibleList()).toBeNull();
    await userEvent.setup().press(editor());
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expectSelected("b");
  });

  it.each([
    ["", "CA"],
    [" when autofill uses the label", "Canada"],
  ] as const)("should handle browser autofill with object values%s", async (_, text) => {
    const onValueChange = jest.fn();
    await render(
      <Combobox.Root
        name="country"
        items={countries}
        itemToStringLabel={(item) => item.country}
        itemToStringValue={(item) => item.code}
        onValueChange={onValueChange}
        defaultOpen
      >
        <Combobox.Input enableNativeAutofill testID="editor" />
        <ChoiceList>
          {(item: (typeof countries)[number]) => (
            <Combobox.Item key={item.code} value={item}>
              {item.country}
            </Combobox.Item>
          )}
        </ChoiceList>
      </Combobox.Root>,
    );
    const event = await autofill(text);
    expect(onValueChange).toHaveBeenCalledWith(
      countries[1],
      expect.objectContaining({ reason: "none", event }),
    );
    expect(editor()).toHaveDisplayValue("Canada");
    expectSelected("Canada");
  });

  it("matches browser autofill against an item rendered label for primitive values regardless of case", async () => {
    await render(
      <Letters>
        <ChoiceList>
          <Combobox.Item value="US">United States</Combobox.Item>
          <Combobox.Item value="CA">Canada</Combobox.Item>
        </ChoiceList>
      </Letters>,
    );
    await autofill("canada");
    expect(visibleList()).toBeNull();
    await userEvent.setup().press(editor());
    expectSelected("Canada");
  });

  it("matches browser autofill by serialized value before an earlier rendered label", async () => {
    await render(
      <Letters>
        <ChoiceList>
          <Combobox.Item value="CA">US</Combobox.Item>
          <Combobox.Item value="US">United States</Combobox.Item>
        </ChoiceList>
      </Letters>,
    );
    await autofill("US");
    await userEvent.setup().press(editor());
    expectSelected("United States");
    expect(screen.getByRole("option", { name: "US" })).not.toBeSelected();
  });

  it("matches browser autofill when an earlier item has no rendered label", async () => {
    await render(
      <Letters>
        <ChoiceList>
          <Combobox.Item value="US">{null}</Combobox.Item>
          <Combobox.Item value="CA">Canada</Combobox.Item>
        </ChoiceList>
      </Letters>,
    );
    await autofill("Canada");
    await userEvent.setup().press(editor());
    expectSelected("Canada");
  });

  it("matches browser autofill against an item rendered label when using the items prop", async () => {
    const labels: Record<string, string> = { US: "United States", CA: "Canada" };
    await render(
      <Letters items={["US", "CA"]}>
        <ChoiceList>
          {(code: string) => (
            <Combobox.Item key={code} value={code}>
              {labels[code]}
            </Combobox.Item>
          )}
        </ChoiceList>
      </Letters>,
    );
    await autofill("Canada");
    expect(visibleList()).toBeNull();
    await userEvent.setup().press(editor());
    expectSelected("Canada");
  });

  it("does not force-mount the list when autofill matches a serialized value with the items prop", async () => {
    await render(
      <Letters items={["US", "CA"]}>
        <ChoiceList>
          {(code: string) => (
            <Combobox.Item key={code} value={code}>
              {code}
            </Combobox.Item>
          )}
        </ChoiceList>
      </Letters>,
    );
    await autofill("CA");
    expect(screen.queryByTestId("list", hidden)).toBeNull();
    await userEvent.setup().press(editor());
    expectSelected("CA");
  });

  it("marks the field dirty and validates after successful autofill", async () => {
    const validate = jest.fn((_value: unknown) => null);
    await render(
      <Field.Root validationMode="onChange" validate={validate}>
        <Letters name="country">
          <ChoiceList>
            <Combobox.Item value="US">United States</Combobox.Item>
            <Combobox.Item value="CA">Canada</Combobox.Item>
          </ChoiceList>
        </Letters>
      </Field.Root>,
    );
    expect(editor()).not.toHaveProp("data-dirty");
    await autofill("CA");
    expect(validate).toHaveBeenCalledTimes(1);
    expect(validate).toHaveBeenLastCalledWith("CA", expect.anything());
    expect(editor()).toHaveProp("data-dirty", "");
  });

  it.each([
    ["does not update field state when autofill is canceled", true],
    ["does not mark the field dirty when input autofill is canceled", false],
  ])("%s", async (_, errors) => {
    const validate = jest.fn((_value: unknown) => null);
    const onValueChange = jest.fn(
      (_value: string | null, details: Combobox.Root.ChangeEventDetails) => details.cancel(),
    );
    await render(
      <Form errors={errors ? { country: "server error" } : undefined}>
        <Field.Root name="country" validate={validate} validationMode="onChange">
          <Combobox.Root onValueChange={onValueChange} defaultOpen>
            <Combobox.Trigger testID="trigger">Country</Combobox.Trigger>
            <ChoiceList popupInput={<Combobox.Input testID="editor" enableNativeAutofill />}>
              <Combobox.Item value="US">United States</Combobox.Item>
              <Combobox.Item value="CA">Canada</Combobox.Item>
            </ChoiceList>
          </Combobox.Root>
          <Field.Error testID="error" />
        </Field.Root>
      </Form>,
    );
    await autofill("CA");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(editor()).toHaveDisplayValue("");
    expect(screen.getByTestId("trigger")).not.toHaveProp("data-dirty");
    expect(validate).not.toHaveBeenCalled();
    if (errors) expect(screen.getByTestId("error")).toHaveTextContent("server error");
  });

  describe("coverage edge cases", () => {
    it("ignores scalar browser autofill in multiple mode", async () => {
      const onValueChange = jest.fn();
      const onInputValueChange = jest.fn();
      await render(
        <Combobox.Root
          multiple
          items={["apple"]}
          onValueChange={onValueChange}
          onInputValueChange={onInputValueChange}
        >
          <Combobox.Input testID="editor" enableNativeAutofill />
        </Combobox.Root>,
      );
      await autofill("apple");
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onInputValueChange).not.toHaveBeenCalled();
      expect(editor()).toHaveDisplayValue("");
    });

    it("ignores unmatched browser autofill in single mode", async () => {
      const onValueChange = jest.fn();
      await render(
        <Letters items={["a"]} onValueChange={onValueChange}>
          {[]}
        </Letters>,
      );
      await autofill("orange");
      expect(onValueChange).not.toHaveBeenCalled();
      expect(editor()).toHaveDisplayValue("");
    });
  });

  it("discards an unmatched fill before an unrelated list mounts", async () => {
    const onValueChange = jest.fn();
    const fixture = (showList: boolean) => (
      <Letters onValueChange={onValueChange}>
        {showList ? (
          <ChoiceList>
            <Combobox.Item value="orange">orange</Combobox.Item>
          </ChoiceList>
        ) : (
          []
        )}
      </Letters>
    );
    const { rerender } = await render(fixture(false));
    await autofill("orange");
    await rerender(fixture(true));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(editor()).toHaveDisplayValue("");
  });

  it("preserves controlled selection and open state until their owners update them", async () => {
    const onValueChange = jest.fn();
    const onOpenChange = jest.fn();
    const fixture = (value: string) => (
      <Letters
        value={value}
        open={false}
        items={["a", "b", "c"]}
        onValueChange={onValueChange}
        onOpenChange={onOpenChange}
      />
    );
    const { rerender } = await render(fixture("a"));
    await autofill("b", -1);
    expect(onValueChange).not.toHaveBeenCalled();
    await autofill("b");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenLastCalledWith(
      "b",
      expect.objectContaining({ reason: "none" }),
    );
    expect(editor()).toHaveDisplayValue("a");
    expect(visibleList()).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    await rerender(fixture("b"));
    expect(editor()).toHaveDisplayValue("b");
  });

  it("keeps a closed popup editor unregistered", async () => {
    const fixture = (open: boolean) => (
      <Combobox.Root open={open}>
        <Combobox.Trigger>Country</Combobox.Trigger>
        <Combobox.Portal keepMounted>
          <Combobox.Positioner>
            <Combobox.Popup>
              <Combobox.Input testID="editor" enableNativeAutofill />
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    );
    const { rerender } = await render(fixture(false));
    expect(queryRegistration()).toBeNull();
    await rerender(fixture(true));
    expect(registration()).toBeOnTheScreen();
    await rerender(fixture(false));
    expect(queryRegistration()).toBeNull();
  });

  it("leaves ordinary typing and paste on the input-change path", async () => {
    const onInputValueChange = jest.fn();
    const onValueChange = jest.fn();
    const onOpenChange = jest.fn();
    await render(
      <Letters
        items={["a", "b", "c"]}
        onInputValueChange={onInputValueChange}
        onValueChange={onValueChange}
        onOpenChange={onOpenChange}
      />,
    );
    expect(registration()).toBeOnTheScreen();
    await nativeChangeText(editor(), "b");
    expect(onInputValueChange).toHaveBeenLastCalledWith(
      "b",
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(onOpenChange).toHaveBeenLastCalledWith(
      true,
      expect.objectContaining({ reason: "input-change" }),
    );
    // Android's stock clipboard and IME both emit the editor change without an origin tag.
    await nativeChangeText(editor(), "CA");
    expect(onInputValueChange).toHaveBeenLastCalledWith(
      "CA",
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("keeps the stock TextInput when the bridge is unavailable or the input does not opt in", async () => {
    const onInputValueChange = jest.fn();
    const optIn = Boolean(process.env.RNBASE_TEST_COMBOBOX_AUTOFILL);
    const { rerender } = await render(
      <Combobox.Root onInputValueChange={onInputValueChange}>
        <Combobox.Input testID="editor" autoComplete="country" enableNativeAutofill={optIn} />
      </Combobox.Root>,
    );
    expect(queryRegistration()).toBeNull();
    expect(editor()).toHaveProp("autoComplete", "country");
    await nativeChangeText(editor(), "b");
    expect(onInputValueChange).toHaveBeenCalledWith(
      "b",
      expect.objectContaining({ reason: "input-change" }),
    );
    for (const autoComplete of [undefined, "off"] as const) {
      await rerender(
        <Combobox.Root>
          <Combobox.Input testID="editor" autoComplete={autoComplete} />
        </Combobox.Root>,
      );
      expect(queryRegistration()).toBeNull();
    }
  });
});

describe("Combobox.createItems", () => {
  describe("integration", () => {
    it.each([
      ["the serialized derived value", "2"],
      ["a derived label", "Bob"],
    ] as const)("matches browser autofill against %s", async (_, text) => {
      const items = Combobox.createItems(
        [
          { id: 1, name: "Alice" },
          { id: 2, name: "Bob" },
        ],
        {
          getValue: (item) => item.id,
          getLabel: (item) => item.name,
        },
      );
      const onValueChange = jest.fn();
      await render(
        <Combobox.Root items={items} name="user" onValueChange={onValueChange}>
          <Combobox.Input enableNativeAutofill testID="editor" />
        </Combobox.Root>,
      );
      await autofill(text);
      expect(onValueChange).toHaveBeenCalledWith(2, expect.objectContaining({ reason: "none" }));
      expect(editor()).toHaveDisplayValue("Bob");
    });
  });
});

describe("<Autocomplete.Root />", () => {
  it("should handle browser autofill", async () => {
    const validate = jest.fn((_value: unknown) => null);
    const onOpenChange = jest.fn();
    const onValueChange = jest.fn();
    await render(
      <Field.Root name="auto" validate={validate} validationMode="onChange">
        <Autocomplete.Root
          defaultValue=""
          onValueChange={onValueChange}
          onOpenChange={onOpenChange}
        >
          <Autocomplete.Input testID="editor" autoComplete="name" />
        </Autocomplete.Root>
      </Field.Root>,
    );
    const event = await autofill("beta");
    expect(editor()).toHaveDisplayValue("beta");
    expect(onValueChange).toHaveBeenCalledWith(
      "beta",
      expect.objectContaining({ reason: "none", event }),
    );
    expect(validate).toHaveBeenCalledTimes(1);
    expect(validate).toHaveBeenLastCalledWith("beta", expect.anything());
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it.each(["readOnly", "disabled"])("ignores hidden-input autofill when %s", async (lock) => {
    const onValueChange = jest.fn();
    const fixture = (locked: boolean) => (
      <Field.Root name="auto">
        <Autocomplete.Root
          defaultValue=""
          readOnly={locked && lock === "readOnly"}
          disabled={locked && lock === "disabled"}
          onValueChange={onValueChange}
        >
          <Autocomplete.Input enableNativeAutofill testID="editor" />
        </Autocomplete.Root>
      </Field.Root>
    );
    const { rerender } = await render(fixture(false));
    const { onNumberFieldAutofill, inputTag } = registration().props;
    await rerender(fixture(true));
    expect(queryRegistration()).toBeNull();
    await act(() => onNumberFieldAutofill({ nativeEvent: { ...autofillEvents.beta, inputTag } }));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(editor()).toHaveDisplayValue("");
  });

  it("keeps the field pristine when the autofilled input value is canceled", async () => {
    const validate = jest.fn((_value: unknown) => null);
    const onChange = jest.fn();
    const onValueChange = jest.fn((_value: string, details: Autocomplete.Root.ChangeEventDetails) =>
      details.cancel(),
    );
    await render(
      <Field.Root name="auto" validate={validate} validationMode="onChange">
        <Autocomplete.Root defaultValue="" onValueChange={onValueChange}>
          <Autocomplete.Input testID="editor" enableNativeAutofill onChange={onChange} />
        </Autocomplete.Root>
      </Field.Root>,
    );
    await autofill("beta");
    expect(editor()).toHaveDisplayValue("");
    expect(editor()).not.toHaveProp("data-dirty");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
    expect(validate).not.toHaveBeenCalled();
  });
});
