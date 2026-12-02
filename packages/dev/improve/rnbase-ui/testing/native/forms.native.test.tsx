import * as React from "react";
import {
  AccessibilityInfo,
  Platform,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
} from "react-native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import {
  Button,
  Checkbox,
  CheckboxGroup,
  Field,
  Fieldset,
  Form,
  Input,
  Radio,
  RadioGroup,
  Switch,
} from "@rnbase-ui/react";
import { cancellablePressEvent } from "#events";

describe("Form and Input on React Native", () => {
  it.each([
    ["Input", Input],
    ["Field.Control", Field.Control],
  ] as const)("%s forwards native presses and composes cancellation", async (_name, Control) => {
    let cancelClick = false;
    const onPress = jest.fn((event: GestureResponderEvent) => {
      if (cancelClick) {
        event.preventDefault();
      }
    });
    const onClick = jest.fn();

    function control(useRender = false, disabled = false) {
      return (
        <Field.Root>
          <Control
            disabled={disabled}
            onPress={onPress}
            onClick={onClick}
            render={useRender ? (props) => <TextInput {...props} /> : undefined}
            testID="press-input"
          />
        </Field.Root>
      );
    }

    const { rerender } = await render(control());
    const input = () => screen.getByTestId("press-input");
    const press = cancellablePressEvent();
    // fireEvent can find a composite ancestor's handler even when the TextInput lost its prop.
    expect(input()).toHaveProp("onPress", expect.any(Function));
    await act(() => input().props.onPress(press));
    expect(onPress).toHaveBeenCalledWith(press);
    expect(onClick).toHaveBeenCalledWith(press);

    await rerender(control(true));
    cancelClick = true;
    await act(() => input().props.onPress(cancellablePressEvent()));
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(onClick).toHaveBeenCalledTimes(1);

    await rerender(control(true, true));
    expect(input()).toHaveProp("editable", false);
    expect(input()).not.toHaveProp("onPress");
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  // FieldControl.test.tsx — field state follows real input focus, changes, and blur.
  it("tracks focused, dirty, filled, and touched states through native text input events", async () => {
    expect(typeof document).toBe("undefined");
    await render(
      <Field.Root testID="field">
        <Input testID="input" />
      </Field.Root>,
    );
    const field = screen.getByTestId("field");
    const input = screen.getByTestId("input");
    expect(field).not.toHaveProp("data-focused");
    expect(field).not.toHaveProp("data-dirty");
    expect(field).not.toHaveProp("data-touched");

    await userEvent.setup().type(input, "a", { skipBlur: true });
    expect(field).toHaveProp("data-focused");
    expect(field).toHaveProp("data-dirty");
    expect(field).toHaveProp("data-filled");
    expect(field).not.toHaveProp("data-touched");

    await fireEvent(input, "blur");
    expect(field).not.toHaveProp("data-focused");
    expect(field).toHaveProp("data-touched");
  });

  it.each([
    ["Field.Control", Field.Control],
    ["Input", Input],
  ] as const)(
    "%s forwards label focus, value cancellation, and validation flags",
    async (_name, Control) => {
      const ref = React.createRef<React.ComponentRef<typeof TextInput>>();
      const onValueChange = jest.fn<void, [string, Field.Control.ChangeEventDetails]>();
      onValueChange.mockImplementation((value, details) => {
        if (value.includes("x")) {
          details.cancel();
        }
      });
      await render(
        <Form>
          <Field.Root validationMode="onBlur">
            <Field.Label>Code</Field.Label>
            <Control
              ref={ref}
              render={(props, state) => <TextInput {...props} editable={!state.disabled} />}
              defaultValue="A"
              minLength={2}
              pattern="[A-Z]+"
              onValueChange={onValueChange}
            />
            <Field.Error match="tooShort">Too short</Field.Error>
            <Field.Error match="patternMismatch">Use uppercase</Field.Error>
          </Field.Root>
        </Form>,
      );
      const focus = jest.spyOn(ref.current!, "focus");
      try {
        const input = screen.getByLabelText("Code");
        const user = userEvent.setup();
        await fireEvent.press(screen.getByText("Code"));
        expect(focus.mock.contexts[0] === ref.current).toBe(true);
        await fireEvent(input, "blur");
        expect(screen.getByText("Too short")).toBeOnTheScreen();
        await user.type(input, "bx");
        expect(onValueChange).toHaveBeenLastCalledWith("Abx", expect.anything());
        expect(input).toHaveDisplayValue("Ab");
        expect(screen.queryByText("Too short")).toBeNull();
        expect(screen.getByText("Use uppercase")).toBeOnTheScreen();
      } finally {
        focus.mockRestore();
      }
    },
  );

  // Form.test.tsx — blocks submission and focuses the first invalid field.
  it("validates fields in registration order and focuses the first invalid control", async () => {
    const onFormSubmit = jest.fn();
    const firstRef = React.createRef<React.ComponentRef<typeof TextInput>>();
    const secondRef = React.createRef<React.ComponentRef<typeof TextInput>>();
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="custom" validate={() => "Custom error"}>
          <Field.Control ref={firstRef} />
          <Field.Error />
        </Field.Root>
        <Field.Root name="required">
          <Field.Control ref={secondRef} required />
          <Field.Error match="valueMissing">Required error</Field.Error>
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    const firstFocus = jest.spyOn(firstRef.current!, "focus");
    firstFocus.mockClear();

    await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));

    expect(screen.getByText("Custom error")).toBeOnTheScreen();
    expect(screen.getByText("Required error")).toBeOnTheScreen();
    expect(firstFocus).toHaveBeenCalledTimes(1);
    expect(firstFocus.mock.contexts).toEqual([firstRef.current]);
    expect(firstFocus.mock.contexts).not.toContain(secondRef.current);
    expect(onFormSubmit).not.toHaveBeenCalled();
    firstFocus.mockRestore();
  });

  it("excludes disabled fieldset fields from validation and submitted values", async () => {
    const onFormSubmit = jest.fn();
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Fieldset.Root disabled>
          <Field.Root name="disabled">
            <Field.Control required testID="disabled" />
            <Field.Error testID="invalid" />
          </Field.Root>
        </Fieldset.Root>
        <Field.Root name="enabled">
          <Input defaultValue="sent" />
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>,
    );

    await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));

    expect(screen.getByTestId("disabled")).toBeDisabled();
    expect(screen.queryByTestId("invalid")).toBeNull();
    expect(onFormSubmit).toHaveBeenCalledWith({ enabled: "sent" }, expect.anything());
  });

  it("routes keyboard submit to the form and revalidates an onBlur cross-field validator", async () => {
    const onFormSubmit = jest.fn();
    const validate = jest.fn((confirmation, values) =>
      confirmation === values.password ? null : "Enter the same password",
    );
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="password">
          <Field.Label>Password</Field.Label>
          <Input defaultValue="old" />
        </Field.Root>
        <Field.Root name="confirmation" validationMode="onBlur" validate={validate}>
          <Field.Label>Confirm</Field.Label>
          <Input defaultValue="old" />
          <Field.Error />
        </Field.Root>
      </Form>,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Password"), "!", { skipBlur: true });
    const confirmation = screen.getByLabelText("Confirm");
    await fireEvent(confirmation, "submitEditing", {
      nativeEvent: { text: "old" },
      preventDefault: jest.fn(),
    });

    expect(validate).toHaveBeenLastCalledWith("old", { password: "old!", confirmation: "old" });
    expect(screen.getByText("Enter the same password")).toBeOnTheScreen();
    expect(onFormSubmit).not.toHaveBeenCalled();

    await user.type(confirmation, "!", { submitEditing: true });
    expect(onFormSubmit).toHaveBeenCalledWith(
      { password: "old!", confirmation: "old!" },
      expect.anything(),
    );
  });

  it("removes unmounted fields from later submissions", async () => {
    const onFormSubmit = jest.fn();
    function Example({ extra }: { extra: boolean }) {
      return (
        <Form onFormSubmit={onFormSubmit}>
          {extra && (
            <Field.Root name="extra">
              <Input defaultValue="extra" />
            </Field.Root>
          )}
          <Field.Root name="stable">
            <Input defaultValue="stable" />
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>
      );
    }
    const { rerender } = await render(<Example extra />);
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: "Submit" }));
    expect(onFormSubmit).toHaveBeenLastCalledWith(
      { extra: "extra", stable: "stable" },
      expect.anything(),
    );

    await rerender(<Example extra={false} />);
    await user.press(screen.getByRole("button", { name: "Submit" }));
    expect(onFormSubmit).toHaveBeenLastCalledWith({ stable: "stable" }, expect.anything());
  });

  it("submits to a form identified by an external button", async () => {
    const onFormSubmit = jest.fn();
    await render(
      <View>
        <Form id="settings" onFormSubmit={onFormSubmit}>
          <Field.Root name="email">
            <Input defaultValue="a@example.com" />
          </Field.Root>
        </Form>
        <Button type="submit" form="settings">
          Save
        </Button>
      </View>,
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Save" }));
    expect(onFormSubmit).toHaveBeenCalledTimes(1);
    expect(onFormSubmit).toHaveBeenCalledWith({ email: "a@example.com" }, expect.anything());
  });

  it("updates invalid focus to follow keyed native host order", async () => {
    type InputHost = React.ComponentRef<typeof TextInput>;
    const refs = { a: React.createRef<InputHost>(), b: React.createRef<InputHost>() };
    let order: Array<keyof typeof refs> = ["a", "b"];
    const form = () => (
      <Form>
        {order.map((key) => (
          <Field.Root key={key} name={key}>
            <Input ref={refs[key]} required />
          </Field.Root>
        ))}
        <Button type="submit">Submit</Button>
      </Form>
    );
    const { rerender } = await render(form());
    const hosts = { a: refs.a.current!, b: refs.b.current! };
    for (const key of order) {
      Object.defineProperty(hosts[key], "compareDocumentPosition", {
        configurable: true,
        value: (other: InputHost) => (other === hosts[key] ? 0 : order[0] === key ? 4 : 2),
      });
    }
    const focus = jest.spyOn(hosts.a, "focus");
    focus.mockClear();
    try {
      const submit = screen.getByRole("button", { name: "Submit" });
      await userEvent.setup().press(submit);
      expect(focus).toHaveBeenCalledTimes(1);
      expect(focus.mock.contexts[0] === hosts.a).toBe(true);
      focus.mockClear();
      order = ["b", "a"];
      await rerender(form());
      expect(refs.a.current).toBe(hosts.a);
      expect(refs.b.current).toBe(hosts.b);
      await userEvent.setup().press(submit);
      expect(focus).toHaveBeenCalledTimes(1);
      expect(focus.mock.contexts[0] === hosts.b).toBe(true);
    } finally {
      focus.mockRestore();
    }
  });

  it("moves explicit field ownership by form ID and removes stale registrations", async () => {
    const submitA = jest.fn();
    const submitB = jest.fn();
    const validate = jest.fn((value, values) => (value === values.expected ? null : "Must match"));
    const example = (target: string, secondId?: string, show = true) => (
      <View>
        <Form id="a" onFormSubmit={submitA}>
          <Input name="expected" defaultValue="alpha" />
          {show && (
            <Field.Root name="outside" validate={validate}>
              <Field.Control form={target} defaultValue="beta" testID="outside" />
              <Field.Error />
            </Field.Root>
          )}
        </Form>
        {secondId && (
          <Form id={secondId} onFormSubmit={submitB}>
            <Input name="expected" defaultValue="beta" />
          </Form>
        )}
        <Button type="submit" form="a">
          A
        </Button>
        <Button type="submit" form={target}>
          Target
        </Button>
      </View>
    );
    const { rerender } = await render(example("b"));
    const user = userEvent.setup();
    const a = screen.getByRole("button", { name: "A" });
    const target = screen.getByRole("button", { name: "Target" });
    await user.press(a);
    await user.press(target);
    expect(submitA).toHaveBeenLastCalledWith({ expected: "alpha" }, expect.anything());
    expect(submitB).not.toHaveBeenCalled();
    expect(validate).not.toHaveBeenCalled();

    await rerender(example("b", "b"));
    await fireEvent(screen.getByTestId("outside"), "submitEditing", {
      nativeEvent: { text: "beta" },
      preventDefault: jest.fn(),
    });
    expect(submitB).toHaveBeenLastCalledWith(
      { expected: "beta", outside: "beta" },
      expect.anything(),
    );
    expect(validate).toHaveBeenLastCalledWith("beta", { expected: "beta", outside: "beta" });

    await rerender(example("a", "b"));
    await user.press(a);
    expect(screen.getByText("Must match")).toBeOnTheScreen();
    expect(submitA).toHaveBeenCalledTimes(1);
    await rerender(example("b", "renamed"));
    await user.press(a);
    await user.press(target);
    expect(submitA).toHaveBeenCalledTimes(2);
    expect(submitB).toHaveBeenCalledTimes(1);

    await rerender(example("renamed", "renamed", false));
    await user.press(target);
    expect(submitB).toHaveBeenLastCalledWith({ expected: "beta" }, expect.anything());
    expect(submitB).toHaveBeenCalledTimes(2);
  });

  it("scopes matching form IDs to the control's native surface", async () => {
    type Host = React.ComponentRef<typeof View>;
    const leftSurface = {};
    const rightSurface = {};
    function attachTo(surface: object) {
      return (host: Host | null) => {
        if (host) {
          Object.defineProperty(host, "getRootNode", {
            configurable: true,
            value: () => surface,
          });
        }
      };
    }
    const left = jest.fn();
    const right = jest.fn();
    const refs = {
      left: attachTo(leftSurface),
      right: attachTo(rightSurface),
    };
    function Example({ showLeft }: { showLeft: boolean }) {
      return (
        <View>
          {showLeft && <Form id="settings" ref={refs.left} onFormSubmit={left} />}
          <Form id="settings" ref={refs.right} onFormSubmit={right} />
          <Input form="settings" name="theme" defaultValue="Dark" ref={refs.right} />
          <Button form="settings" ref={refs.right} type="submit">
            Save
          </Button>
        </View>
      );
    }
    const { rerender } = await render(<Example showLeft />);
    const submit = screen.getByRole("button", { name: "Save" });
    const user = userEvent.setup();
    await user.press(submit);
    expect(right).toHaveBeenLastCalledWith({ theme: "Dark" }, expect.anything());
    expect(left).not.toHaveBeenCalled();
    await rerender(<Example showLeft={false} />);
    await user.press(submit);
    expect(right).toHaveBeenCalledTimes(2);
    expect(right).toHaveBeenLastCalledWith({ theme: "Dark" }, expect.anything());
  });

  it("keeps field validation and actions scoped when controls share a native ID", async () => {
    const submit = jest.fn();
    const validateA = jest.fn(() => null);
    const validateB = jest.fn(() => null);
    const actionsRef = React.createRef<Form.Actions>();
    const example = (showA: boolean) => (
      <Form actionsRef={actionsRef} onFormSubmit={submit}>
        {showA && (
          <Field.Root name="a" validate={validateA}>
            <Field.Control id="duplicate" defaultValue="first" />
          </Field.Root>
        )}
        <Field.Root name="b" validate={validateB}>
          <Field.Control id="duplicate" defaultValue="second" />
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>
    );
    const { rerender } = await render(example(true));
    await act(() => actionsRef.current?.validate("a"));
    expect(validateA).toHaveBeenCalledWith("first", { a: "first", b: "second" });
    expect(validateB).not.toHaveBeenCalled();
    await rerender(example(false));
    await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
    expect(validateA).toHaveBeenCalledTimes(1);
    expect(validateB).toHaveBeenCalledWith("second", { b: "second" });
    expect(submit).toHaveBeenCalledWith({ b: "second" }, expect.anything());
  });

  it.each([
    ["Input", <Input name="answer" form="destination" defaultValue="typed" />, "typed"],
    ["Switch", <Switch.Root name="answer" form="destination" defaultChecked />, true],
    ["Checkbox", <Checkbox.Root name="answer" form="destination" defaultChecked />, true],
    [
      "RadioGroup",
      <RadioGroup name="answer" form="destination" defaultValue={2}>
        <Radio.Root value={2} />
      </RadioGroup>,
      2,
    ],
  ] as const)("submits an external standalone %s", async (_name, control, answer) => {
    const onFormSubmit = jest.fn();
    await render(
      <View>
        {control}
        <Form id="destination" onFormSubmit={onFormSubmit}>
          <Button type="submit">Submit</Button>
        </Form>
      </View>,
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
    expect(onFormSubmit).toHaveBeenCalledWith({ answer }, expect.anything());
  });

  it.each(["ios", "android"] as const)(
    "links descriptions and announces errors on %s",
    async (os) => {
      const platform = jest.replaceProperty(Platform, "OS", os);
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      announce.mockClear();
      const example = (description?: string) => (
        <Form>
          <Field.Root name="code">
            <Field.Label>Code</Field.Label>
            <Input required />
            {description && (
              <Field.Description id="instructions">
                <Text>{description}</Text>
              </Field.Description>
            )}
            <Field.Error testID="error" match="valueMissing">
              Enter your code
            </Field.Error>
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>
      );
      try {
        const { rerender } = await render(example("Use the code we sent"));
        const input = screen.getByLabelText("Code");
        expect(input).toHaveProp("accessibilityHint", "Use the code we sent");
        expect(announce).not.toHaveBeenCalled();
        await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
        expect(screen.getByTestId("error")).toHaveProp("accessibilityLiveRegion", "polite");
        expect(input).toHaveProp("accessibilityHint", "Use the code we sent Enter your code");
        if (os === "ios") {
          expect(announce).toHaveBeenCalledTimes(1);
          expect(announce).toHaveBeenCalledWith("Enter your code");
        } else {
          expect(announce).not.toHaveBeenCalled();
        }
        await rerender(example());
        expect(input).toHaveProp("accessibilityHint", "Enter your code");
        await userEvent.setup().type(input, "123");
        expect(input).not.toHaveProp("accessibilityHint");
        expect(screen.queryByTestId("error")).toBeNull();
        expect(announce).toHaveBeenCalledTimes(os === "ios" ? 1 : 0);
      } finally {
        announce.mockRestore();
        platform.restore();
      }
    },
  );

  it("keeps the latest validation result when promises resolve out of order", async () => {
    const pending: Array<(value: string | null) => void> = [];
    const validate = jest.fn(
      () =>
        new Promise<string | null>((resolve) => {
          pending.push(resolve);
        }),
    );
    await render(
      <Form>
        <Field.Root name="username" validationMode="onChange" validate={validate}>
          <Input testID="username" />
          <Field.Error />
        </Field.Root>
      </Form>,
    );
    await userEvent.setup().type(screen.getByTestId("username"), "ab");
    expect(validate).toHaveBeenCalledTimes(2);
    await act(async () => {
      pending[1](null);
    });
    await act(async () => {
      pending[0]("Stale error");
    });

    expect(screen.queryByText("Stale error")).toBeNull();
  });

  it("uses the value accepted by the controlled input instead of an edited value", async () => {
    const onValueChange = jest.fn();
    const onFormSubmit = jest.fn();
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="email">
          <Field.Label>Email</Field.Label>
          <Input value="a" onValueChange={onValueChange} />
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    const input = screen.getByLabelText("Email");
    const user = userEvent.setup();
    await user.type(input, "b");
    expect(onValueChange).toHaveBeenLastCalledWith("ab", expect.anything());
    expect(input).toHaveDisplayValue("a");
    await user.press(screen.getByRole("button", { name: "Submit" }));
    expect(onFormSubmit).toHaveBeenCalledWith({ email: "a" }, expect.anything());
  });

  it("keeps the native input's accepted edit when its default changes", async () => {
    const submit = jest.fn();
    const example = (defaultValue: string) => (
      <Form onFormSubmit={submit}>
        <Field.Root testID="field" name="nickname">
          <Input defaultValue={defaultValue} testID="input" />
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>
    );
    const { rerender } = await render(example(""));
    const input = screen.getByTestId("input");
    const user = userEvent.setup();
    await user.type(input, "Ada");
    await rerender(example("Grace"));
    expect(input).toHaveDisplayValue("Ada");
    expect(screen.getByTestId("field")).toHaveProp("data-filled", "");
    await user.press(screen.getByRole("button", { name: "Submit" }));
    expect(submit).toHaveBeenCalledWith({ nickname: "Ada" }, expect.anything());
  });
});

