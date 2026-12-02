import * as React from "react";
import { findNodeHandle, type TextInput } from "react-native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { OTPField } from "@rnbase-ui/react/otp-field";

// Replace the Android view manager boundary. The widget still uses its real scope and TextInputs.
jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const tags = new WeakMap<object, number>();
  let lastTag = 0;
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "android" };
      if (property === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: string) =>
            name === "RnbaseHardwareKeyScope" || native.UIManager.hasViewManagerConfig(name),
        };
      }
      if (property === "requireNativeComponent") {
        return (name: string) => {
          if (name !== "RnbaseHardwareKeyScope") return native.requireNativeComponent(name);
          return function HardwareScope(props: { inputTag: number }) {
            return react.createElement(native.View, { ...props, testID: `keys-${props.inputTag}` });
          };
        };
      }
      if (property === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          if (!tags.has(host)) tags.set(host, ++lastTag);
          return tags.get(host);
        };
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

type InputHost = React.ComponentRef<typeof TextInput>;
type Selection = { start: number; end: number };

function keyEvent(
  key: string,
  focusedTag?: number,
  modifiers?: { ctrlKey?: boolean; metaKey?: boolean },
) {
  return {
    nativeEvent: { key, focusedTag, ...modifiers },
    defaultPrevented: false,
    propagationStopped: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    stopPropagation() {
      this.propagationStopped = true;
    },
  };
}

async function renderOTP({
  direction = "ltr",
  wrap = (children) => children,
  ...props
}: Omit<OTPField.Root.Props, "length"> & {
  direction?: "ltr" | "rtl";
  wrap?: (children: React.ReactElement<OTPField.Root.Props>) => React.ReactElement;
} = {}) {
  const user = userEvent.setup();
  const hosts: Array<InputHost | null> = [];
  const selections: Selection[] = [];
  const slot = (index: number) => screen.getByTestId(`slot-${index}`);
  let pendingFocus: number | undefined;
  let focused: number | undefined;

  const element = (nextProps: Partial<OTPField.Root.Props> = {}) => (
    <DirectionProvider direction={direction}>
      {wrap(
        <OTPField.Root testID="otp" length={6} {...props} {...nextProps}>
          {Array.from({ length: 6 }, (_, index) => (
            <OTPField.Input
              key={index}
              testID={`slot-${index}`}
              ref={(host) => {
                hosts[index] = host;
                if (!host) return;
                // The RN preset supplies inert focus methods and omits setSelection. Model
                // those commands at the host boundary, then deliver focus events via RN Testing Library.
                Object.defineProperties(host, {
                  focus: {
                    configurable: true,
                    value: () => {
                      pendingFocus = index;
                    },
                  },
                  isFocused: {
                    configurable: true,
                    value: () => (pendingFocus ?? focused) === index,
                  },
                  setSelection: {
                    configurable: true,
                    value: (start: number, end: number) => {
                      selections[index] = { start, end };
                    },
                  },
                });
              }}
            />
          ))}
        </OTPField.Root>,
      )}
    </DirectionProvider>
  );
  const field = await render(element());

  async function settleFocus() {
    const visited = new Set<number>();
    while (pendingFocus !== undefined) {
      const next = pendingFocus;
      pendingFocus = undefined;
      if (next === focused) continue;
      if (visited.has(next)) throw new Error(`OTP focus revisited slot ${next}`);
      visited.add(next);
      const previous = focused;
      focused = next;
      if (previous !== undefined) {
        await fireEvent(slot(previous), "blur", { nativeEvent: { target: hosts[previous] } });
      }
      await fireEvent(slot(next), "focus", { nativeEvent: { target: hosts[next] } });
    }
  }

  return {
    ...field,
    slot,
    values: () => screen.getAllByTestId(/^slot-/).map((input) => input.props.value),
    async focus(index: number) {
      hosts[index]?.focus();
      await settleFocus();
    },
    async blur() {
      if (focused === undefined) throw new Error("OTP has no focused slot");
      const previous = focused;
      focused = undefined;
      await fireEvent(slot(previous), "blur", { nativeEvent: { target: hosts[previous] } });
    },
    expectFocus(index: number) {
      expect(hosts[index]?.isFocused()).toBe(true);
      expect(hosts.filter((host) => host?.isFocused())).toHaveLength(1);
    },
    expectFocusOutside() {
      expect(hosts.some((host) => host?.isFocused())).toBe(false);
    },
    selection: (index: number) => selections[index],
    settleFocus,
    async update(props: Partial<OTPField.Root.Props>) {
      await field.rerender(element(props));
      await settleFocus();
    },
    async change(index: number, text: string) {
      await fireEvent(slot(index), "change", { nativeEvent: { text, eventCount: 1 } });
      await settleFocus();
    },
    async select(index: number, start: number, end: number) {
      selections[index] = { start, end };
      await fireEvent(slot(index), "selectionChange", {
        nativeEvent: { selection: selections[index] },
      });
    },
    async key(index: number, key: string, modifiers?: { ctrlKey?: boolean; metaKey?: boolean }) {
      const tag = findNodeHandle(hosts[index])!;
      const scope = screen.queryByTestId(`keys-${tag}`, { includeHiddenElements: true });
      const event = keyEvent(key, tag, modifiers);
      const binding = modifiers?.ctrlKey || modifiers?.metaKey ? `Mod+${key}` : key;
      if (scope?.props.keyBindings.includes(binding)) await fireEvent(scope, "hardwareKey", event);
      await settleFocus();
      return event;
    },
    async softKey(index: number, key: string) {
      await fireEvent(slot(index), "keyPress", keyEvent(key));
      await settleFocus();
    },
    async type(index: number, text: string) {
      await user.type(slot(index), text, { skipPress: true, skipBlur: true });
      await settleFocus();
    },
    async paste(index: number, text: string) {
      await user.paste(slot(index), text);
      await settleFocus();
    },
  };
}

