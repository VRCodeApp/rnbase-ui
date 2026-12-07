import * as React from "react";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Select } from "@rnbase-ui/react/select";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { findNodeHandle, Pressable } from "react-native";
import events from "#select-autofill-events";

const { renderFixture } = require("#fixture");
const {
  focusSelectKeyboardHost,
  renderSelectKeyboardFixture,
  selectKeyboard,
  selectKeyboardRef,
} = require("#select-keyboard-fixture");

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const manager = "RnbaseSelectAutofill";
  const mode = process.env.RNBASE_TEST_SELECT_AUTOFILL;
  const tags = new WeakMap<object, number>();
  let nextTag = 20;
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") {
        return {
          ...native.Platform,
          OS: mode === "ios" ? "ios" : "android",
          Version: mode === "api25" ? 25 : 35,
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
                react.createElement(native.View, { ...props, testID: "autofill-target" })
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
const trigger = () => screen.getByTestId("trigger");
const target = () => screen.getByTestId("autofill-target", hidden);
const queryTarget = () => screen.queryByTestId("autofill-target", hidden);
const hint = "addressCountry";
const letters = [
  { value: "a", label: "a" },
  { value: "b", label: "b" },
];
const countries = [
  { value: "US", label: "United States" },
  { value: "CA", label: "Canada" },
];
const objectCountries = countries.map(({ value, label }) => ({
  value: { code: value, country: label },
  label,
}));

type ReplayName = "letters" | "country" | "collision" | "emptyEarlierLabel";

function choices<Value>(
  options: ReadonlyArray<{ value: Value; label: React.ReactNode; disabled?: boolean }>,
  ref: React.Ref<React.ComponentRef<typeof Pressable>> = null,
) {
  return (
    <>
      <Select.Trigger testID="trigger" ref={ref} accessibilityLabel="Country">
        <Select.Value />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner alignItemWithTrigger={false}>
          <Select.Popup testID="list">
            {options.map(({ value, label, disabled }, index) => (
              <Select.Item key={index} value={value} disabled={disabled} testID={`option-${index}`}>
                {label}
              </Select.Item>
            ))}
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </>
  );
}

function lettersFixture(
  ref: React.Ref<React.ComponentRef<typeof Pressable>>,
  props: Select.Root.Props<string> = {},
) {
  return (
    <Select.Root name="select" autoComplete={hint} items={letters} {...props}>
      {choices(letters, ref)}
    </Select.Root>
  );
}

const triggerRef = () => React.createRef<React.ComponentRef<typeof Pressable>>();

function dataset(key: ReplayName, ref: ReturnType<typeof triggerRef>) {
  return { ...events[key], triggerTag: findNodeHandle(ref.current) };
}

async function autofill(key: ReplayName, ref: ReturnType<typeof triggerRef>) {
  const nativeEvent = dataset(key, ref);
  await fireEvent(target(), "selectAutofill", { nativeEvent });
  return nativeEvent;
}

async function openAndCheck(optionIndex: number) {
  expect(screen.queryByTestId("list", hidden)).toBeNull();
  await userEvent.setup().press(trigger());
  expect(screen.getByTestId(`option-${optionIndex}`)).toBeSelected();
}

describe("<Select.Root />", () => {
  const mode = process.env.RNBASE_TEST_SELECT_AUTOFILL;
  const android = !mode || mode === "android";

  describe("Android list autofill", () => {
    it("should handle browser autofill", async () => {
      const ref = triggerRef();
      const onValueChange = jest.fn();
      const onOpenChange = jest.fn();
      await render(lettersFixture(ref, { onValueChange, onOpenChange }));
      const event = await autofill("letters", ref);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        "b",
        expect.objectContaining({ reason: "none", event }),
      );
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(trigger()).toHaveTextContent("b");
      await openAndCheck(1);
    });

    it("ignores browser autofill in multiple mode", async () => {
      const ref = triggerRef();
      const onValueChange = jest.fn();
      await render(
        <Select.Root
          multiple
          name="select"
          autoComplete={hint}
          items={letters}
          defaultValue={["a", "b"]}
          onValueChange={onValueChange}
        >
          {choices(letters, ref)}
        </Select.Root>,
      );
      expect(target().props.autofillConfiguration.locked).toBe(true);
      await autofill("letters", ref);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(trigger()).toHaveTextContent("a, b");
    });

    it("leaves the value untouched when autofill matches no item", async () => {
      const ref = triggerRef();
      const onValueChange = jest.fn();
      await render(lettersFixture(ref, { defaultValue: "a", onValueChange }));
      expect(target().props.autofillConfiguration.selected).toBe(0);
      // A real out-of-range index produced zero events in the JVM. Model a queued event from
      // a previous catalog using the actual country dataset's distinct option identity.
      await autofill("country", ref);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(trigger()).toHaveTextContent("a");
      expect(target().props.autofillConfiguration.selected).toBe(0);
    });

    it("should pass autoComplete to the hidden input", async () => {
      await render(
        <Select.Root name="country" autoComplete={hint} items={countries}>
          {choices(countries)}
        </Select.Root>,
      );
      expect(target().props.autofillConfiguration).toEqual({
        hint,
        ids: ["US", "CA"],
        labels: ["United States", "Canada"],
        locked: false,
        selected: -1,
      });
      expect(target()).toHaveProp("pointerEvents", "none");
      expect(target()).toHaveProp("importantForAccessibility", "no-hide-descendants");
      expect(target()).toHaveProp("focusable", false);
      expect(trigger()).toHaveProp("role", "combobox");
      expect(trigger()).toHaveProp("accessibilityLabel", "Country");
    });

    it.each(["", " when autofill uses the label"])(
      "should handle browser autofill with object values%s",
      async () => {
        const ref = triggerRef();
        const onValueChange = jest.fn();
        await render(
          <Select.Root
            name="country"
            autoComplete={hint}
            items={objectCountries}
            itemToStringLabel={(item) => item.country}
            itemToStringValue={(item) => item.code}
            onValueChange={onValueChange}
          >
            {choices(objectCountries, ref)}
          </Select.Root>,
        );
        expect(target().props.autofillConfiguration).toMatchObject({
          ids: ["US", "CA"],
          labels: ["United States", "Canada"],
        });
        const event = await autofill("country", ref);
        expect(onValueChange).toHaveBeenCalledWith(
          objectCountries[1].value,
          expect.objectContaining({ event }),
        );
        expect(onValueChange.mock.calls[0][0]).toBe(objectCountries[1].value);
        await openAndCheck(1);
      },
    );

    it("matches browser autofill against an item rendered label for primitive values regardless of case", async () => {
      const ref = triggerRef();
      await render(
        <Select.Root name="country" autoComplete={hint} items={countries}>
          {choices(countries, ref)}
        </Select.Root>,
      );
      expect(target().props.autofillConfiguration.labels).toEqual(["United States", "Canada"]);
      await autofill("country", ref);
      await openAndCheck(1);
    });

    it("matches browser autofill by serialized value before an earlier rendered label", async () => {
      const ref = triggerRef();
      const collision = [
        { value: "CA", label: "US" },
        { value: "US", label: "United States" },
      ];
      await render(
        <Select.Root name="country" autoComplete={hint} items={collision}>
          {choices(collision, ref)}
        </Select.Root>,
      );
      expect(target().props.autofillConfiguration).toMatchObject({
        ids: ["CA", "US"],
        labels: ["US", "United States"],
      });
      await autofill("collision", ref);
      await openAndCheck(1);
      expect(screen.getByTestId("option-0")).not.toBeSelected();
    });

    it("matches browser autofill when an earlier item has no rendered label", async () => {
      const ref = triggerRef();
      const unlabeled = [{ value: "US", label: null }, countries[1]];
      await render(
        <Select.Root name="country" autoComplete={hint} items={unlabeled}>
          {choices(unlabeled, ref)}
        </Select.Root>,
      );
      expect(target().props.autofillConfiguration.labels).toEqual(["US", "Canada"]);
      await autofill("emptyEarlierLabel", ref);
      await openAndCheck(1);
    });

    it("marks the field dirty and validates after successful autofill", async () => {
      const ref = triggerRef();
      const validate = jest.fn((value: unknown) => (value === "CA" ? null : "error"));
      await render(
        <Field.Root validationMode="onChange" validate={validate}>
          <Select.Root name="country" autoComplete={hint} items={countries}>
            {choices(countries, ref)}
          </Select.Root>
        </Field.Root>,
      );
      expect(trigger()).not.toHaveProp("data-dirty");
      const originalTrigger = ref.current;
      expect(originalTrigger).not.toBeNull();
      await autofill("country", ref);
      expect(validate).toHaveBeenCalledTimes(1);
      expect(validate).toHaveBeenLastCalledWith("CA", expect.anything());
      expect(trigger()).toHaveProp("data-dirty", "");
      expect(ref.current).toBe(originalTrigger);
      expect(trigger()).toHaveTextContent("Canada");
    });

    it("does not update field state when autofill is canceled", async () => {
      const ref = triggerRef();
      const validate = jest.fn();
      const onValueChange = jest.fn((_value, details: Select.Root.ChangeEventDetails) =>
        details.cancel(),
      );
      await render(
        <Form errors={{ country: "server error" }}>
          <Field.Root name="country" validate={validate} validationMode="onChange">
            <Select.Root autoComplete={hint} items={countries} onValueChange={onValueChange}>
              {choices(countries, ref)}
            </Select.Root>
            <Field.Error testID="error" />
          </Field.Root>
        </Form>,
      );
      expect(screen.getByTestId("error")).toHaveTextContent("server error");
      expect(trigger()).not.toHaveProp("data-dirty");
      const originalTrigger = ref.current;
      expect(originalTrigger).not.toBeNull();
      await autofill("country", ref);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(trigger()).not.toHaveProp("data-dirty");
      expect(ref.current).toBe(originalTrigger);
      expect(trigger()).not.toHaveTextContent("Canada");
      expect(screen.getByTestId("error")).toHaveTextContent("server error");
      expect(validate).not.toHaveBeenCalled();
      expect(target().props.autofillConfiguration.selected).toBe(-1);
    });

    it.each([
      ["readOnly", "inside Field"],
      ["disabled", "inside Field"],
      ["readOnly", "outside Field"],
      ["disabled", "outside Field"],
    ] as const)("ignores hidden-input autofill when %s %s", async (lock, location) => {
      const ref = triggerRef();
      const onValueChange = jest.fn();
      const withField = location === "inside Field";
      const fixture = (locked: boolean) => {
        const select = lettersFixture(ref, {
          [lock]: locked,
          name: withField ? undefined : "select",
          onValueChange,
        });
        return withField ? (
          <Form errors={{ select: "test" }}>
            <Field.Root name="select">
              {select}
              <Field.Error testID="error" />
            </Field.Root>
          </Form>
        ) : (
          select
        );
      };
      const { rerender } = await render(fixture(false));
      expect(target().props.autofillConfiguration.locked).toBe(false);
      await rerender(fixture(true));
      expect(target().props.autofillConfiguration.locked).toBe(true);
      // An event queued before the host locked must also be ignored by React.
      await autofill("letters", ref);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(trigger()).not.toHaveTextContent("b");
      if (withField) expect(screen.getByTestId("error")).toHaveTextContent("test");
    });

    it("keeps controlled value and Field state until the owner commits", async () => {
      const ref = triggerRef();
      const validate = jest.fn();
      const onValueChange = jest.fn();
      const onOpenChange = jest.fn();
      const fixture = (value: string) => (
        <Field.Root validationMode="onChange" validate={validate}>
          {lettersFixture(ref, { value, open: false, onValueChange, onOpenChange })}
        </Field.Root>
      );
      const { rerender } = await render(fixture("a"));
      await autofill("letters", ref);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(trigger()).toHaveTextContent("a");
      expect(trigger()).not.toHaveProp("data-dirty");
      expect(validate).not.toHaveBeenCalled();
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(target().props.autofillConfiguration.selected).toBe(0);
      await rerender(fixture("b"));
      expect(trigger()).toHaveTextContent("b");
      expect(trigger()).toHaveProp("data-dirty", "");
      expect(target().props.autofillConfiguration.selected).toBe(1);
      expect(validate).toHaveBeenCalledTimes(1);
    });

    it("retires a previous catalog without replacing the public trigger", async () => {
      const ref = triggerRef();
      const onValueChange = jest.fn();
      const { rerender } = await render(lettersFixture(ref, { onValueChange }));
      const oldRef = ref.current;
      const oldCallback = target().props.onSelectAutofill;
      await rerender(lettersFixture(ref, { onValueChange, items: [...letters].reverse() }));
      expect(ref.current).toBe(oldRef);
      expect(target().props.autofillConfiguration.ids).toEqual(["b", "a"]);
      await act(() => oldCallback({ nativeEvent: dataset("letters", ref) }));
      expect(onValueChange).not.toHaveBeenCalled();
      await fireEvent(target(), "selectAutofill", {
        nativeEvent: { ...dataset("letters", ref), triggerTag: -1 },
      });
      expect(onValueChange).not.toHaveBeenCalled();
      await autofill("letters", ref);
      expect(onValueChange).toHaveBeenCalledTimes(1);
    });

    it("excludes catalog-disabled choices and rejects ambiguous identities", async () => {
      const ref = triggerRef();
      const onValueChange = jest.fn();
      const fixture = (items: Select.Root.Props<string>["items"]) => (
        <Select.Root autoComplete={hint} items={items} onValueChange={onValueChange}>
          {choices(letters, ref)}
        </Select.Root>
      );
      const { rerender } = await render(fixture([letters[0], { ...letters[1], disabled: true }]));
      expect(target().props.autofillConfiguration.ids).toEqual(["a"]);
      await autofill("letters", ref);
      expect(onValueChange).not.toHaveBeenCalled();
      await rerender(fixture([letters[0], { ...letters[0], label: "duplicate" }]));
      expect(queryTarget()).toBeNull();
    });
  });

  it("keeps ordinary focus, keyboard, press and item selection independent of autofill", async () => {
    const onValueChange = jest.fn();
    const onOpenChange = jest.fn();
    const { user } = await renderSelectKeyboardFixture(
      renderFixture,
      lettersFixture(selectKeyboardRef("trigger"), {
        defaultValue: "a",
        onValueChange,
        onOpenChange,
      }),
    );
    if (!android) expect(queryTarget()).toBeNull();
    expect(trigger()).toHaveProp("role", "combobox");
    await focusSelectKeyboardHost(trigger());
    await selectKeyboard("b", trigger);
    expect(trigger()).toHaveTextContent("b");
    await user.press(trigger());
    expect(onOpenChange).toHaveBeenCalledWith(
      true,
      expect.objectContaining({ reason: "trigger-press" }),
    );
    await user.press(screen.getByTestId("option-0"));
    expect(trigger()).toHaveTextContent("a");
    expect(onValueChange).toHaveBeenLastCalledWith(
      "a",
      expect.objectContaining({ reason: "item-press" }),
    );
  });

  it("keeps an unconfigured or custom-rendered trigger on its ordinary host", async () => {
    const { rerender } = await render(lettersFixture(triggerRef(), { autoComplete: undefined }));
    expect(queryTarget()).toBeNull();
    await rerender(lettersFixture(triggerRef(), { items: undefined }));
    expect(queryTarget()).toBeNull();
    await rerender(
      <Select.Root autoComplete={hint} items={letters}>
        <Select.Trigger testID="custom" render={<Pressable />}>
          <Select.Value />
        </Select.Trigger>
      </Select.Root>,
    );
    expect(screen.getByTestId("custom")).toHaveProp("role", "combobox");
    expect(queryTarget()).toBeNull();
  });
});
