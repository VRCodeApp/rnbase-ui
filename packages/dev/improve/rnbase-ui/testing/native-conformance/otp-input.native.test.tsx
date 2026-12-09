import { dirname, join } from "node:path";
import * as React from "react";
import { findNodeHandle, type KeyDownEvent, Text, type TextInput, View } from "react-native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { OTPField } from "@rnbase-ui/react/otp-field";

const mockEditorFocus = new Map<number, () => void>();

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
          getViewManagerConfig: (name: string) =>
            name === "RnbaseHardwareKeyScope"
              ? {
                  NativeProps: {
                    textInputMode: "String",
                    otpPaste: "boolean",
                    deferReleaseFocus: "boolean",
                  },
                }
              : native.UIManager.getViewManagerConfig(name),
          hasViewManagerConfig: (name: string) =>
            name === "RnbaseHardwareKeyScope" || native.UIManager.hasViewManagerConfig(name),
        };
      }
      if (property === "codegenNativeCommands") {
        return (options: { supportedCommands: string[] }) =>
          options.supportedCommands.includes("focusReadOnlyInput")
            ? {
                focusReadOnlyInput: (scope: { inputTag: number }) =>
                  mockEditorFocus.get(scope.inputTag)?.(),
              }
            : native.codegenNativeCommands(options);
      }
      if (property === "requireNativeComponent") {
        return (name: string) => {
          if (name !== "RnbaseHardwareKeyScope") return native.requireNativeComponent(name);
          return react.forwardRef(function HardwareScope(props: { inputTag: number }, ref) {
            react.useImperativeHandle(ref, () => ({ inputTag: props.inputTag }), [props.inputTag]);
            return react.createElement(native.View, { ...props, testID: `keys-${props.inputTag}` });
          });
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
  slotKeys = [0, 1, 2, 3, 4, 5],
  inputProps,
  ...props
}: Omit<OTPField.Root.Props, "length"> & {
  direction?: "ltr" | "rtl";
  wrap?: (children: React.ReactElement<OTPField.Root.Props>) => React.ReactElement;
  slotKeys?: number[];
  inputProps?: OTPField.Input.Props;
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
        <OTPField.Root testID="otp" length={slotKeys.length} {...props} {...nextProps}>
          {slotKeys.map((index) => (
            <OTPField.Input
              {...inputProps}
              key={index}
              testID={`slot-${index}`}
              ref={(host) => {
                const previous = hosts[index];
                if (previous) mockEditorFocus.delete(findNodeHandle(previous)!);
                hosts[index] = host;
                if (!host) return;
                const requestFocus = () => {
                  pendingFocus = index;
                };
                mockEditorFocus.set(findNodeHandle(host)!, requestFocus);
                // The RN preset supplies inert focus methods and omits setSelection. Model
                // those commands at the host boundary, then deliver focus events via RN Testing Library.
                Object.defineProperties(host, {
                  focus: {
                    configurable: true,
                    value: requestFocus,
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

  async function deliverFocus(index: number, name: "focus" | "blur") {
    const input = slot(index);
    const event = {
      nativeEvent: { target: hosts[index] },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    if (input.props.editable === false) {
      // RNTL filters focus events on non-editable TextInput hosts.
      await act(() => (name === "focus" ? input.props.onFocus : input.props.onBlur)(event));
    } else {
      await fireEvent(input, name, event);
    }
  }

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
      if (previous !== undefined && hosts[previous]) {
        await deliverFocus(previous, "blur");
      }
      await deliverFocus(next, "focus");
    }
  }

  async function focus(index: number) {
    hosts[index]?.focus();
    await settleFocus();
  }

  return {
    ...field,
    slot,
    values: () => screen.getAllByTestId(/^slot-/).map((input) => input.props.value),
    focus,
    async blur() {
      if (focused === undefined) throw new Error("OTP has no focused slot");
      const previous = focused;
      focused = undefined;
      await deliverFocus(previous, "blur");
    },
    expectFocus(index: number) {
      expect(hosts[index]?.isFocused()).toBe(true);
      expect(hosts.filter((host) => host?.isFocused())).toHaveLength(1);
    },
    expectFocusOutside() {
      expect(hosts.some((host) => host?.isFocused())).toBe(false);
    },
    selection: (index: number) => selections[index],
    host: (index: number) => hosts[index]!,
    settleFocus,
    async update(props: Partial<OTPField.Root.Props>, keys = slotKeys) {
      slotKeys = keys;
      await field.rerender(element(props));
      await settleFocus();
    },
    async change(index: number, text: string) {
      await fireEvent(slot(index), "change", { nativeEvent: { text, eventCount: 1 } });
      await settleFocus();
    },
    async deliverLockedChange(index: number, text: string) {
      const input = slot(index);
      expect(input).toHaveProp("editable", false);
      await act(() => input.props.onChange({ nativeEvent: { text, eventCount: 1 } }));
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
      const input = slot(index);
      const event = keyEvent(key);
      if (input.props.editable === false) {
        await act(() => input.props.onKeyPress(event));
      } else {
        await fireEvent(input, "keyPress", event);
      }
      await settleFocus();
      return event;
    },
    async type(index: number, text: string) {
      await user.type(slot(index), text, { skipPress: true, skipBlur: true });
      await settleFocus();
    },
    async paste(index: number, text: string) {
      await focus(index);
      const focusedTag = findNodeHandle(hosts[index])!;
      const scope = screen.getByTestId(`keys-${focusedTag}`, { includeHiddenElements: true });
      expect(scope).toHaveProp("otpPaste", true);
      await fireEvent(scope, "otpPaste", { nativeEvent: { focusedTag, text } });
      await settleFocus();
    },
  };
}

const modifierKeys = [
  ["Ctrl", { ctrlKey: true }],
  ["Cmd", { metaKey: true }],
] as const;

describe("<OTPField.Input />", () => {
  it("respects the composing flag on a delivered native Backspace", async () => {
    const onValueChange = jest.fn();
    const otp = await renderOTP({
      validationType: "alphanumeric",
      defaultValue: "12",
      onValueChange,
    });
    await otp.focus(2);

    const backspace = async (isComposing: boolean) => {
      const nativeEvent: KeyDownEvent["nativeEvent"] = {
        key: "Backspace",
        code: "Backspace",
        isComposing,
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
      };
      const event = { ...keyEvent(nativeEvent.key), nativeEvent };
      await fireEvent(otp.slot(2), "keyDown", event);
      await otp.settleFocus();
      return event;
    };

    // RN KeyDownEvent can represent the command's ownership. RN TextInputChangeEvent
    // cannot represent the original marked "a" or the empty composition end.
    const composing = await backspace(true);
    expect(composing.defaultPrevented).toBe(false);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(otp.values()).toEqual(["1", "2", "", "", "", ""]);
    otp.expectFocus(2);

    const ordinary = await backspace(false);
    expect(ordinary.defaultPrevented).toBe(true);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({ reason: "keyboard" }),
    );
    expect(otp.values()).toEqual(["1", "", "", "", "", ""]);
    otp.expectFocus(1);
  });

  it("reports rejected characters in an ordinary native text change", async () => {
    const onValueChange = jest.fn();
    const onValueInvalid = jest.fn();
    const otp = await renderOTP({ onValueChange, onValueInvalid });
    await otp.focus(0);
    expect(onValueInvalid).not.toHaveBeenCalled();
    await otp.change(0, "1a");
    expect(onValueInvalid).toHaveBeenCalledTimes(1);
    expect(onValueInvalid).toHaveBeenCalledWith(
      "1a",
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      "1",
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(otp.values()).toEqual(["1", "", "", "", "", ""]);
    otp.expectFocus(1);
  });

  it.each([{ prop: "disabled" }, { prop: "readOnly" }] as const)(
    "ignores a final native text change after the field becomes $prop",
    async ({ prop }) => {
      const onValueChange = jest.fn();
      const otp = await renderOTP({ validationType: "alphanumeric", onValueChange });
      await otp.focus(0);
      await otp.update({ [prop]: true });
      await otp.deliverLockedChange(0, "abc");
      expect(onValueChange).not.toHaveBeenCalled();
      expect(otp.values()).toEqual(["", "", "", "", "", ""]);
    },
  );

  it("selects the slot value on mousedown", async () => {
    const otp = await renderOTP({ defaultValue: "1" });
    expect(otp.selection(0)).toBeUndefined();
    await fireEvent(otp.slot(0), "pressIn", { nativeEvent: {} });
    expect(otp.selection(0)).toEqual({ start: 0, end: 1 });
  });

  it("allows a composed mousedown handler to prevent focus", async () => {
    const onValueChange = jest.fn();
    let cancel = true;
    const onPressIn = jest.fn((event: { preventDefault(): void }) => {
      if (cancel) event.preventDefault();
    });
    const otp = await renderOTP({
      defaultValue: "1",
      slotKeys: [0, 1, 2],
      onValueChange,
      inputProps: { onPressIn },
    });
    await otp.focus(0);
    const press = () => {
      const event = {
        nativeEvent: { locationX: 10, locationY: 10 },
        defaultPrevented: false,
        preventDefault(this: { defaultPrevented: boolean }) {
          this.defaultPrevented = true;
        },
      };
      // Settle only focus commands issued by OTPField. TextInput's OS focus
      // policy is outside this injected press-in notification.
      return fireEvent(otp.slot(2), "pressIn", event).then(async () => {
        await otp.settleFocus();
        expect(onPressIn.mock.lastCall?.[0]).toBe(event);
        expect(event.defaultPrevented).toBe(cancel);
      });
    };
    await press();
    otp.expectFocus(0);
    expect(otp.values()).toEqual(["1", "", ""]);
    expect(onValueChange).not.toHaveBeenCalled();
    cancel = false;
    await press();
    otp.expectFocus(1);
    expect(onPressIn).toHaveBeenCalledTimes(2);
  });

  it("ignores only the release focus of a vetoed press", async () => {
    let cancel = true;
    const otp = await renderOTP({
      defaultValue: "1",
      slotKeys: [0, 1],
      inputProps: {
        onPressIn: (event: { preventDefault(): void }) => {
          if (cancel) event.preventDefault();
        },
      },
    });
    const tag = findNodeHandle(otp.host(1))!;
    expect(screen.getByTestId(`keys-${tag}`, { includeHiddenElements: true })).toHaveProp(
      "deferReleaseFocus",
      true,
    );
    await otp.focus(0);
    // TextInput's press handler calls the public onPress and then focus() in the same task.
    const release = async (identifier: number | undefined) => {
      await act(() => {
        otp.slot(1).props.onPress({ nativeEvent: { identifier }, preventDefault() {} });
        otp.host(1).focus();
      });
      await otp.settleFocus();
    };
    const pressIn = async () => {
      await fireEvent(otp.slot(1), "pressIn", {
        nativeEvent: { identifier: 3 },
        defaultPrevented: false,
        preventDefault(this: { defaultPrevented: boolean }) {
          this.defaultPrevented = true;
        },
      });
      await otp.settleFocus();
    };
    await pressIn();
    await release(3);
    otp.expectFocus(0);
    // A later focus request, and an accepted press, still reach the editor.
    await otp.focus(1);
    otp.expectFocus(1);
    await otp.focus(0);
    cancel = false;
    await pressIn();
    await release(3);
    otp.expectFocus(1);
  });

  it("leaves Android release focus alone without a consumer press-in handler", async () => {
    const otp = await renderOTP({ slotKeys: [0] });
    const tag = findNodeHandle(otp.host(0))!;
    expect(screen.getByTestId(`keys-${tag}`, { includeHiddenElements: true })).not.toHaveProp(
      "deferReleaseFocus",
    );
  });

  it("allows a composed focus handler to prevent internal focus state", async () => {
    const onFocus = jest.fn((event: { preventDefault(): void }) => event.preventDefault());
    const otp = await renderOTP({ slotKeys: [0], inputProps: { onFocus } });
    await otp.focus(0);
    otp.expectFocus(0);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("otp")).not.toHaveProp("data-focused");
  });

  it("allows a composed blur handler to preserve internal focus state", async () => {
    const onBlur = jest.fn((event: { preventDefault(): void }) => event.preventDefault());
    const otp = await renderOTP({
      slotKeys: [0],
      inputProps: { onBlur },
      wrap: (child) => (
        <>
          {child}
          <Button testID="outside">Outside</Button>
        </>
      ),
    });
    await otp.focus(0);
    expect(screen.getByTestId("otp")).toHaveProp("data-focused", "");
    await otp.blur();
    await fireEvent(screen.getByTestId("outside"), "focus", { nativeEvent: {} });
    expect(onBlur).toHaveBeenCalledTimes(1);
    otp.expectFocusOutside();
    expect(screen.getByTestId("otp")).toHaveProp("data-focused", "");
  });

  it("keeps arrow and home/end navigation working in readonly mode", async () => {
    const otp = await renderOTP({ defaultValue: "1234", readOnly: true });
    await otp.focus(1);
    for (const [from, key, to] of [
      [1, "ArrowRight", 2],
      [2, "Home", 0],
      [0, "End", 4],
      [4, "ArrowUp", 0],
      [0, "ArrowDown", 4],
    ] as const) {
      expect((await otp.softKey(from, key)).defaultPrevented).toBe(true);
      otp.expectFocus(to);
    }
    expect(otp.values()).toEqual(["1", "2", "3", "4", "", ""]);
  });

  it("blocks Delete and Backspace from changing the value in readonly mode", async () => {
    const onValueChange = jest.fn();
    const otp = await renderOTP({ defaultValue: "1234", readOnly: true, onValueChange });
    await otp.focus(1);
    for (const key of ["Delete", "Backspace"]) {
      await otp.softKey(1, key);
      expect(otp.values()).toEqual(["1", "2", "3", "4", "", ""]);
      otp.expectFocus(1);
    }
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("blocks paste from changing the value in readonly mode", async () => {
    const onValueChange = jest.fn();
    const otp = await renderOTP({ defaultValue: "1234", readOnly: true, onValueChange });
    await otp.focus(1);
    await otp.deliverLockedChange(1, "99");
    expect(otp.values()).toEqual(["1", "2", "3", "4", "", ""]);
    expect(onValueChange).not.toHaveBeenCalled();
    otp.expectFocus(1);
  });

  it("applies the Field label to every slot", async () => {
    const otp = await renderOTP({
      wrap: (child) => (
        <Field.Root>
          <Field.Label testID="label">Verification code</Field.Label>
          <Field.Description testID="description">Enter the code.</Field.Description>
          {child}
        </Field.Root>
      ),
    });
    const label = screen.getByTestId("label");
    const description = screen.getByTestId("description");
    for (let index = 0; index < 6; index += 1) {
      expect(otp.slot(index)).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
      expect(otp.slot(index)).not.toHaveProp("aria-describedby", description.props.nativeID);
    }
  });

  it("allows tabbing out of the field from the active slot", async () => {
    const onFocus = jest.fn();
    const otp = await renderOTP({
      wrap: (child) => (
        <>
          {child}
          <Button testID="next" onFocus={onFocus}>
            Next
          </Button>
        </>
      ),
    });
    await otp.focus(0);
    await otp.change(0, "1");
    otp.expectFocus(1);
    expect((await otp.softKey(1, "Tab")).defaultPrevented).toBe(false);
    await otp.blur();
    await fireEvent(screen.getByTestId("next"), "focus", { nativeEvent: {} });
    otp.expectFocusOutside();
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("otp")).not.toHaveProp("data-focused");
  });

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

describe("<OTPField.Input /> Android", () => {
  it("commits each change during an IME composition", async () => {
    const onValueChange = jest.fn();
    const otp = await renderOTP({
      slotKeys: [0, 1, 2],
      validationType: "alphanumeric",
      onValueChange,
    });
    await otp.focus(0);
    await otp.change(0, "a");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      "a",
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(otp.values()).toEqual(["a", "", ""]);
    otp.expectFocus(1);
  });
});

describe("otp utils", () => {
  const { normalizeOTPValue, removeOTPCharacter } = jest.requireActual<{
    normalizeOTPValue: (
      value: string,
      length: number,
      validationType: NonNullable<OTPField.Root.Props["validationType"]>,
      normalizeValue?: OTPField.Root.Props["normalizeValue"],
    ) => string;
    removeOTPCharacter: (value: string, index: number) => string;
  }>(join(dirname(require.resolve("@rnbase-ui/react/otp-field")), "../../otp-field/utils/otp.js"));

  it("applies custom normalization after built-in validation", async () => {
    const normalizeValue = jest.fn((value: string) => value.toUpperCase());
    expect(normalizeOTPValue("ab-12 cd!", 6, "alphanumeric", normalizeValue)).toBe("AB12CD");
    expect(normalizeValue.mock.calls).toEqual([["ab12cd"]]);

    const otp = await renderOTP({ validationType: "alphanumeric", normalizeValue });
    normalizeValue.mockClear();
    await otp.change(0, "ab-12 cd!");
    expect(otp.values().join("")).toBe("AB12CD");
    expect(normalizeValue).toHaveBeenCalledWith("ab12cd");
    expect(normalizeValue.mock.calls.every(([value]) => /^[A-Za-z0-9]*$/.test(value))).toBe(true);
  });

  it("returns an empty string for negative lengths", async () => {
    expect(normalizeOTPValue("1234", -1, "none")).toBe("");
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await render(
        <OTPField.Root
          length={-1}
          value="1234"
          validationType="none"
          render={(props, state) => (
            <View {...props}>
              <Text testID="value">{JSON.stringify(state.value)}</Text>
            </View>
          )}
        />,
      );
      expect(screen.getByTestId("value")).toHaveTextContent('""');
    } finally {
      warn.mockRestore();
    }
  });

  it("leaves the value unchanged when removing an out-of-bounds index", async () => {
    expect(removeOTPCharacter("1234", 10)).toBe("1234");
    const onValueChange = jest.fn();
    const otp = await renderOTP({
      slotKeys: Array.from({ length: 11 }, (_, index) => index),
      value: "12345678901",
      onValueChange,
    });
    await otp.focus(10);
    otp.expectFocus(10);
    await otp.update({ value: "1234" });
    otp.expectFocus(4);
    expect(otp.slot(10)).toHaveProp("value", "");

    // Model Delete arriving on the previously focused host after the controlled update.
    expect((await otp.softKey(10, "Delete")).defaultPrevented).toBe(true);
    expect(otp.values()).toEqual(["1", "2", "3", "4", "", "", "", "", "", "", ""]);
    expect(onValueChange).not.toHaveBeenCalled();
    otp.expectFocus(4);
  });
});

describe("<OTPField.Root />", () => {
  describe("value handling", () => {
    describe("prop: onValueInvalid", () => {
      async function expectIngress(
        raw: string,
        expected: string,
        normalizeValue?: (value: string) => string,
      ) {
        const sequence: string[] = [];
        const onValueInvalid = jest.fn(() => sequence.push("invalid"));
        const onValueChange = jest.fn(() => sequence.push("change"));
        const otp = await renderOTP({
          validationType: "numeric",
          normalizeValue,
          onValueInvalid,
          onValueChange,
        });
        await otp.paste(0, raw);
        expect(otp.values().join("")).toBe(expected);
        expect(sequence).toEqual(["invalid", "change"]);
        expect(onValueInvalid).toHaveBeenCalledWith(
          raw,
          expect.objectContaining({ reason: "input-paste" }),
        );
        expect(onValueChange).toHaveBeenCalledWith(
          expected,
          expect.objectContaining({ reason: "input-paste" }),
        );
      }

      it("fires `input-paste` when pasted text is normalized before the OTP value updates", () =>
        expectIngress("12a34", "1234"));

      it("fires `input-paste` when custom normalization removes characters after built-in validation", () =>
        expectIngress("1209", "120", (value) => value.replace(/[^0-3]/g, "")));
    });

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
      it("fires `input-paste` when pasting completes the OTP", async () => {
        const onValueComplete = jest.fn();
        const otp = await renderOTP({ onValueComplete });
        await otp.paste(0, "123456");
        expect(otp.values().join("")).toBe("123456");
        expect(onValueComplete.mock.calls).toEqual([
          ["123456", expect.objectContaining({ reason: "input-paste" })],
        ]);
      });

      it("fires `input-paste` when a complete paste replaces a complete OTP", async () => {
        const onValueChange = jest.fn();
        const onValueComplete = jest.fn();
        const otp = await renderOTP({ onValueChange, onValueComplete });
        for (const value of ["123456", "654321", "654321"]) {
          await otp.paste(0, value);
          expect(otp.values().join("")).toBe(value);
        }
        expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(["123456", "654321"]);
        expect(onValueComplete.mock.calls).toEqual([
          ["123456", expect.objectContaining({ reason: "input-paste" })],
          ["654321", expect.objectContaining({ reason: "input-paste" })],
          ["654321", expect.objectContaining({ reason: "input-paste" })],
        ]);
      });

      it("fires `input-paste` when pasting into a middle slot completes the OTP", async () => {
        const onValueComplete = jest.fn();
        const otp = await renderOTP({ defaultValue: "12", onValueComplete });
        await otp.focus(2);
        await otp.paste(2, "3456");
        expect(otp.values().join("")).toBe("123456");
        expect(onValueComplete.mock.calls).toEqual([
          ["123456", expect.objectContaining({ reason: "input-paste" })],
        ]);
      });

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
          expect.objectContaining({ reason: "input-paste", isCanceled: true }),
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
          expect.objectContaining({ reason: "input-paste" }),
        );
      });
    });

    describe("external value changes", () => {
      it("keeps focus on the tab stop when leading slots unmount as the value is cleared", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
        try {
          const otp = await renderOTP({ value: "123456" });
          await otp.focus(5);
          otp.expectFocus(5);
          await otp.update({ value: "" }, [3, 4, 5]);
          expect(otp.values()).toEqual(["", "", ""]);
          otp.expectFocus(3);
        } finally {
          warn.mockRestore();
        }
      });

      it("accepts typing and Backspace after a controlled clear while focused", async () => {
        jest.useFakeTimers();
        try {
          function Controlled({ children }: { children: React.ReactElement<OTPField.Root.Props> }) {
            const [value, setValue] = React.useState("");
            return React.cloneElement(children, {
              value,
              onValueChange: setValue,
              onValueComplete: () => setTimeout(() => setValue(""), 300),
            });
          }
          const otp = await renderOTP({ wrap: (child) => <Controlled>{child}</Controlled> });
          await otp.focus(0);
          await otp.change(0, "111111");
          otp.expectFocus(5);
          await act(() => jest.advanceTimersByTime(300));
          await otp.settleFocus();
          expect(otp.values().join("")).toBe("");
          otp.expectFocus(0);
          await otp.change(0, "9");
          otp.expectFocus(1);
          await otp.change(1, "8");
          expect(otp.values().join("")).toBe("98");
          otp.expectFocus(2);
          await otp.key(2, "Backspace");
          otp.expectFocus(1);
          await otp.key(1, "Backspace");
          expect(otp.values().join("")).toBe("");
          otp.expectFocus(0);
        } finally {
          jest.useRealTimers();
        }
      });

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
    it("associates Field.Label with the first slot", async () => {
      const otp = await renderOTP({
        wrap: (child) => (
          <Field.Root>
            <Field.Label testID="label">Verification code</Field.Label>
            {child}
          </Field.Root>
        ),
      });
      const label = screen.getByTestId("label");
      expect(otp.slot(0)).toHaveProp("accessibilityLabelledBy", [label.props.nativeID]);
      expect(otp.slot(0)).toHaveAccessibleName("Verification code");
      await fireEvent.press(label);
      await otp.settleFocus();
      otp.expectFocus(0);
    });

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

  describe("prop: readOnly", () => {
    it("tracks focus state when a readonly slot receives focus", async () => {
      const otp = await renderOTP({ readOnly: true });
      expect(otp.slot(0)).toHaveProp("editable", false);
      await otp.focus(0);
      expect(screen.getByTestId("otp")).toHaveProp("data-focused", "");
      await otp.blur();
      expect(screen.getByTestId("otp")).not.toHaveProp("data-focused");
    });
  });

  describe("Form", () => {
    it("accepts valid hidden-input autofill and moves focus to the first slot when autofill is cleared", async () => {
      const onValueChange = jest.fn();
      const onValueInvalid = jest.fn();
      const otp = await renderOTP({ name: "otp", onValueChange, onValueInvalid });
      await otp.change(0, "123456");
      expect(otp.values().join("")).toBe("123456");
      otp.expectFocus(5);
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(["123456"]);
      expect(onValueInvalid).not.toHaveBeenCalled();
    });

    async function observeReplacement(
      text: string,
      expected: string,
      props: Partial<OTPField.Root.Props> = {},
    ) {
      const callbacks: string[] = [];
      const onValueInvalid = jest.fn(() => callbacks.push("invalid"));
      const onValueChange = jest.fn(() => callbacks.push("change"));
      const onValueComplete = jest.fn(() => callbacks.push("complete"));
      const otp = await renderOTP({
        name: "otp",
        ...props,
        onValueInvalid,
        onValueChange,
        onValueComplete,
      });
      await otp.change(0, text);
      expect(otp.values()).toEqual(expected.split(""));
      otp.expectFocus(5);
      expect(callbacks).toEqual(["invalid", "change", "complete"]);
      for (const [callback, value] of [
        [onValueInvalid, text],
        [onValueChange, expected],
        [onValueComplete, expected],
      ] as const) {
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith(
          value,
          expect.objectContaining({ reason: "input-change" }),
        );
      }
    }

    it("handles password manager autofill through the hidden input", () =>
      observeReplacement("12a34b56", "123456"));

    it("composes validation and custom normalization during hidden input autofill", () =>
      observeReplacement("ab-12 cd!", "AB12CD", {
        validationType: "alphanumeric",
        normalizeValue: (value) => value.toUpperCase(),
      }));

    const lockStates = [{ lockState: "readOnly" }, { lockState: "disabled" }] as const;
    async function observeLockedReplacement(
      lockState: (typeof lockStates)[number]["lockState"],
      inside: boolean,
    ) {
      const onValueChange = jest.fn();
      const onValueInvalid = jest.fn();
      const onValueComplete = jest.fn();
      const otp = await renderOTP({
        name: inside ? undefined : "otp",
        readOnly: lockState === "readOnly",
        disabled: lockState === "disabled",
        onValueChange,
        onValueInvalid,
        onValueComplete,
        wrap: (child) =>
          !inside ? (
            child
          ) : (
            <Form errors={{ otp: "test" }}>
              <Field.Root name="otp">
                {child}
                <Field.Error testID="error" />
              </Field.Root>
            </Form>
          ),
      });
      const invalid = inside && lockState === "readOnly" ? true : undefined;
      const states = () => otp.values().map((_, index) => otp.slot(index).props["aria-invalid"]);
      expect(states()).toEqual(Array(6).fill(invalid));
      if (inside) expect(screen.getByTestId("error")).toHaveTextContent("test");
      await otp.deliverLockedChange(0, "12a34b56");
      expect(otp.values()).toEqual(["", "", "", "", "", ""]);
      expect(states()).toEqual(Array(6).fill(invalid));
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueInvalid).not.toHaveBeenCalled();
      expect(onValueComplete).not.toHaveBeenCalled();
      if (inside) expect(screen.getByTestId("error")).toHaveTextContent("test");
    }

    it.each(lockStates)(
      "ignores hidden-input autofill when $lockState inside Field",
      ({ lockState }) => observeLockedReplacement(lockState, true),
    );

    it.each(lockStates)(
      "ignores hidden-input autofill when $lockState outside Field",
      ({ lockState }) => observeLockedReplacement(lockState, false),
    );
  });

  describe("[data-focused] without a blur event", () => {
    it("is kept when a previously focused slot unmounts after focus moves to a sibling", async () => {
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      try {
        const otp = await renderOTP({
          slotKeys: [0, 1, 2],
          defaultValue: "1",
          wrap: (child) => <Field.Root testID="field">{child}</Field.Root>,
        });
        await otp.focus(0);
        await otp.focus(1);
        otp.expectFocus(1);
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
        expect(screen.getByTestId("otp")).toHaveProp("data-focused", "");
        await otp.update({}, [1, 2]);
        expect(screen.queryByTestId("slot-0")).toBeNull();
        otp.expectFocus(1);
        expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
        expect(screen.getByTestId("otp")).toHaveProp("data-focused", "");
      } finally {
        warn.mockRestore();
      }
    });
  });
});
