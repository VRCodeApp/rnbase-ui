import * as React from "react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { findNodeHandle, TextInput } from "react-native";
import { OTPField } from "@rnbase-ui/react/otp-field";

// Substitute only the Android view-manager transport. Keep the native OTP package and TextInputs.
jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const tags = new WeakMap<object, number>();
  let nextTag = 0;
  const manager = "RnbaseHardwareKeyScope";
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "android" };
      if (property === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (name: string) =>
            name === manager || native.UIManager.hasViewManagerConfig(name),
          getViewManagerConfig: (name: string) =>
            name === manager
              ? { NativeProps: { textInputMode: "String", otpComposition: "boolean" } }
              : native.UIManager.getViewManagerConfig(name),
        };
      }
      if (property === "requireNativeComponent") {
        return (name: string) =>
          name === manager
            ? (props: { inputTag: number }) =>
                react.createElement(native.View, {
                  ...props,
                  testID: `otp-scope-${props.inputTag}`,
                })
            : native.requireNativeComponent(name);
      }
      if (property === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          if (!tags.has(host)) tags.set(host, ++nextTag);
          return tags.get(host);
        };
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

type RootProps = Omit<OTPField.Root.Props, "length">;
type Input = React.ComponentRef<typeof TextInput>;
type Phase = "start" | "finish" | "cancel";
const inputRegistry: { focusInput(host: Input): void } =
  require("react-native/Libraries/Components/TextInput/TextInputState").default;

async function renderField(props: RootProps = {}, inputProps?: OTPField.Input.Props) {
  const hosts: (Input | null)[] = [];
  const slots = [0, 1, 2, 3, 4, 5];
  let count = 0;
  const node = (index: number) => screen.getByTestId(`slot-${index}`);
  const element = (next?: Partial<RootProps>) => (
    <OTPField.Root length={6} validationType="alphanumeric" {...props} {...next}>
      {slots.map((index) => (
        <OTPField.Input
          {...inputProps}
          key={index}
          testID={`slot-${index}`}
          ref={(host) => {
            hosts[index] = host;
            if (host) {
              // Accept the component's focus command at the RN renderer host boundary.
              Object.defineProperty(host, "focus", {
                configurable: true,
                value: () => inputRegistry.focusInput(host),
              });
            }
          }}
        />
      ))}
    </OTPField.Root>
  );
  const field = await render(element());

  const host = (index: number) => hosts[index]!;
  const nativeTag = (index: number) => findNodeHandle(host(index))!;
  const scope = (index: number) =>
    screen.getByTestId(`otp-scope-${nativeTag(index)}`, {
      includeHiddenElements: true,
    });
  return {
    host,
    node,
    scope,
    values: () => slots.map((index) => node(index).props.value),
    focus: (index: number) =>
      act(() => {
        host(index).focus();
      }),
    rerender: (next: Partial<RootProps>) => field.rerender(element(next)),
    change: (index: number, text: string) =>
      fireEvent(node(index), "change", {
        nativeEvent: { text, target: nativeTag(index), eventCount: ++count },
      }),
    phase: (index: number, phase: Phase, text = "") =>
      fireEvent(scope(index), "otpComposition", {
        nativeEvent: { phase, text, focusedTag: nativeTag(index) },
      }),
  };
}

async function deliverEditorEvent(
  field: Awaited<ReturnType<typeof renderField>>,
  slot: number,
  event: string,
) {
  const separator = event.indexOf(":");
  const kind = event.slice(0, separator);
  const text = event.slice(separator + 1);
  switch (kind) {
    case "start":
    case "finish":
      return field.phase(slot, kind, text);
    case "key":
      return fireEvent(field.node(slot), "keyPress", { nativeEvent: { key: text } });
    case "change":
      return field.change(slot, text);
    default:
      throw new Error("Unknown OTP input event " + event);
  }
}

