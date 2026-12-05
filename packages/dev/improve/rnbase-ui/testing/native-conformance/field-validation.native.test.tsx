import { dirname, join } from "node:path";
import * as React from "react";
import { TextInput, View } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { CheckboxGroup } from "@rnbase-ui/react/checkbox-group";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Select } from "@rnbase-ui/react/select";

async function change(id: string, text: string) {
  await fireEvent(screen.getByTestId(id), "change", { nativeEvent: { text, eventCount: 1 } });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function controlRef() {
  const focus = jest.fn();
  return {
    focus,
    ref: (node: React.ComponentRef<typeof Field.Control> | null) => {
      if (node) jest.spyOn(node, "focus").mockImplementation(focus);
    },
  };
}

function expectLabelledControl(id: string, labelId: string) {
  const control = screen.getByTestId("control");
  expect(control).toHaveProp("nativeID", id);
  expect(control).toHaveProp("accessibilityLabelledBy", [labelId]);
  expect(control).toHaveProp("accessibilityLabel", "Label");
}

describe("<Field.Root />", () => {
  it("updates label association when replacing one control with another", async () => {
    const first = controlRef();
    const second = controlRef();
    function App() {
      const [swapped, setSwapped] = React.useState(false);
      return (
        <>
          <Field.Root>
            <Field.Label id="label" testID="label">
              Label
            </Field.Label>
            {swapped ? (
              <Field.Control key="b" id="control-b" testID="control" ref={second.ref} />
            ) : (
              <Field.Control key="a" id="control-a" testID="control" ref={first.ref} />
            )}
          </Field.Root>
          <Button onClick={() => setSwapped(true)}>Toggle</Button>
        </>
      );
    }
    await render(<App />);
    expectLabelledControl("control-a", "label");
    await fireEvent.press(screen.getByTestId("label"));
    expect(first.focus).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByText("Toggle"));
    expectLabelledControl("control-b", "label");
    await fireEvent.press(screen.getByTestId("label"));
    expect(first.focus).toHaveBeenCalledTimes(1);
    expect(second.focus).toHaveBeenCalledTimes(1);
  });

  async function verifyControlIdChange(remount: boolean, nextId?: string) {
    const first = controlRef();
    const second = remount ? controlRef() : first;

    function App({ replace = false }: { replace?: boolean }) {
      const [changed, setChanged] = React.useState(false);
      const swapped = remount ? replace : changed;
      return (
        <>
          <Field.Root>
            <Field.Label id="label" testID="label">
              Label
            </Field.Label>
            <Field.Control
              key={swapped && remount ? "b" : "a"}
              id={swapped ? nextId : "control-a"}
              testID="control"
              ref={swapped ? second.ref : first.ref}
            />
          </Field.Root>
          {!remount && (
            <Button onClick={() => setChanged(true)}>{nextId ? "Change" : "Clear"}</Button>
          )}
        </>
      );
    }

    const { rerender } = await render(<App />);
    expectLabelledControl("control-a", "label");
    await fireEvent.press(screen.getByTestId("label"));
    expect(first.focus).toHaveBeenCalledTimes(1);

    if (remount) {
      await rerender(<App replace />);
    } else {
      await fireEvent.press(screen.getByText(nextId ? "Change" : "Clear"));
    }
    const id = screen.getByTestId("control").props.nativeID;
    expect(id).toEqual(nextId ?? expect.any(String));
    expect(id).not.toBe("");
    expect(id).not.toBe("control-a");
    expectLabelledControl(id, "label");
    await fireEvent.press(screen.getByTestId("label"));
    expect(first.focus).toHaveBeenCalledTimes(remount ? 1 : 2);
    expect(second.focus).toHaveBeenCalledTimes(remount ? 1 : 2);
  }

  it("drops a stale explicit id when an id-less control replaces the control that owned it", () =>
    verifyControlIdChange(true));

  it("falls back to a generated id when the control id is removed", () =>
    verifyControlIdChange(false));

  it("updates label associations when the control id changes", () =>
    verifyControlIdChange(false, "control-b"));

  it("re-associates the label when a CheckboxGroup is replaced by another control", async () => {
    const input = controlRef();
    function App({ multi }: { multi?: boolean }) {
      return (
        <Field.Root>
          <Field.Label id="label" testID="label">
            Label
          </Field.Label>
          {multi ? (
            <CheckboxGroup allValues={["a"]} testID="group" onValueChange={onValueChange}>
              <Checkbox.Root value="a" />
            </CheckboxGroup>
          ) : (
            <Field.Control testID="control" ref={input.ref} />
          )}
        </Field.Root>
      );
    }
    const onValueChange = jest.fn();
    const { rerender } = await render(<App multi />);
    expect(screen.getByTestId("group")).toHaveProp("accessibilityLabelledBy", ["label"]);
    await fireEvent.press(screen.getByTestId("label"));
    expect(onValueChange).not.toHaveBeenCalled();

    await rerender(<App />);
    expectLabelledControl(screen.getByTestId("control").props.nativeID, "label");
    await fireEvent.press(screen.getByTestId("label"));
    expect(input.focus).toHaveBeenCalledTimes(1);
  });

  async function verifyHiddenSelectLabel(nativeLabel: boolean) {
    const error = jest.spyOn(console, "error");
    function App() {
      const [hidden, setHidden] = React.useState(false);
      return (
        <React.StrictMode>
          <Field.Root>
            <Field.Label nativeLabel={nativeLabel} id="label">
              Label
            </Field.Label>
            <React.Activity mode={hidden ? "hidden" : "visible"}>
              <Select.Root id={nativeLabel ? "select" : undefined}>
                <Select.Trigger testID="trigger">
                  <Select.Value placeholder="Select a model" />
                </Select.Trigger>
              </Select.Root>
            </React.Activity>
          </Field.Root>
          <Checkbox.Root checked={hidden} onCheckedChange={setHidden} />
        </React.StrictMode>
      );
    }
    await render(<App />);
    const toggle = screen.getByRole("checkbox");
    const first = screen.getByTestId("trigger");
    expect(first).toHaveProp("accessibilityLabelledBy", ["label"]);
    const id = first.props.nativeID;
    await fireEvent.press(toggle);
    const hidden = screen.getByTestId("trigger", { includeHiddenElements: true });
    expect(hidden).toHaveProp("nativeID", id);
    expect(hidden).toHaveProp("accessibilityLabelledBy", ["label"]);
    await fireEvent.press(toggle);
    expect(screen.getByTestId("trigger")).toHaveProp("nativeID", id);
    expect(screen.getByTestId("trigger")).toHaveProp("accessibilityLabelledBy", ["label"]);
    expect(error).not.toHaveBeenCalled();
  }

  it("preserves label association without looping when a control is unmounted and remounted", async () => {
    await verifyHiddenSelectLabel(true);
  });

  it("preserves a non-native label association when a control is unmounted and remounted", async () => {
    await verifyHiddenSelectLabel(false);
  });

  it("keeps an explicit control id while the subtree is hidden", async () => {
    function App() {
      const [hidden, setHidden] = React.useState(false);
      return (
        <>
          <Field.Root>
            <Field.Label id="label">Email</Field.Label>
            <React.Activity mode={hidden ? "hidden" : "visible"}>
              <Field.Control id="email" testID="control" />
            </React.Activity>
          </Field.Root>
          <Button onClick={() => setHidden(true)}>hide</Button>
        </>
      );
    }
    await render(<App />);
    expect(screen.getByTestId("control")).toHaveProp("nativeID", "email");
    expect(screen.getByTestId("control")).toHaveProp("accessibilityLabelledBy", ["label"]);
    await fireEvent.press(screen.getByText("hide"));
    const control = screen.getByTestId("control", { includeHiddenElements: true });
    expect(control).toHaveProp("nativeID", "email");
    expect(control).toHaveProp("accessibilityLabelledBy", ["label"]);
  });

  it("keeps the group label suppressed while its subtree is hidden", async () => {
    const onValueChange = jest.fn();
    function App() {
      const [hidden, setHidden] = React.useState(false);
      return (
        <>
          <Field.Root>
            <Field.Label id="label" testID="label">
              Apples
            </Field.Label>
            <React.Activity mode={hidden ? "hidden" : "visible"}>
              <CheckboxGroup
                allValues={["fuji", "gala"]}
                defaultValue={[]}
                testID="group"
                onValueChange={onValueChange}
              >
                <Checkbox.Root parent />
                <Checkbox.Root value="fuji" />
                <Checkbox.Root value="gala" />
              </CheckboxGroup>
            </React.Activity>
          </Field.Root>
          <Button onClick={() => setHidden(true)}>hide</Button>
        </>
      );
    }
    await render(<App />);
    expect(screen.getByTestId("group")).toHaveProp("accessibilityLabelledBy", ["label"]);
    await fireEvent.press(screen.getByTestId("label"));
    await fireEvent.press(screen.getByText("hide"));
    expect(screen.getByTestId("group", { includeHiddenElements: true })).toHaveProp(
      "accessibilityLabelledBy",
      ["label"],
    );
    await fireEvent.press(screen.getByTestId("label"));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  describe("prop: validationMode", () => {
    describe("onBlur", () => {
      it("does not publish errors while `valueMissing` is suppressed", async () => {
        let latestValidity: Field.Validity.State | undefined;
        await render(
          <Field.Root validationMode="onBlur">
            <Field.Control testID="control" required />
            <Field.Validity>
              {(validity) => {
                latestValidity = validity;
                return null;
              }}
            </Field.Validity>
          </Field.Root>,
        );
        await fireEvent(screen.getByTestId("control"), "focus");
        await fireEvent(screen.getByTestId("control"), "blur");
        expect(latestValidity?.validity.valid).toBe(true);
        expect(latestValidity?.errors).toEqual([]);
        expect(latestValidity?.error).toBe("");
      });
    });
  });

  describe("prop: validate", () => {
    it("publishes an imperative mount validation before any control registers", async () => {
      function Example() {
        const actions = React.useRef<Field.Root.Actions>(null);
        React.useLayoutEffect(() => actions.current?.validate(), []);
        return (
          <Field.Root actionsRef={actions} validate={() => "Mount-time error"}>
            <Field.Error testID="error" />
          </Field.Root>
        );
      }
      await render(<Example />);
      expect(screen.getByTestId("error")).toHaveTextContent("Mount-time error");
    });

    describe("async validation pending state", () => {
      it("retires a stale native error to neutral once the constraint passes again", async () => {
        const onSubmit = jest.fn((event: React.FormEvent) => event.preventDefault());
        const readValidity = jest.fn((_state: Field.Validity.State) => null);
        const requests: ReturnType<typeof deferred<string | null>>[] = [];
        const validate = jest.fn(() => {
          const request = deferred<string | null>();
          requests.push(request);
          return request.promise;
        });
        await render(
          <Form onSubmit={onSubmit}>
            <Field.Root testID="root" name="email" validationMode="onChange" validate={validate}>
              <Field.Control testID="control" type="email" />
              <Field.Error testID="error" />
              <Field.Validity>{readValidity}</Field.Validity>
            </Field.Root>
            <Button type="submit">submit</Button>
          </Form>,
        );
        await change("control", "nope");
        await act(async () => requests.at(-1)?.resolve(null));
        expect(screen.getByTestId("root")).toHaveProp("data-invalid", "");

        expect(readValidity.mock.lastCall?.[0].validity.typeMismatch).toBe(true);

        await change("control", "name@example.com");
        expect(readValidity.mock.lastCall?.[0].validity.typeMismatch).toBe(false);
        expect(screen.getByTestId("root")).not.toHaveProp("data-invalid");
        expect(screen.getByTestId("root")).not.toHaveProp("data-valid");
        expect(screen.queryByTestId("error")).toBeNull();
        await fireEvent.press(screen.getByText("submit"));
        expect(onSubmit).toHaveBeenCalledTimes(1);

        await act(async () => requests.at(-1)?.resolve(null));
        expect(screen.getByTestId("root")).toHaveProp("data-valid", "");
      });

      it("reads the current native constraint when asynchronous validation settles", async () => {
        const request = deferred<null>();
        const validate = jest.fn(() => request.promise);
        function App({ pattern }: { pattern?: string }) {
          return (
            <Field.Root testID="root" validationMode="onChange" validate={validate}>
              <Field.Control testID="control" pattern={pattern} />
              <Field.Error testID="error" />
            </Field.Root>
          );
        }
        const { rerender } = await render(<App pattern="[a-z]+" />);
        await change("control", "12");
        expect(screen.getByTestId("root")).toHaveProp("data-invalid", "");
        expect(screen.getByTestId("error")).toBeOnTheScreen();

        await rerender(<App pattern="[0-9]+" />);
        expect(validate).toHaveBeenCalledTimes(1);
        await act(async () => request.resolve(null));
        expect(screen.getByTestId("root")).toHaveProp("data-valid", "");
        expect(screen.queryByTestId("error")).toBeNull();
      });
    });
  });

  describe("prop: validateDebounceTime", () => {
    it("keeps the published error when async validation rejects", async () => {
      const onSubmit = jest.fn((event: React.FormEvent) => event.preventDefault());
      type Commit = (value: unknown) => Promise<void>;
      const { useFieldRootContext } = jest.requireActual<{
        useFieldRootContext: () => { validation: { commit: Commit } };
      }>(
        join(
          dirname(require.resolve("@rnbase-ui/react/field")),
          "../../internals/field-root-context/FieldRootContext.js",
        ),
      );
      const commit = React.createRef<Commit>();
      function ReadCommit() {
        const { validation } = useFieldRootContext();
        React.useImperativeHandle(commit, () => validation.commit, [validation.commit]);
        return null;
      }

      const validate = jest.fn<Promise<string>, []>().mockResolvedValue("Username is taken");
      validate.mockImplementationOnce(() => Promise.resolve("Username is taken"));
      validate.mockRejectedValueOnce(new Error("network"));
      const actions = React.createRef<Field.Root.Actions>();

      await render(
        <Form onSubmit={onSubmit}>
          <Field.Root
            name="username"
            validationMode="onBlur"
            validate={validate}
            actionsRef={actions}
          >
            <Field.Control testID="control" />
            <Field.Error testID="error" />
            <ReadCommit />
          </Field.Root>
          <Button type="submit">submit</Button>
        </Form>,
      );
      const control = screen.getByTestId("control");
      await fireEvent(control, "focus");
      await change("control", "taken");
      await fireEvent(control, "blur");
      expect(screen.getByTestId("error")).toHaveTextContent("Username is taken");

      await act(async () => {
        await expect(commit.current?.("taken")).rejects.toThrow("network");
      });
      expect(validate).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("error")).toHaveTextContent("Username is taken");
      expect(control).toHaveProp("aria-invalid", true);
      await fireEvent.press(screen.getByText("submit"));
      expect(onSubmit).not.toHaveBeenCalled();

      // The public void action can also start a validation whose promise rejects later.
      const failed = deferred<string>();
      const previousCalls = validate.mock.calls.length;
      validate.mockImplementationOnce(() => failed.promise);
      await act(async () => {
        actions.current?.validate();
      });
      expect(validate).toHaveBeenCalledTimes(previousCalls + 1);
      await act(async () => failed.reject(new Error("network")));
      expect(screen.getByTestId("error")).toHaveTextContent("Username is taken");
      expect(control).toHaveProp("aria-invalid", true);

      await fireEvent.press(screen.getByText("submit"));
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  describe("custom validity ownership", () => {
    it("clears the message it set itself", async () => {
      const message = "custom error\r\nmore";
      await render(
        <Field.Root
          validationMode="onChange"
          validate={(value) => (value === "bad" ? message : null)}
        >
          <Field.Control testID="control" />
          <Field.Error testID="error" />
        </Field.Root>,
      );
      const control = screen.getByTestId("control");
      await change("control", "bad");
      expect(control).toHaveProp("aria-invalid", true);
      expect(screen.getByTestId("error")).toHaveTextContent(/custom error\s+more/);

      await change("control", "good");
      expect(control).not.toHaveProp("aria-invalid");
      expect(screen.queryByTestId("error")).toBeNull();
    });

    it("does not adopt a native message as the message it displaced", async () => {
      const readValidity = jest.fn((_state: Field.Validity.State) => null);
      await render(
        <Field.Root
          validationMode="onChange"
          validate={(value) => (value === "bad" ? "custom error" : null)}
        >
          <Field.Control testID="control" type="email" />
          <Field.Validity>{readValidity}</Field.Validity>
        </Field.Root>,
      );

      await change("control", "bad");
      expect(readValidity.mock.lastCall?.[0]).toMatchObject({
        validity: { customError: true, typeMismatch: true, valid: false },
        error: "custom error",
        errors: ["custom error"],
      });

      await change("control", "a@b.co");
      expect(readValidity.mock.lastCall?.[0]).toMatchObject({
        validity: { customError: false, typeMismatch: false, valid: true },
        error: "",
        errors: [],
      });
    });

    it("clears its own message on an input that became disabled", async () => {
      function App() {
        const actions = React.useRef<Field.Root.Actions>(null);
        const [disabled, setDisabled] = React.useState(false);
        const [failing, setFailing] = React.useState(true);
        return (
          <>
            <Field.Root actionsRef={actions} validate={() => (failing ? "custom error" : null)}>
              <Field.Control testID="control" disabled={disabled} />
              <Field.Error testID="error" />
            </Field.Root>
            <Button onClick={() => actions.current?.validate()}>validate</Button>
            <Button onClick={() => setDisabled((prev) => !prev)}>toggle disabled</Button>
            <Button onClick={() => setFailing(false)}>pass</Button>
          </>
        );
      }
      await render(<App />);
      await fireEvent.press(screen.getByText("validate"));
      expect(screen.getByTestId("error")).toHaveTextContent("custom error");
      expect(screen.getByTestId("control")).toHaveProp("aria-invalid", true);

      await fireEvent.press(screen.getByText("toggle disabled"));
      await fireEvent.press(screen.getByText("pass"));
      await fireEvent.press(screen.getByText("validate"));
      await fireEvent.press(screen.getByText("toggle disabled"));
      expect(screen.getByTestId("control")).not.toHaveProp("aria-invalid");
      expect(screen.queryByTestId("error")).toBeNull();
    });
  });
});

describe("<Field.Error />", () => {
  describe("prop: match", () => {
    function expectList(first: string, second: string) {
      const error = screen.getByTestId("default-error");
      const [list] = error.queryAll((node) => node.props.role === "list");
      expect(list).toBeDefined();
      expect(list.queryAll((node) => node.props.role === "listitem")).toHaveLength(2);
      expect(screen.getByText(first).parent?.parent).toBe(list);
      expect(screen.getByText(second).parent?.parent).toBe(list);
    }

    it("renders Form error arrays as a list", async () => {
      await render(
        <Form errors={{ username: ["Username is reserved", "Username is too short"] }}>
          <Field.Root name="username">
            <Field.Control defaultValue="admin" />
            <Field.Error testID="default-error" />
          </Field.Root>
        </Form>,
      );
      expectList("Username is reserved", "Username is too short");
    });

    it("renders single-item Form error arrays as text", async () => {
      await render(
        <Form errors={{ username: ["Username is reserved"] }}>
          <Field.Root name="username">
            <Field.Control defaultValue="admin" />
            <Field.Error testID="default-error" />
          </Field.Root>
        </Form>,
      );
      const error = screen.getByTestId("default-error");
      expect(error.queryAll((node) => node.props.role === "list")).toHaveLength(0);
      expect(error).toHaveTextContent("Username is reserved");
    });

    it("renders client validation error arrays as a list", async () => {
      await render(
        <Form>
          <Field.Root validate={() => ["First error", "Second error"]}>
            <Field.Control />
            <Field.Error testID="default-error" />
          </Field.Root>
          <Button type="submit">submit</Button>
        </Form>,
      );
      await fireEvent.press(screen.getByText("submit"));
      expectList("First error", "Second error");
    });
  });

  describe("prop: render", () => {
    it("describes the control with the id of the render element", async () => {
      await render(
        <Field.Root invalid>
          <Field.Control testID="control" />
          <Field.Error match render={<View id="custom" />} testID="error">
            Message
          </Field.Error>
        </Field.Root>,
      );
      expect(screen.getByTestId("error")).toHaveTextContent("Message");
      expect(screen.getByTestId("error")).toHaveProp("nativeID", "custom");
      expect(screen.getByTestId("control")).toHaveProp("aria-describedby", "custom");
      expect(screen.getByTestId("control")).toHaveProp("accessibilityHint", "Message");
    });

    it("does not unwrap a pending lazy render element while hidden", async () => {
      const init = jest.fn(() => {
        throw new Promise(() => {});
      });
      const lazyElement = {
        $$typeof: Symbol.for("react.lazy"),
        _payload: null,
        _init: init,
      } as unknown as React.ReactElement;
      await render(
        <React.Suspense fallback={<View testID="fallback" />}>
          <Field.Root>
            <Field.Control testID="control" />
            <Field.Error render={lazyElement} />
          </Field.Root>
        </React.Suspense>,
      );
      expect(init).not.toHaveBeenCalled();
      expect(screen.getByTestId("control")).toBeOnTheScreen();
    });
  });
});

describe("<Field.Control />", () => {
  it("validates comma-separated email addresses only when multiple is enabled", async () => {
    const validList = " jane+home@example.com, user@local ";
    function Emails({ multiple }: { multiple: boolean }) {
      return (
        <Field.Root validationMode="onBlur">
          <Field.Control
            type="email"
            multiple={multiple}
            defaultValue={validList}
            testID="editor"
          />
          <Field.Error match="typeMismatch">Invalid address</Field.Error>
        </Field.Root>
      );
    }
    const view = await render(<Emails multiple={false} />);
    async function blurEditor() {
      const editor = screen.getByTestId("editor");
      await fireEvent(editor, "focus");
      await fireEvent(editor, "blur");
    }
    await blurEditor();
    expect(screen.getByText("Invalid address")).toBeTruthy();

    await view.rerender(<Emails multiple />);
    await blurEditor();
    expect(screen.queryByText("Invalid address")).toBeNull();
    expect(screen.getByTestId("editor")).toHaveDisplayValue(validList);
    await change("editor", "jane@example.com,user@-local");
    await blurEditor();
    expect(screen.getByText("Invalid address")).toBeTruthy();
    await change("editor", "   ");
    await blurEditor();
    expect(screen.queryByText("Invalid address")).toBeNull();
  });

  it("validates once when Enter implicitly submits a form", async () => {
    const validate = jest.fn(() => null);
    const validateSecond = jest.fn(() => null);
    const onSubmit = jest.fn((event: React.FormEvent) => event.preventDefault());
    await render(
      <Form onSubmit={onSubmit}>
        <Field.Root validate={validate}>
          <Field.Control testID="control" defaultValue="a" />
        </Field.Root>
        <Field.Root validate={validateSecond}>
          <Field.Control defaultValue="b" />
        </Field.Root>
        <Button type="submit">submit</Button>
      </Form>,
    );
    const control = screen.getByTestId("control");
    await fireEvent(control, "keyPress", { nativeEvent: { key: "Enter" } });
    expect(validate).not.toHaveBeenCalled();
    expect(validateSecond).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    await fireEvent(control, "submitEditing", {
      nativeEvent: { text: "a" },
      preventDefault: jest.fn(),
    });
    expect(validate).toHaveBeenCalledTimes(1);
    expect(validateSecond).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("validates when Enter does not implicitly submit the form", async () => {
    const validate = jest.fn(() => null);
    const onSubmit = jest.fn();
    await render(
      <Form onSubmit={onSubmit}>
        <Field.Root validate={validate}>
          <Field.Control defaultValue="a" maxLength={1} multiline testID="control" />
        </Field.Root>
        <TextInput />
      </Form>,
    );

    const control = screen.getByTestId("control");
    await fireEvent(control, "focus", { nativeEvent: {} });
    await fireEvent(control, "keyPress", { nativeEvent: { key: "Backspace" } });
    expect(validate).not.toHaveBeenCalled();
    await fireEvent(control, "keyPress", { nativeEvent: { key: "Enter" } });
    await waitFor(() => expect(validate).toHaveBeenCalledTimes(1));
    expect(validate).toHaveBeenCalledWith("a", expect.anything());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("validates the latest value when Enter does not submit the form", async () => {
    const validate = jest.fn((_value: unknown) => null);
    const onSubmit = jest.fn();
    const onKeyDown = jest.fn();

    function App() {
      const [value, setValue] = React.useState("a");
      return (
        <Form
          onKeyDown={(event) => {
            onKeyDown(event.nativeEvent.key, event.nativeEvent);
            setValue("");
          }}
          onSubmit={onSubmit}
        >
          <Field.Root validate={validate}>
            <Field.Control
              value={value}
              onValueChange={setValue}
              maxLength={1}
              multiline
              submitBehavior="newline"
              testID="control"
            />
          </Field.Root>
          <TextInput />
        </Form>
      );
    }

    await render(<App />);
    const control = screen.getByTestId("control");
    expect(control).toHaveDisplayValue("a");
    await fireEvent(control, "focus", { nativeEvent: {} });
    const nativeEvent = { key: "Enter", target: 24, timeStamp: 1 };
    await fireEvent(control, "keyPress", { nativeEvent });

    expect(onKeyDown).toHaveBeenCalledTimes(1);
    expect(onKeyDown.mock.calls[0][0]).toBe("Enter");
    expect(onKeyDown.mock.calls[0][1]).toBe(nativeEvent);
    expect(control).toHaveDisplayValue("");
    await waitFor(() => expect(validate).toHaveBeenCalledTimes(1));
    expect(validate.mock.lastCall?.[0]).toBe("");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("validates when a disabled submit button blocks implicit submission", async () => {
    const validate = jest.fn(() => null);
    const onSubmit = jest.fn();
    await render(
      <Form onSubmit={onSubmit}>
        <Field.Root validate={validate}>
          <Field.Control defaultValue="a" testID="control" />
        </Field.Root>
        <Button type="submit" disabled>
          submit
        </Button>
      </Form>,
    );
    await fireEvent(screen.getByTestId("control"), "submitEditing", { nativeEvent: { text: "a" } });
    await waitFor(() => expect(validate).toHaveBeenCalledTimes(1));
    expect(validate.mock.calls[0]).toEqual(expect.arrayContaining(["a"]));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("respects a canceled default button and activates the replacement submitter once", async () => {
    const onSubmit = jest.fn();
    const validate = jest.fn(() => null);
    const cancel = jest.fn((event: { preventDefault(): void }) => event.preventDefault());
    const next = jest.fn();
    function App({ first }: { first: boolean }) {
      return (
        <Form onSubmit={onSubmit}>
          <Field.Root validate={validate}>
            <Field.Control testID="control" defaultValue="a" />
          </Field.Root>
          {first && (
            <Button type="submit" onClick={cancel}>
              First
            </Button>
          )}
          <Button type="submit" onClick={next}>
            Second
          </Button>
        </Form>
      );
    }
    const view = await render(<App first />);
    const submit = () =>
      fireEvent(screen.getByTestId("control"), "submitEditing", { nativeEvent: { text: "a" } });
    await submit();
    await waitFor(() => expect(validate).toHaveBeenCalledTimes(1));
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(next).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
    await view.rerender(<App first={false} />);
    await submit();
    expect(next).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(validate).toHaveBeenCalledTimes(2);
  });

  it("does not clear errors or validate when change is prevented", async () => {
    const validate = jest.fn();
    const handleValueChange = jest.fn();
    await render(
      <Form errors={{ message: "Server error" }}>
        <Field.Root name="message" validationMode="onChange" validate={validate}>
          <Field.Control testID="control" onValueChange={handleValueChange} />
          <Field.Error />
        </Field.Root>
      </Form>,
    );
    await fireEvent(screen.getByTestId("control"), "change", {
      nativeEvent: { text: "a", eventCount: 1, defaultPrevented: true },
    });
    expect(handleValueChange).toHaveBeenCalledTimes(1);
    expect(validate).not.toHaveBeenCalled();
    expect(screen.getByText("Server error")).toBeOnTheScreen();
  });

  describe("id", () => {
    it("updates the label association when the control is swapped", async () => {
      const first = controlRef();
      const second = controlRef();
      function App() {
        const [key, setKey] = React.useState("a");
        return (
          <>
            <Field.Root>
              <Field.Label id="label" testID="label">
                Label
              </Field.Label>
              <Field.Control
                key={key}
                id={key}
                testID="control"
                ref={key === "a" ? first.ref : second.ref}
              />
            </Field.Root>
            <Button onClick={() => setKey("b")}>swap</Button>
          </>
        );
      }
      await render(<App />);
      expectLabelledControl("a", "label");
      await fireEvent.press(screen.getByTestId("label"));
      expect(first.focus).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByText("swap"));
      expectLabelledControl("b", "label");
      await fireEvent.press(screen.getByTestId("label"));
      expect(first.focus).toHaveBeenCalledTimes(1);
      expect(second.focus).toHaveBeenCalledTimes(1);
    });
  });
});