const modifierKeys = [
  ["Ctrl", { ctrlKey: true }],
  ["Cmd", { metaKey: true }],
] as const;

describe("<OTPField.Input />", () => {
  it("moves focus with arrow keys", async () => {
    const otp = await renderOTP({ defaultValue: "12" });
    await otp.focus(1);
    expect((await otp.key(1, "ArrowRight")).defaultPrevented).toBe(true);
    otp.expectFocus(2);
    await otp.key(2, "ArrowLeft");
    otp.expectFocus(1);
    expect(otp.selection(1)).toEqual({ start: 0, end: 1 });
  });

  it("moves focus with arrow keys in RTL", async () => {
    const otp = await renderOTP({ defaultValue: "12", direction: "rtl" });
    await otp.focus(1);
    await otp.key(1, "ArrowLeft");
    otp.expectFocus(2);
    await otp.key(2, "ArrowRight");
    otp.expectFocus(1);
  });

  it.each([
    ["ArrowUp", 0],
    ["ArrowDown", 4],
  ] as const)("moves focus to the field boundary with %s", async (key, target) => {
    const otp = await renderOTP({ defaultValue: "1234" });
    await otp.focus(1);
    expect((await otp.key(1, key)).defaultPrevented).toBe(true);
    otp.expectFocus(target);
  });

  it("stops propagation when ArrowDown moves focus to the empty end slot", async () => {
    const otp = await renderOTP({ defaultValue: "1234" });
    await otp.focus(1);
    const event = await otp.key(1, "ArrowDown");
    expect(event.defaultPrevented).toBe(true);
    expect(event.propagationStopped).toBe(true);
    otp.expectFocus(4);
  });

  it("keeps focus on the empty end slot with ArrowDown", async () => {
    const otp = await renderOTP({ defaultValue: "12" });
    await otp.focus(2);
    expect((await otp.key(2, "ArrowDown")).defaultPrevented).toBe(true);
    otp.expectFocus(2);
    expect(otp.selection(2)).toEqual({ start: 0, end: 0 });
  });

  it("keeps focus on the final slot with ArrowDown when the value is complete", async () => {
    const otp = await renderOTP({ defaultValue: "123456" });
    await otp.focus(5);
    expect((await otp.key(5, "ArrowDown")).defaultPrevented).toBe(true);
    otp.expectFocus(5);
    expect(otp.selection(5)).toEqual({ start: 0, end: 1 });
  });

  it("moves focus to the first slot with Home", async () => {
    const otp = await renderOTP({ defaultValue: "1234" });
    await otp.focus(3);
    await otp.key(3, "Home");
    otp.expectFocus(0);
  });

  it("moves focus to the empty end slot with End", async () => {
    const otp = await renderOTP({ defaultValue: "1234" });
    await otp.focus(0);
    await otp.key(0, "End");
    otp.expectFocus(4);
  });

  it.each(modifierKeys)(
    "moves focus to the field boundaries with %s + arrow keys",
    async (_, mod) => {
      const otp = await renderOTP({ defaultValue: "1234" });
      await otp.focus(2);
      await otp.key(2, "ArrowLeft", mod);
      otp.expectFocus(0);
      await otp.key(0, "ArrowRight", mod);
      otp.expectFocus(4);
    },
  );

  it.each(modifierKeys)(
    "moves focus to the field boundaries with %s + arrow keys in RTL",
    async (_, mod) => {
      const otp = await renderOTP({ defaultValue: "1234", direction: "rtl" });
      await otp.focus(2);
      await otp.key(2, "ArrowLeft", mod);
      otp.expectFocus(4);
      await otp.key(4, "ArrowRight", mod);
      otp.expectFocus(0);
    },
  );

  it("leaves vertical arrow navigation unhandled in disabled mode", async () => {
    const otp = await renderOTP({ defaultValue: "12", disabled: true });
    expect((await otp.key(1, "ArrowUp")).defaultPrevented).toBe(false);
    expect((await otp.key(1, "ArrowDown")).defaultPrevented).toBe(false);
    expect(screen.getByTestId("otp")).not.toHaveProp("data-focused");
  });

  it("keeps readonly slots non-editable when hardware input is available", async () => {
    const otp = await renderOTP({ defaultValue: "1234", readOnly: true });
    const slot = otp.slot(1);
    expect(slot).toHaveProp("editable", false);
    expect(slot).toHaveProp("inputMode", "none");
    expect(slot).toHaveProp("data-readonly", "");
    expect(slot.props.accessibilityState?.disabled).toBe(true);
    for (const key of ["Delete", "Backspace"]) {
      expect((await otp.key(1, key)).defaultPrevented).toBe(false);
      await fireEvent(slot, "keyPress", keyEvent(key));
    }
    await fireEvent(slot, "change", { nativeEvent: { text: "99", eventCount: 1 } });
    expect(otp.values()).toEqual(["1", "2", "3", "4", "", ""]);
  });

  it.each(modifierKeys)("clears all slots with %s + Backspace", async (_, mod) => {
    const otp = await renderOTP({ defaultValue: "1234" });
    await otp.focus(2);
    await otp.key(2, "Backspace", mod);
    expect(otp.values()).toEqual(["", "", "", "", "", ""]);
    otp.expectFocus(0);
  });

  it("deletes the current character with Delete without moving focus", async () => {
    const otp = await renderOTP({ defaultValue: "1234" });
    await otp.focus(1);
    await otp.select(1, 1, 1);
    await otp.key(1, "Delete");
    expect(otp.values()).toEqual(["1", "3", "4", "", "", ""]);
    otp.expectFocus(1);
    expect(otp.selection(1)).toEqual({ start: 0, end: 1 });
  });

  it("deletes the current character and moves focus to the previous slot on backspace", async () => {
    const otp = await renderOTP({ defaultValue: "1234" });
    await otp.focus(1);
    await otp.type(1, "{Backspace}");
    expect(otp.values()).toEqual(["1", "3", "4", "", "", ""]);
    otp.expectFocus(0);
    expect(otp.selection(0)).toEqual({ start: 0, end: 1 });
  });

  it("deletes the previous filled slot when backspacing on an empty non-first slot", async () => {
    const otp = await renderOTP({ defaultValue: "12" });
    await otp.focus(2);
    await otp.softKey(2, "Backspace");
    expect(otp.values()).toEqual(["1", "", "", "", "", ""]);
    otp.expectFocus(1);
  });

  it("keeps focus in place when backspace is canceled", async () => {
    const otp = await renderOTP({
      defaultValue: "1234",
      onValueChange: (_, details) => details.cancel(),
    });
    await otp.focus(1);
    await otp.type(1, "{Backspace}");
    expect(otp.values()).toEqual(["1", "2", "3", "4", "", ""]);
    otp.expectFocus(1);
  });

  it("redirects focus to the first empty slot when a later empty slot is focused", async () => {
    const otp = await renderOTP({ defaultValue: "12" });
    await otp.focus(4);
    otp.expectFocus(2);
  });

  it("moves focus to the next slot after typing", async () => {
    const otp = await renderOTP();
    await otp.focus(0);
    await otp.type(0, "1");
    expect(otp.values()).toEqual(["1", "", "", "", "", ""]);
    otp.expectFocus(1);
  });

  it("selects the last slot after typing into it for the first time", async () => {
    const otp = await renderOTP({ defaultValue: "12345" });
    await otp.focus(5);
    await otp.type(5, "6");
    expect(otp.values()).toEqual(["1", "2", "3", "4", "5", "6"]);
    otp.expectFocus(5);
    expect(otp.selection(5)).toEqual({ start: 0, end: 1 });
  });

  it("keeps the filled slot selected when typing an invalid character", async () => {
    const otp = await renderOTP({ defaultValue: "1" });
    await otp.focus(0);
    await otp.select(0, 1, 1);
    await fireEvent(otp.slot(0), "change", { nativeEvent: { text: "a", eventCount: 1 } });
    expect(otp.values()).toEqual(["1", "", "", "", "", ""]);
    otp.expectFocus(0);
    expect(otp.selection(0)).toEqual({ start: 0, end: 1 });
  });

  it("moves focus to the next slot when typing the same character into a filled slot", async () => {
    const otp = await renderOTP({ defaultValue: "12" });
    await otp.focus(1);
    // A matching replacement leaves native text unchanged, so there is no change event.
    await otp.softKey(1, "2");
    otp.expectFocus(2);
    expect(otp.values()).toEqual(["1", "2", "", "", "", ""]);
  });

  it("does not reselect the final slot when typing the same character", async () => {
    const otp = await renderOTP({ defaultValue: "123456" });
    await otp.focus(5);
    const selection = otp.selection(5);
    expect(selection).toEqual({ start: 0, end: 1 });
    await otp.softKey(5, "6");
    otp.expectFocus(5);
    expect(otp.selection(5)).toBe(selection);
  });

  it("selects the previous slot value after backspacing into the first slot", async () => {
    const otp = await renderOTP({ defaultValue: "12" });
    await otp.focus(1);
    await otp.softKey(1, "Backspace");
    otp.expectFocus(0);
    expect(otp.selection(0)).toEqual({ start: 0, end: 1 });
  });

  it("keeps a collapsed caret in place when a matching key does not replace a selection", async () => {
    const otp = await renderOTP({ defaultValue: "12" });
    await otp.focus(1);
    await otp.select(1, 1, 1);
    await otp.softKey(1, "2");
    otp.expectFocus(1);
    expect(otp.selection(1)).toEqual({ start: 1, end: 1 });
  });

  it("keeps focus in place when typing is canceled", async () => {
    const otp = await renderOTP({ onValueChange: (_, details) => details.cancel() });
    await otp.focus(0);
    await otp.type(0, "1");
    expect(otp.values()).toEqual(["", "", "", "", "", ""]);
    otp.expectFocus(0);
  });

  it("keeps focus in place when paste is canceled", async () => {
    const otp = await renderOTP({ onValueChange: (_, details) => details.cancel() });
    await otp.focus(0);
    await otp.paste(0, "1234");
    expect(otp.values()).toEqual(["", "", "", "", "", ""]);
    otp.expectFocus(0);
  });

  it("replaces values from the middle when pasting into a later slot", async () => {
    const otp = await renderOTP({ defaultValue: "123456" });
    await otp.focus(2);
    await otp.paste(2, "99");
    expect(otp.values()).toEqual(["1", "2", "9", "9", "5", "6"]);
    otp.expectFocus(4);
  });
});

