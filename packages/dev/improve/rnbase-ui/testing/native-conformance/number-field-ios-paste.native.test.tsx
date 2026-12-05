import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { findNodeHandle, TextInput, TurboModuleRegistry } from "react-native";
import { NumberField } from "@rnbase-ui/react/number-field";

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const bridge = { watch: jest.fn(() => true), unwatch: jest.fn(), takePaste: jest.fn() };
  const tags = new WeakMap<object, number>();
  let nextTag = 0;
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "ios" };
      if (property === "TurboModuleRegistry") {
        return {
          ...native.TurboModuleRegistry,
          get: (name: string) =>
            name === "RnbaseNumberFieldPaste" ? bridge : native.TurboModuleRegistry.get(name),
        };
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

const bridge = TurboModuleRegistry.get("RnbaseNumberFieldPaste") as unknown as {
  watch: jest.Mock<boolean, [number]>;
  unwatch: jest.Mock<void, [number]>;
  takePaste: jest.Mock<boolean, [number, number]>;
};

function edit(tag: number, eventCount: number, text: string) {
  return {
    nativeEvent: { target: tag, eventCount, text },
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  bridge.takePaste.mockReset();
});

it("classifies only opted-in edits identified by their own editor tag and event count", async () => {
  const onValueChangeA = jest.fn();
  const onValueChangeB = jest.fn();
  const first = React.createRef<React.ComponentRef<typeof TextInput>>();
  const second = React.createRef<React.ComponentRef<typeof TextInput>>();
  const fields = await render(
    <>
      <NumberField.Root defaultValue={0} locale="en-US" onValueChange={onValueChangeA}>
        <NumberField.Input testID="a" ref={first} classifyNativePaste />
      </NumberField.Root>
      <NumberField.Root defaultValue={0} locale="en-US" onValueChange={onValueChangeB}>
        <NumberField.Input testID="b" ref={second} />
      </NumberField.Root>
    </>,
  );
  const a = findNodeHandle(first.current)!;
  const b = findNodeHandle(second.current)!;
  expect(bridge.watch.mock.calls).toEqual([[a]]);
  bridge.takePaste.mockImplementation((tag, count) => tag === a && count === 2);

  for (const [name, tag] of [
    ["a", a],
    ["b", b],
  ] as const) {
    const input = screen.getByTestId(name);
    await fireEvent(input, "focus", edit(tag, 1, "0"));
    await fireEvent(input, "change", edit(tag, 2, "１２３"));
  }

  expect(bridge.takePaste.mock.calls).toEqual([[a, 2]]);
  expect(onValueChangeA).toHaveBeenLastCalledWith(
    123,
    expect.objectContaining({ reason: "input-paste" }),
  );
  expect(onValueChangeB).toHaveBeenLastCalledWith(
    123,
    expect.objectContaining({ reason: "input-change" }),
  );
  await fields.unmount();
  expect(bridge.unwatch.mock.calls).toEqual([[a]]);
});

it("allows a public veto and accepts the next ordinary edit without a paste commit", async () => {
  const onValueCommitted = jest.fn();
  const onValueChange = jest.fn((_value, details: NumberField.Root.ChangeEventDetails) => {
    if (details.reason === "input-paste") details.cancel();
  });
  const editor = React.createRef<React.ComponentRef<typeof TextInput>>();
  await render(
    <NumberField.Root
      defaultValue={0}
      locale="en-US"
      onValueChange={onValueChange}
      onValueCommitted={onValueCommitted}
    >
      <NumberField.Input testID="number" ref={editor} classifyNativePaste />
    </NumberField.Root>,
  );
  const tag = findNodeHandle(editor.current)!;
  const input = screen.getByTestId("number");
  await fireEvent(input, "focus", edit(tag, 1, "0"));
  bridge.takePaste.mockReturnValueOnce(true);
  await fireEvent(input, "change", edit(tag, 2, "１２３"));
  expect(onValueChange).toHaveBeenLastCalledWith(
    123,
    expect.objectContaining({ reason: "input-paste", isCanceled: true }),
  );
  expect(onValueCommitted).not.toHaveBeenCalled();
  await fireEvent(input, "change", edit(tag, 3, "4"));
  await fireEvent(input, "blur", edit(tag, 3, "4"));
  expect(onValueChange).toHaveBeenLastCalledWith(
    4,
    expect.objectContaining({ reason: "input-change" }),
  );
  expect(onValueCommitted).toHaveBeenCalledTimes(1);
  expect(onValueCommitted).toHaveBeenCalledWith(
    4,
    expect.objectContaining({ reason: "input-blur" }),
  );
});
