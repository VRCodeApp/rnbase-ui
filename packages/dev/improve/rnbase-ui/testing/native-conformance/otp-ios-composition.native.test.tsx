import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { findNodeHandle, NativeModules, TextInput } from "react-native";
import { OTPField } from "@rnbase-ui/react/otp-field";

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const module = { watch: jest.fn(() => true), unwatch: jest.fn(), takePhase: jest.fn() };
  const tags = new WeakMap<object, number>();
  let nextTag = 0;
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "ios" };
      if (property === "NativeModules")
        return { ...native.NativeModules, RnbaseOtpMarkedText: module };
      if (property === "findNodeHandle")
        return (host: object | null) => {
          if (!host) return null;
          if ("focusInner" in host) throw new Error("Argument appears to not be a ReactComponent");
          if (!tags.has(host)) tags.set(host, ++nextTag);
          return tags.get(host);
        };
      return Reflect.get(target, property, receiver);
    },
  });
});

const bridge = NativeModules.RnbaseOtpMarkedText as {
  watch: jest.Mock<boolean, [number]>;
  unwatch: jest.Mock<void, [number]>;
  takePhase: jest.Mock<"marked" | "finish" | null, [number, number]>;
};

async function mount(inputProps?: OTPField.Input.Props) {
  const onChange = jest.fn();
  let host: React.ComponentRef<typeof TextInput> | null = null;
  const tree = (readOnly = false) => (
    <OTPField.Root
      length={3}
      validationType="alphanumeric"
      readOnly={readOnly}
      onValueChange={onChange}
    >
      <OTPField.Input
        {...inputProps}
        testID="first"
        ref={(value) => {
          host = value;
        }}
      />
      <OTPField.Input testID="second" />
      <OTPField.Input testID="third" />
    </OTPField.Root>
  );
  const field = await render(tree());
  const tag = findNodeHandle(host)!;
  expect(bridge.watch).toHaveBeenCalledWith(tag);
  let count = 0;
  async function edit(text: string, phase: "marked" | "finish" | null) {
    bridge.takePhase.mockReturnValueOnce(phase);
    const event = {
      nativeEvent: { text, target: tag, eventCount: ++count },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    await fireEvent(screen.getByTestId("first"), "change", event);
    expect(bridge.takePhase).toHaveBeenLastCalledWith(tag, count);
  }
  const values = () => ["first", "second", "third"].map((id) => screen.getByTestId(id).props.value);
  return {
    tag,
    edit,
    onChange,
    values,
    rerender: (readOnly: boolean) => field.rerender(tree(readOnly)),
    unmount: () => field.unmount(),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
});

it("accepts ordinary edits through a custom iOS input with an imperative ref", async () => {
  const onChange = jest.fn();
  type Editor = React.ComponentRef<typeof TextInput>;
  const CustomInput = React.forwardRef<Editor, React.ComponentPropsWithoutRef<typeof TextInput>>(
    (props, ref) => {
      const inner = React.useRef<Editor>(null);
      React.useImperativeHandle(ref, () => {
        const focusInner = () => inner.current?.focus();
        return { focus: focusInner, focusInner } as unknown as Editor;
      }, []);
      return <TextInput {...props} ref={inner} />;
    },
  );
  await render(
    <OTPField.Root length={1} onValueChange={onChange}>
      <OTPField.Input testID="custom" render={(props) => <CustomInput {...props} />} />
    </OTPField.Root>,
  );
  expect(bridge.watch).not.toHaveBeenCalled();
  await fireEvent(screen.getByTestId("custom"), "change", {
    nativeEvent: { target: 1, text: "7", eventCount: 1 },
  });
  expect(onChange.mock.calls.map(([value]) => value)).toEqual(["7"]);
  expect(screen.getByTestId("custom").props.value).toBe("7");
});

it("buffers iOS marked changes until the stock editor unmarks the same text", async () => {
  const field = await mount();
  await field.edit("d", "marked");
  await field.edit("dd", "marked");
  expect(field.values()).toEqual(["dd", "", ""]);
  expect(field.onChange).not.toHaveBeenCalled();
  await field.rerender(false);
  expect(bridge.unwatch).not.toHaveBeenCalledWith(field.tag);
  await field.edit("dd", "finish");
  expect(field.values()).toEqual(["d", "d", ""]);
  expect(field.onChange.mock.calls.map(([value]) => value)).toEqual(["dd"]);
  await field.unmount();
  expect(bridge.unwatch).toHaveBeenCalledWith(field.tag);
});

it("discards an iOS finish after a read-only transition and accepts the next ordinary edit", async () => {
  const field = await mount();
  await field.edit("ab", "marked");
  await field.rerender(true);
  await field.rerender(false);
  await field.edit("ab", "finish");
  expect(field.values()).toEqual(["", "", ""]);
  expect(field.onChange).not.toHaveBeenCalled();
  await field.edit("z", null);
  expect(field.onChange.mock.calls.map(([value]) => value)).toEqual(["z"]);
});

it("preserves a vetoed marked edit and accepts a different committed replacement", async () => {
  let veto = true;
  const field = await mount({
    onChange(event) {
      if (veto) event.preventDefault();
    },
  });
  await field.edit("a", "marked");
  veto = false;
  await field.edit("a", "finish");
  expect(field.onChange).not.toHaveBeenCalled();
  veto = true;
  await field.edit("a", "marked");
  veto = false;
  await field.edit("b", "finish");
  expect(field.onChange.mock.calls.map(([value]) => value)).toEqual(["b"]);
});

it("keeps UIKit touches off an unfocused iOS slot that has a press-in handler", async () => {
  await mount({ onPressIn: (event) => event.preventDefault() });
  const pointerEvents = (id: string) => screen.getByTestId(id).props.pointerEvents;
  // UIKit would focus a hit text field before the handler could veto the press.
  expect(pointerEvents("first")).toBe("box-only");
  expect(pointerEvents("second")).toBeUndefined();
  await fireEvent(screen.getByTestId("first"), "focus", { nativeEvent: {} });
  // A focused editor keeps UIKit's caret and edit menu.
  expect(pointerEvents("first")).toBeUndefined();
});

it("keeps a consumer's pointerEvents on an iOS slot with a press-in handler", async () => {
  await mount({ onPressIn: () => {}, pointerEvents: "none" } as OTPField.Input.Props);
  expect(screen.getByTestId("first").props.pointerEvents).toBe("none");
});