describe("choice controls in Form on React Native", () => {
  // CheckboxGroup.test.tsx — only eligible mounted selections enter the form values.
  it("excludes disabled and missing grouped values and validates the group", async () => {
    const onFormSubmit = jest.fn();
    const validate = jest.fn(() => null);
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="interests" validate={validate}>
          <CheckboxGroup defaultValue={["a", "b", "missing"]}>
            <Checkbox.Root value="a" aria-label="A" />
            <Checkbox.Root value="b" disabled aria-label="B" />
            <Checkbox.Root value="c" aria-label="C" />
          </CheckboxGroup>
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    await userEvent.setup().press(screen.getByRole("button", { name: "Submit" }));
    expect(validate).toHaveBeenCalledWith(["a", "b", "missing"], { interests: ["a"] });
    expect(onFormSubmit).toHaveBeenCalledWith({ interests: ["a"] }, expect.anything());
  });

  it("blocks a required switch and clears its error after activation", async () => {
    const onFormSubmit = jest.fn();
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="notifications">
          <Switch.Root required />
          <Field.Error match="valueMissing">Enable notifications</Field.Error>
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    const user = userEvent.setup();
    const submit = screen.getByRole("button", { name: "Submit" });
    await user.press(submit);
    expect(onFormSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Enable notifications")).toBeOnTheScreen();

    await user.press(screen.getByRole("switch"));
    expect(screen.queryByText("Enable notifications")).toBeNull();
    await user.press(submit);
    expect(onFormSubmit).toHaveBeenCalledWith({ notifications: true }, expect.anything());
  });

  it("validates a required radio group and submits the selected typed value", async () => {
    const onFormSubmit = jest.fn();
    await render(
      <Form onFormSubmit={onFormSubmit}>
        <Field.Root name="size">
          <RadioGroup required>
            <Radio.Root value={1} aria-label="Small" />
            <Radio.Root value={2} aria-label="Large" />
          </RadioGroup>
          <Field.Error match="valueMissing">Choose a size</Field.Error>
        </Field.Root>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    const user = userEvent.setup();
    const submit = screen.getByRole("button", { name: "Submit" });
    await user.press(submit);
    expect(onFormSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Choose a size")).toBeOnTheScreen();

    await user.press(screen.getByRole("radio", { name: "Large" }));
    expect(screen.queryByText("Choose a size")).toBeNull();
    await user.press(submit);
    expect(onFormSubmit).toHaveBeenCalledWith({ size: 2 }, expect.anything());
  });
});
