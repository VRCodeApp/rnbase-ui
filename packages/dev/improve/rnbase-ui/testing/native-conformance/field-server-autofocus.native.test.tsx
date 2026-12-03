import * as React from "react";
import { renderToString } from "react-dom/server";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Field } from "@rnbase-ui/react/field";
import { TextInput } from "react-native";

jest.unmock("react-native/Libraries/Components/TextInput/TextInput");
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual("react-native/Libraries/ReactNative/RendererProxy"),
  dispatchCommand: jest.fn(),
}));

const { dispatchCommand } = require("react-native/Libraries/ReactNative/RendererProxy") as {
  dispatchCommand: jest.Mock;
};

type Editor = React.ComponentRef<typeof TextInput>;

function expectFieldFocus(focused: boolean) {
  for (const id of ["field", "name", "editor"]) {
    const part = screen.getByTestId(id);
    if (focused) {
      expect(part).toHaveProp("data-focused", "");
    } else {
      expect(part).not.toHaveProp("data-focused");
    }
  }
}

function editorTree(props: React.ComponentPropsWithRef<typeof Field.Control> = {}) {
  return (
    <Field.Root testID="field">
      <Field.Label testID="name">Name</Field.Label>
      <Field.Control testID="editor" {...props} />
    </Field.Root>
  );
}

describe("<Field.Control />", () => {
  it("should sync focused state when autoFocus is used with SSR", async () => {
    const serverRoot = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
    const serverLabel = jest.fn(serverRoot);
    const serverEditor = jest.fn(
      ({ autoFocus, testID }: { autoFocus?: boolean; testID?: string }) => (
        <>
          {testID}:{String(autoFocus)}
        </>
      ),
    );
    const onFocus = jest.fn();
    const ref = React.createRef<Editor>();

    dispatchCommand.mockClear();
    expect(
      renderToString(
        <Field.Root render={serverRoot}>
          <Field.Label render={serverLabel}>Name</Field.Label>
          <Field.Control
            autoFocus
            testID="server-auto"
            ref={ref}
            onFocus={onFocus}
            render={serverEditor}
          />
          <Field.Control autoFocus={false} testID="server-manual" render={serverEditor} />
        </Field.Root>,
      ),
    ).toContain("Name");
    expect(serverEditor.mock.calls.map(([props]) => [props.testID, props.autoFocus])).toEqual([
      ["server-auto", true],
      ["server-manual", false],
    ]);
    expect(serverLabel).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ focused: false }),
    );
    expect(ref.current).toBeNull();
    expect(onFocus).not.toHaveBeenCalled();
    expect(dispatchCommand).not.toHaveBeenCalled();

    // Mount a fresh native tree. The renderer does not execute the Fabric autoFocus prop.
    await render(editorTree({ autoFocus: true, onFocus, ref }));
    const editor = screen.getByTestId("editor");
    const label = screen.getByTestId("name");
    const host = ref.current!.getNativeRef();
    expect(editor).toHaveProp("autoFocus", true);
    expect(editor).toHaveAccessibleName("Name");
    expectFieldFocus(false);
    expect(ref.current?.isFocused()).toBe(false);

    await fireEvent(editor, "focus", { nativeEvent: { target: host } });
    expect(onFocus).toHaveBeenCalledTimes(1);
    expectFieldFocus(true);
    expect(ref.current?.isFocused()).toBe(true);

    await fireEvent(editor, "blur", { nativeEvent: { target: host } });
    expectFieldFocus(false);
    expect(ref.current?.isFocused()).toBe(false);
    expect(screen.getByTestId("editor")).toBe(editor);
    expect(screen.getByTestId("name")).toBe(label);
    expect(ref.current?.getNativeRef()).toBe(host);
  });

  it("syncs an editor already reported focused by TextInput when Field registers it", async () => {
    const onFocus = jest.fn();
    const focusAtRegistration: boolean[] = [];
    const focusAtRef = jest.fn((editor: Editor | null) => {
      if (editor) {
        // The test renderer host has no native focus command. Use the same React Native
        // focus coordinator that a real TextInput host calls from focus().
        TextInput.State.focusTextInput(editor.getNativeRef());
        focusAtRegistration.push(editor.isFocused());
      }
    });

    await render(<React.StrictMode>{editorTree({ ref: focusAtRef, onFocus })}</React.StrictMode>);
    const editor = screen.getByTestId("editor");
    expect(editor.props.autoFocus).toBeFalsy();
    expect(focusAtRegistration).toContain(true);
    expect(onFocus).not.toHaveBeenCalled();
    // The ref command updates TextInputState even when no OS responder runs this command.
    expectFieldFocus(true);
  });

  it("keeps a disabled autofocus editor from publishing focused state", async () => {
    const ref = React.createRef<Editor>();
    await render(editorTree({ ref, autoFocus: true, disabled: true }));
    const editor = screen.getByTestId("editor");
    expect(editor).toHaveProp("editable", false);
    await fireEvent(editor, "focus", { nativeEvent: { target: ref.current!.getNativeRef() } });
    expectFieldFocus(false);
  });

  it("focuses an ordinary editor after its label is pressed and clears on blur", async () => {
    const ref = React.createRef<Editor>();
    await render(editorTree({ ref }));
    const editor = screen.getByTestId("editor");
    const host = ref.current!.getNativeRef();
    expect(editor.props.autoFocus).toBeFalsy();
    expectFieldFocus(false);

    const requestFocus = jest.spyOn(ref.current!, "focus").mockImplementation(() => {});
    await userEvent.setup().press(screen.getByTestId("name"));
    expect(requestFocus).toHaveBeenCalledTimes(1);
    expectFieldFocus(false);
    await fireEvent(editor, "focus", { nativeEvent: { target: host } });
    expectFieldFocus(true);
    await fireEvent(editor, "blur", { nativeEvent: { target: host } });
    expectFieldFocus(false);
  });

  it("keeps the newer focus owner when a previous editor blurs or unmounts", async () => {
    const first = React.createRef<Editor>();
    const second = React.createRef<Editor>();
    function Editors({ showFirst }: { showFirst: boolean }) {
      return (
        <Field.Root testID="field">
          <Field.Label testID="name">Name</Field.Label>
          {showFirst && <Field.Control testID="first" ref={first} />}
          <Field.Control testID="editor" ref={second} />
        </Field.Root>
      );
    }
    const { rerender } = await render(<Editors showFirst />);
    const host = second.current!.getNativeRef();
    const editor = screen.getByTestId("editor");
    const previous = screen.getByTestId("first");
    const previousHost = first.current!.getNativeRef();
    await fireEvent(previous, "focus", { nativeEvent: { target: previousHost } });
    await fireEvent(editor, "focus", { nativeEvent: { target: host } });
    await fireEvent(previous, "blur", { nativeEvent: { target: previousHost } });
    expectFieldFocus(true);
    await rerender(<Editors showFirst={false} />);
    expect(second.current?.getNativeRef()).toBe(host);
    expectFieldFocus(true);
    await fireEvent(editor, "blur", { nativeEvent: { target: host } });
    expectFieldFocus(false);
  });
});