describe("<OTPField.Input />", () => {
  it("ignores keyboard commands while a composition is buffered", async () => {
    const onValueChange = jest.fn();
    const field = await renderField({ defaultValue: "12", onValueChange });
    await field.focus(2);
    const third = field.host(2);
    const capture =
      process.env.RNBASE_OTP_EMPTY_CAPTURE ??
      join(__dirname, "android-focus-scope/otp-empty-composition.json");
    const events: string[] = JSON.parse(readFileSync(capture, "utf8"));

    // Replay the native editor through completion, then deliver a separate ordinary Backspace.
    expect(events.slice(0, 3)).toEqual(["start:", "change:a", "key:a"]);
    expect(events.slice(3, -1).sort()).toEqual(["change:", "finish:", "key:Backspace"]);
    expect(events.at(-1)).toBe("key:Backspace");
    for (const event of events.slice(0, -1)) {
      await deliverEditorEvent(field, 2, event);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(TextInput.State.currentlyFocusedInput() === third).toBe(true);
      if (event === "change:a" || event === "key:a") {
        expect(field.values()).toEqual(["1", "2", "a", "", "", ""]);
      }
    }
    expect(field.values()).toEqual(["1", "2", "", "", "", ""]);
    await fireEvent(field.node(2), "keyPress", { nativeEvent: { key: "Backspace" } });
    expect(onValueChange.mock.calls.map(([v, detail]) => [v, detail.reason])).toEqual([
      ["1", "keyboard"],
    ]);
    expect(field.values()).toEqual(["1", "", "", "", "", ""]);
    expect(TextInput.State.currentlyFocusedInput() === field.host(1)).toBe(true);
  });

  it("reports characters rejected from a committed IME composition", async () => {
    const onValueInvalid = jest.fn();
    const onValueChange = jest.fn();
    const field = await renderField({ validationType: "numeric", onValueInvalid, onValueChange });
    await field.focus(0);
    await field.phase(0, "start");
    await field.change(0, "1a");
    expect(field.values()).toEqual(["1a", "", "", "", "", ""]);
    expect(onValueInvalid).not.toHaveBeenCalled();
    expect(onValueChange).not.toHaveBeenCalled();
    await field.phase(0, "finish", "1a");
    expect(onValueInvalid.mock.calls).toEqual([
      ["1a", expect.objectContaining({ reason: "input-change" })],
    ]);
    expect(onValueChange.mock.calls).toEqual([
      ["1", expect.objectContaining({ reason: "input-change" })],
    ]);
    expect(field.values()).toEqual(["1", "", "", "", "", ""]);
    expect(TextInput.State.currentlyFocusedInput() === field.host(1)).toBe(true);
  });

  it("commits an IME composition once on compositionend instead of per intermediate change", async () => {
    const onValueChange = jest.fn();
    const field = await renderField({ onValueChange });
    const editor = field.host(0);
    await field.focus(0);
    await field.phase(0, "start");
    for (const text of ["d", "dd", "ddd"]) {
      await field.change(0, text);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(field.values()).toEqual([text, "", "", "", "", ""]);
      expect(field.host(0) === editor).toBe(true);
      expect(TextInput.State.currentlyFocusedInput() === editor).toBe(true);
    }
    expect(field.scope(0)).toHaveProp("otpComposition", true);
    await field.phase(0, "finish", "ddd");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenLastCalledWith(
      "ddd",
      expect.objectContaining({ reason: "input-change" }),
    );
    expect(field.values()).toEqual(["d", "d", "d", "", "", ""]);
    expect(TextInput.State.currentlyFocusedInput() === field.host(3)).toBe(true);
    await field.phase(0, "finish", "ddd");
    expect(onValueChange).toHaveBeenCalledTimes(1);
  });

  it.each([{ prop: "disabled" }, { prop: "readOnly" }] as const)(
    "does not commit a composition that ends after the field becomes $prop",
    async ({ prop }) => {
      const onValueChange = jest.fn();
      const field = await renderField({ onValueChange });
      await field.focus(0);
      const editor = field.host(0);
      const finish = field.scope(0).props.onOtpComposition;
      await field.phase(0, "start");
      await field.change(0, "abc");
      expect(field.values()).toEqual(["abc", "", "", "", "", ""]);
      expect(onValueChange).not.toHaveBeenCalled();
      await field.rerender({ [prop]: true });
      expect(field.scope(0)).not.toHaveProp("otpComposition");
      await act(() =>
        finish({
          nativeEvent: { phase: "finish", text: "abc", focusedTag: findNodeHandle(editor) },
        }),
      );
      expect(field.host(0) === editor).toBe(true);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(field.values()).toEqual(["", "", "", "", "", ""]);
    },
  );
});

