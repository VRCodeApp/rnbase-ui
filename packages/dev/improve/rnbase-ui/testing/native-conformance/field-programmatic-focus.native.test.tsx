import { Field } from "@rnbase-ui/react/field";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { createRef, type ComponentRef } from "react";
import type { TextInput } from "react-native";
import { setMountedEditorText } from "#combobox-native-text-command";

jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
  dispatchCommand: jest.fn(),
}));
const { dispatchCommand } = require("react-native/Libraries/ReactNative/RendererProxy") as {
  dispatchCommand: jest.Mock;
};

async function focusAfterWriting(text: string) {
  const editor = createRef<ComponentRef<typeof TextInput>>();
  const changes = jest.fn();
  await render(
    <Field.Root testID="field">
      <Field.Control ref={editor} testID="input" defaultValue="foo" onValueChange={changes} />
    </Field.Root>,
  );
  const input = screen.getByTestId("input");
  const instance = editor.current!;
  const host = instance.getNativeRef();
  expect(host).toBeTruthy();
  expect(input).toHaveProp("text", "foo");
  dispatchCommand.mockClear();
  await act(() => setMountedEditorText(instance, 0, text));
  const writes = () =>
    dispatchCommand.mock.calls.filter(([, command]) => command === "setTextAndSelection");
  expect(writes()).toHaveLength(1);
  expect(writes()[0]![0] === host).toBe(true);
  expect(writes()[0]![2]).toEqual([0, text, text.length, text.length]);

  await fireEvent(input, "focus", { nativeEvent: { target: host } });
  expect(screen.getByTestId("field")).toHaveProp("data-focused", "");
  expect(editor.current === instance).toBe(true);
  expect(editor.current?.getNativeRef() === host).toBe(true);
  expect(writes()).toHaveLength(1);
  expect(changes).not.toHaveBeenCalled();
}

describe("<Field.Root />", () => {
  describe("defaultValue behavior", () => {
    it("should not reset to defaultValue when input value is programmatically changed and then focused", async () => {
      await focusAfterWriting("");
    });
    it("should not reset to defaultValue when input value is programmatically changed to non-empty value and then focused", async () => {
      await focusAfterWriting("abc");
    });
  });
});