describe("<OTPField.Root />", () => {
  describe("value handling", () => {
    describe("prop: normalizeValue", () => {
      it("composes with built-in validation and advances focus", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        try {
          const otp = await renderOTP({
            validationType: "alphanumeric",
            normalizeValue: (value) => value.toUpperCase(),
          });
          await otp.focus(0);
          await otp.change(0, "a!");
          expect(otp.values()).toEqual(["A", "", "", "", "", ""]);
          otp.expectFocus(1);
          expect(warn).not.toHaveBeenCalled();
        } finally {
          warn.mockRestore();
        }
      });

      it("composes built-in validation and custom normalization from a non-first slot", async () => {
        const otp = await renderOTP({
          defaultValue: "12",
          validationType: "alphanumeric",
          normalizeValue: (value) => value.toUpperCase(),
        });
        await otp.focus(2);
        await otp.change(2, "a!");
        expect(otp.values()).toEqual(["1", "2", "A", "", "", ""]);
        otp.expectFocus(3);
      });
    });

    describe("prop: onValueComplete", () => {
      it("does not fire when a completion-making paste is canceled", async () => {
        const onValueChange = jest.fn((_, details: OTPField.Root.ChangeEventDetails) => {
          details.cancel();
        });
        const onValueComplete = jest.fn();
        const otp = await renderOTP({ onValueChange, onValueComplete });
        await otp.focus(0);
        await otp.paste(0, "123456");
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange).toHaveBeenCalledWith(
          "123456",
          expect.objectContaining({ reason: "input-change", isCanceled: true }),
        );
        expect(onValueComplete).not.toHaveBeenCalled();
        expect(otp.values()).toEqual(["", "", "", "", "", ""]);
        otp.expectFocus(0);
      });
    });
  });

  describe("interactions", () => {
    describe("pasting", () => {
      it("fills consecutive slots when pasting a code", async () => {
        const onValueChange = jest.fn();
        const otp = await renderOTP({ onValueChange });
        await otp.focus(0);
        await otp.paste(0, "123456");
        expect(otp.values()).toEqual(["1", "2", "3", "4", "5", "6"]);
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange).toHaveBeenCalledWith(
          "123456",
          expect.objectContaining({ reason: "input-change" }),
        );
      });
    });

    describe("external value changes", () => {
      it.each([
        { name: "cleared", value: "", index: 0 },
        { name: "shortened", value: "12", index: 2 },
      ])(
        "moves focus to the first empty slot when a controlled value is $name while focused",
        async ({ value, index }) => {
          const onValueChange = jest.fn();
          const otp = await renderOTP({ value: "111111", onValueChange });
          await otp.focus(5);
          otp.expectFocus(5);
          await otp.update({ value });
          otp.expectFocus(index);
          expect(otp.values().join("")).toBe(value);
          expect(onValueChange).not.toHaveBeenCalled();
        },
      );

      it("keeps focus on a slot that is still reachable after a controlled value shrinks", async () => {
        const otp = await renderOTP({ value: "123456" });
        await otp.focus(1);
        await otp.update({ value: "123" });
        otp.expectFocus(1);
      });

      it("does not move focus into the field when the value is cleared while focus is outside", async () => {
        const onFocus = jest.fn();
        const otp = await renderOTP({
          value: "123456",
          wrap: (child) => (
            <>
              {child}
              <Button testID="outside" onFocus={onFocus}>
                Outside
              </Button>
            </>
          ),
        });
        await otp.focus(5);
        await otp.blur();
        await fireEvent(screen.getByTestId("outside"), "focus", { nativeEvent: {} });
        await otp.update({ value: "" });
        expect(onFocus).toHaveBeenCalledTimes(1);
        expect(otp.values().join("")).toBe("");
        otp.expectFocusOutside();
        expect(screen.getByTestId("otp")).not.toHaveProp("data-focused");
      });
    });

    describe("keyboard", () => {
      it("removes a character and moves focus to the previous slot with backspace", async () => {
        const onValueChange = jest.fn();
        const otp = await renderOTP({ defaultValue: "1234", onValueChange });
        await otp.focus(1);
        await otp.key(1, "Backspace");
        expect(otp.values()).toEqual(["1", "3", "4", "", "", ""]);
        otp.expectFocus(0);
        expect(onValueChange).toHaveBeenCalledTimes(1);
        expect(onValueChange).toHaveBeenCalledWith(
          "134",
          expect.objectContaining({ reason: "keyboard" }),
        );
      });

      it("does not fire `onValueChange` for Delete on an empty slot", async () => {
        const onValueChange = jest.fn();
        const otp = await renderOTP({ defaultValue: "1", onValueChange });
        await otp.focus(1);
        await otp.key(1, "Delete");
        expect(otp.values()).toEqual(["1", "", "", "", "", ""]);
        expect(onValueChange).not.toHaveBeenCalled();
      });

      it("does not fire `onValueChange` for Backspace on an already-empty first slot", async () => {
        const onValueChange = jest.fn();
        const otp = await renderOTP({ onValueChange });
        await otp.focus(0);
        await otp.key(0, "Backspace");
        expect(otp.values()).toEqual(["", "", "", "", "", ""]);
        otp.expectFocus(0);
        expect(onValueChange).not.toHaveBeenCalled();
      });

      it("does not move focus later for a stale controlled change", async () => {
        const onValueChange = jest.fn();
        const otp = await renderOTP({ value: "", onValueChange });
        await otp.focus(0);
        await otp.change(0, "1");
        expect(onValueChange.mock.lastCall?.[0]).toBe("1");
        otp.expectFocus(0);
        await otp.update({ value: "9" });
        expect(otp.values()).toEqual(["9", "", "", "", "", ""]);
        otp.expectFocus(0);
      });

      it("moves focus after an asynchronously accepted controlled change", async () => {
        jest.useFakeTimers();
        try {
          function Controlled(props: { children: React.ReactElement<OTPField.Root.Props> }) {
            const [value, setValue] = React.useState("");
            return React.cloneElement(props.children, {
              value,
              onValueChange: (nextValue) => setTimeout(() => setValue(nextValue), 10),
            });
          }
          const otp = await renderOTP({
            wrap: (child) => <Controlled>{child}</Controlled>,
          });
          await otp.focus(0);
          await otp.change(0, "1");
          otp.expectFocus(0);
          expect(otp.values()).toEqual(["", "", "", "", "", ""]);
          await act(() => jest.advanceTimersByTime(10));
          await otp.settleFocus();
          expect(otp.values()).toEqual(["1", "", "", "", "", ""]);
          otp.expectFocus(1);
        } finally {
          jest.useRealTimers();
        }
      });
    });
  });

  describe("Field", () => {
    it("validates the latest value only after focus leaves the OTP field in onBlur mode", async () => {
      const validate = jest.fn(() => null);
      const otp = await renderOTP({
        validationType: "none",
        wrap: (children) => (
          <Form>
            <Field.Root name="otp" validationMode="onBlur" validate={validate}>
              {children}
            </Field.Root>
          </Form>
        ),
      });
      await otp.focus(0);
      await otp.type(0, "1");
      otp.expectFocus(1);
      await otp.key(1, "ArrowLeft");
      otp.expectFocus(0);
      expect(validate).not.toHaveBeenCalled();
      await otp.blur();
      expect(validate).toHaveBeenCalledTimes(1);
      expect(validate.mock.calls[0]).toEqual(["1", { otp: "1" }]);
    });

    it("validates the latest complete value after focus leaves the OTP field in onBlur mode", async () => {
      const validate = jest.fn(() => null);
      const otp = await renderOTP({
        defaultValue: "12345",
        wrap: (children) => (
          <Form>
            <Field.Root name="otp" validationMode="onBlur" validate={validate}>
              {children}
            </Field.Root>
          </Form>
        ),
      });
      await otp.focus(5);
      await otp.type(5, "6");
      await otp.key(5, "ArrowLeft");
      otp.expectFocus(4);
      expect(validate).not.toHaveBeenCalled();
      await otp.blur();
      expect(validate.mock.calls).toEqual([["123456", { otp: "123456" }]]);
    });
  });
});