describe("native OTP composition bridge", () => {
  it("deletes the preceding digit on the first Backspace after a keyless replacement", async () => {
    const onValueChange = jest.fn();
    const field = await renderField({ defaultValue: "12", onValueChange });
    await field.focus(2);
    const capture =
      process.env.RNBASE_OTP_REPLACE_CAPTURE ??
      join(__dirname, "android-focus-scope/otp-replace-composition.json");
    const events: string[] = JSON.parse(readFileSync(capture, "utf8"));
    expect(events.slice(-2)).toEqual(["finish:", "key:Backspace"]);
    for (const event of events.slice(0, -1)) {
      await deliverEditorEvent(field, 2, event);
    }
    expect(field.values()).toEqual(["1", "2", "", "", "", ""]);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(TextInput.State.currentlyFocusedInput() === field.host(2)).toBe(true);

    await deliverEditorEvent(field, 2, events.at(-1)!);
    expect(onValueChange.mock.calls.map(([value, details]) => [value, details.reason])).toEqual([
      ["1", "keyboard"],
    ]);
    expect(field.values()).toEqual(["1", "", "", "", "", ""]);
    expect(TextInput.State.currentlyFocusedInput() === field.host(1)).toBe(true);
  });

  it("keeps unmarked typing, paste, and deletion immediate", async () => {
    const onValueChange = jest.fn();
    const field = await renderField({ onValueChange });
    await field.focus(0);
    expect(field.scope(0)).toHaveProp("importantForAccessibility", "no-hide-descendants");
    expect(field.node(0)).not.toHaveProp("editable", false);
    await field.change(0, "a");
    expect(field.values()).toEqual(["a", "", "", "", "", ""]);
    expect(TextInput.State.currentlyFocusedInput() === field.host(1)).toBe(true);
    await userEvent.setup().paste(field.node(1), "bc");
    expect(field.values()).toEqual(["a", "b", "c", "", "", ""]);
    await field.focus(2);
    await field.change(2, "");
    expect(field.values()).toEqual(["a", "b", "", "", "", ""]);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual(["a", "abc", "ab"]);
  });

  it("preserves a canceled final OTP request and editor focus", async () => {
    const onValueChange = jest.fn<
      ReturnType<NonNullable<RootProps["onValueChange"]>>,
      Parameters<NonNullable<RootProps["onValueChange"]>>
    >((_, details) => details.cancel());
    const field = await renderField({ onValueChange });
    await field.focus(0);
    await field.phase(0, "start");
    await field.change(0, "dd");
    await field.phase(0, "finish", "dd");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(field.values()).toEqual(["", "", "", "", "", ""]);
    expect(TextInput.State.currentlyFocusedInput() === field.host(0)).toBe(true);
  });

  it("discards a composition whose final text change was prevented", async () => {
    const onValueChange = jest.fn();
    const field = await renderField(
      { onValueChange },
      {
        onChange(event) {
          event.preventDefault();
        },
      },
    );
    await field.focus(0);
    await field.phase(0, "start");
    const edit = {
      nativeEvent: { text: "ddd", eventCount: 1 },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    await fireEvent(field.node(0), "change", edit);
    await field.phase(0, "finish", "ddd");
    expect(onValueChange).not.toHaveBeenCalled();
    expect(field.values()).toEqual(["", "", "", "", "", ""]);
    expect(TextInput.State.currentlyFocusedInput() === field.host(0)).toBe(true);
  });
});
