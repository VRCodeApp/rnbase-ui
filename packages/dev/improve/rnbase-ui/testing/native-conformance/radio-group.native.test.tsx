import * as React from "react";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Pressable, Text, View } from "react-native";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Fieldset } from "@rnbase-ui/react/fieldset";
import { Form } from "@rnbase-ui/react/form";
import { PortalHost } from "@rnbase-ui/react/host";
import { Popover } from "@rnbase-ui/react/popover";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";
import { deliverPressEvent } from "#overlay-fixture";

type RadioHost =
  NonNullable<React.ComponentProps<typeof Radio.Root>["inputRef"]> extends React.Ref<infer Host>
    ? Host
    : never;

describe("<RadioGroup />", () => {
  it.each(["radio", "group", "nested radio"] as const)(
    "submits the source Form's current choice when the %s is hosted in a popup",
    async (hosted) => {
      const destination = React.createRef<React.ComponentRef<typeof PortalHost>>();
      const nestedDestination = React.createRef<React.ComponentRef<typeof PortalHost>>();
      const outsideChange = jest.fn();
      const host = await render(
        <RadioGroup defaultValue="outside" onValueChange={outsideChange}>
          <Radio.Root value="unselected" />
          <Radio.Root value="outside" testID="outside" />
          <PortalHost ref={destination} />
          <PortalHost ref={nestedDestination} />
        </RadioGroup>,
      );
      const submitted = jest.fn();
      const selected = jest.fn();
      const popup = (child: React.ReactNode, container = destination) => (
        <Popover.Root defaultOpen modal={false}>
          <Popover.Portal container={container}>{child}</Popover.Portal>
        </Popover.Root>
      );
      const first = <Radio.Root value="a" testID="a" />;
      const item = hosted === "nested radio" ? popup(first, nestedDestination) : first;
      const group = (
        <Field.Root name="choice">
          <RadioGroup defaultValue="a" onValueChange={selected}>
            {hosted === "group" ? first : popup(item)}
            <Radio.Root value="b" testID="b" />
          </RadioGroup>
        </Field.Root>
      );
      const source = await render(
        <Form onFormSubmit={submitted}>
          {hosted === "group" ? popup(group) : group}
          <Button type="submit" testID="submit">
            Submit
          </Button>
        </Form>,
      );
      const a = host.getByTestId("a");
      const b = (hosted === "group" ? host : source).getByTestId("b");
      const submit = source.getByTestId("submit");
      expect(source.queryByTestId("a")).toBeNull();
      expect(a).toBeChecked();
      expect(a).toHaveProp("data-composite-highlighted", "");
      expect(b).not.toHaveProp("data-composite-highlighted");
      await fireEvent.press(submit);
      expect(submitted.mock.lastCall?.[0]).toEqual({ choice: "a" });
      await deliverPressEvent(b, "Click", {});
      expect(a).not.toBeChecked();
      expect(b).toBeChecked();
      await fireEvent.press(submit);
      expect(submitted.mock.lastCall?.[0]).toEqual({ choice: "b" });
      await deliverPressEvent(a, "Click", {});
      expect(a).toBeChecked();
      expect(selected.mock.calls.map(([value]) => value)).toEqual(["b", "a"]);
      await fireEvent.press(submit);
      expect(submitted.mock.lastCall?.[0]).toEqual({ choice: "a" });
      expect(host.getByTestId("outside")).toBeChecked();
      expect(outsideChange).not.toHaveBeenCalled();
    },
  );

  it("points inputRef to the first radio input when nativeButton wraps a button", async () => {
    const group = React.createRef<RadioHost>();
    const first = React.createRef<RadioHost>();
    const second = React.createRef<RadioHost>();
    await render(
      <RadioGroup inputRef={group}>
        {(
          [
            [first, "a"],
            [second, "b"],
          ] as const
        ).map(([ref, value]) => (
          <Radio.Root
            key={value}
            nativeButton
            ref={ref}
            value={value}
            render={(props) => (
              <View>
                <Pressable {...props} />
                <Text>{value}</Text>
              </View>
            )}
          />
        ))}
      </RadioGroup>,
    );
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(first.current).not.toBeNull();
    expect(second.current).not.toBeNull();
    expect(group.current === first.current).toBe(true);
    expect(group.current === second.current).toBe(false);
  });

  it("should return null when no radio is selected (matching native behavior)", async () => {
    const submit = jest.fn();
    await render(
      <Form onFormSubmit={submit}>
        <RadioGroup name="test-group">
          <Radio.Root value="option-a" />
          <Radio.Root value="option-b" />
        </RadioGroup>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledWith({ "test-group": null }, expect.anything());
  });

  it("should return null in form data when no radio is selected", async () => {
    const submit = jest.fn();
    await render(
      <Form onFormSubmit={submit}>
        <RadioGroup name="group" value={null}>
          {["a", "b", "c"].map((value) => (
            <Radio.Root key={value} value={value} />
          ))}
        </RadioGroup>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
    await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
    expect(submit).toHaveBeenCalledWith({ group: null }, expect.anything());
  });

  it("should include selected radio value in form data", async () => {
    const submit = jest.fn();
    await render(
      <Form onFormSubmit={submit}>
        <RadioGroup name="group">
          <Radio.Root value="a" aria-label="Option A" />
          <Radio.Root value="b" aria-label="Option B" />
          <Radio.Root value="c" aria-label="Option C" />
        </RadioGroup>
        <Button type="submit">Submit</Button>
      </Form>,
    );
    const radio = screen.getByRole("radio", { name: "Option A" });
    await fireEvent.press(radio);
    expect(radio).toBeChecked();
    await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
    expect(submit).toHaveBeenCalledWith({ group: "a" }, expect.anything());
  });

  it("does not forward `value` prop", async () => {
    await render(
      <RadioGroup value="b" testID="group">
        <Radio.Root value="a" aria-label="Option A" />
        <Radio.Root value="b" aria-label="Option B" />
      </RadioGroup>,
    );
    expect(screen.getByTestId("group")).not.toHaveProp("value");
    expect(screen.getByRole("radio", { name: "Option B" })).toBeChecked();
  });

  describe("Fieldset", () => {
    it("keeps inputRef available after an ancestor fieldset is enabled", async () => {
      const group = React.createRef<RadioHost>();
      const radio = React.createRef<RadioHost>();
      function Example({ disabled }: { disabled: boolean }) {
        return (
          <Fieldset.Root disabled={disabled}>
            <RadioGroup inputRef={group}>
              <Radio.Root value="a" ref={radio} />
            </RadioGroup>
          </Fieldset.Root>
        );
      }
      const { rerender } = await render(<Example disabled />);
      expect(group.current).toBeNull();
      expect(radio.current).not.toBeNull();
      const host = radio.current;
      await rerender(<Example disabled={false} />);
      expect(group.current === host).toBe(true);
      expect(radio.current === host).toBe(true);
    });
  });

  describe("Form", () => {
    it("submits to an external form when `form` is provided", async () => {
      const submit = jest.fn();
      await render(
        <>
          <Form id="external-form" onFormSubmit={submit}>
            <Button type="submit">Submit</Button>
          </Form>
          <RadioGroup name="group" form="external-form" defaultValue="b">
            <Radio.Root value="a" />
            <Radio.Root value="b" />
          </RadioGroup>
        </>,
      );
      await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit).toHaveBeenCalledWith({ group: "b" }, expect.anything());
    });

    it("omits a radio associated to another form via the `form` prop", async () => {
      const submit = jest.fn();
      const external = jest.fn();
      await render(
        <>
          <Form id="external-form" onFormSubmit={external}>
            <Button type="submit">External</Button>
          </Form>
          <Form onFormSubmit={submit}>
            <Field.Root name="choice">
              <RadioGroup form="external-form" defaultValue="a">
                <Radio.Root value="a" />
                <Radio.Root value="b" />
              </RadioGroup>
            </Field.Root>
            <Button type="submit">Submit</Button>
          </Form>
        </>,
      );
      await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
      expect(submit).toHaveBeenCalledTimes(1);
      expect(submit.mock.lastCall?.[0]).toEqual({ choice: null });
      await fireEvent.press(screen.getByRole("button", { name: "External" }));
      expect(external).toHaveBeenCalledWith({ choice: "a" }, expect.anything());
    });

    it("updates an externally owned radio field when the name, owner or mounted control changes", async () => {
      const parent = jest.fn();
      const external = jest.fn();
      function Example({
        name = "choice",
        owner = "external",
        disabled = false,
        mounted = true,
        standalone = false,
      }) {
        const group = (
          <RadioGroup name="group" form={owner} id="reused-id" disabled={disabled} defaultValue="a">
            <Radio.Root value="a" />
            <Radio.Root value="b" />
          </RadioGroup>
        );
        return (
          <>
            <Form id="external" onFormSubmit={external}>
              <Button type="submit">External</Button>
            </Form>
            <Form id="parent" onFormSubmit={parent}>
              {mounted && (standalone ? group : <Field.Root name={name}>{group}</Field.Root>)}
              <Button type="submit">Parent</Button>
            </Form>
          </>
        );
      }
      const ui = await render(<Example />);
      async function submitBoth(parentValues: object, externalValues: object) {
        parent.mockClear();
        external.mockClear();
        await fireEvent.press(screen.getByRole("button", { name: "Parent" }));
        expect(parent).toHaveBeenCalledTimes(1);
        expect(parent.mock.lastCall?.[0]).toEqual(parentValues);
        expect(external).not.toHaveBeenCalled();
        await fireEvent.press(screen.getByRole("button", { name: "External" }));
        expect(external).toHaveBeenCalledTimes(1);
        expect(external.mock.lastCall?.[0]).toEqual(externalValues);
      }
      await submitBoth({ choice: null }, { choice: "a" });
      await ui.rerender(<Example name="renamed" />);
      await submitBoth({ renamed: null }, { renamed: "a" });
      await ui.rerender(<Example owner="parent" />);
      await submitBoth({ choice: "a" }, {});
      await ui.rerender(<Example disabled />);
      await submitBoth({}, {});
      await ui.rerender(<Example owner="missing" />);
      await submitBoth({ choice: null }, {});
      await ui.rerender(<Example standalone />);
      await submitBoth({}, { group: "a" });
      await ui.rerender(<Example mounted={false} />);
      await submitBoth({}, {});
    });

    it("keeps required radio validation with the explicit owner", async () => {
      const parent = jest.fn();
      const external = jest.fn();
      await render(
        <>
          <Form id="other" onFormSubmit={external}>
            <Button type="submit">External</Button>
          </Form>
          <Form onFormSubmit={parent}>
            <Field.Root name="choice">
              <RadioGroup required form="other">
                <Radio.Root value="a" aria-label="Alpha" />
              </RadioGroup>
            </Field.Root>
            <Button type="submit">Parent</Button>
          </Form>
        </>,
      );
      await fireEvent.press(screen.getByRole("button", { name: "External" }));
      expect(external).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole("button", { name: "Parent" }));
      expect(parent).toHaveBeenCalledWith({ choice: null }, expect.anything());
      await fireEvent.press(screen.getByRole("radio", { name: "Alpha" }));
      await fireEvent.press(screen.getByRole("button", { name: "External" }));
      expect(external).toHaveBeenCalledTimes(1);
      expect(external).toHaveBeenCalledWith({ choice: "a" }, expect.anything());
    });

    function testReEnabledRadios(ancestor: boolean) {
      const focus = jest.fn();
      const secondFocus = jest.fn();
      const onFormSubmit = jest.fn();
      function Example({ disabled }: { disabled: boolean }) {
        const subject = (
          <Field.Root name="group">
            <RadioGroup required>
              <Radio.Root
                value="a"
                testID="first"
                disabled={!ancestor && disabled}
                ref={(host) => {
                  if (host)
                    Object.defineProperty(host, "focus", { configurable: true, value: focus });
                }}
              />
              <Radio.Root
                value="b"
                disabled={!ancestor && disabled}
                ref={(host) => {
                  if (host)
                    Object.defineProperty(host, "focus", {
                      configurable: true,
                      value: secondFocus,
                    });
                }}
              />
            </RadioGroup>
            <Field.Error match="valueMissing">Required</Field.Error>
          </Field.Root>
        );
        return (
          <Form onFormSubmit={onFormSubmit}>
            {ancestor ? <Fieldset.Root disabled={disabled}>{subject}</Fieldset.Root> : subject}
            <Button type="submit">Submit</Button>
          </Form>
        );
      }
      return async () => {
        jest.useFakeTimers();
        try {
          const { rerender } = await render(<Example disabled />);
          expect(screen.getByTestId("first")).toBeDisabled();
          await rerender(<Example disabled={false} />);
          expect(screen.getByTestId("first")).toBeEnabled();
          await fireEvent.press(screen.getByRole("button", { name: "Submit" }));
          await act(() => jest.advanceTimersByTime(16));
          expect(focus).toHaveBeenCalledTimes(1);
          expect(secondFocus).not.toHaveBeenCalled();
          expect(screen.getByText("Required")).toBeOnTheScreen();
          expect(onFormSubmit).not.toHaveBeenCalled();
        } finally {
          jest.useRealTimers();
        }
      };
    }

    it(
      "focuses the first enabled radio when all radios start disabled",
      testReEnabledRadios(false),
    );
    it(
      "validates and focuses the first radio after its ancestor fieldset is enabled",
      testReEnabledRadios(true),
    );
  });

  it("allows reading inputRef.current in an effect", async () => {
    const first = React.createRef<RadioHost>();
    const observed: Array<{ group: RadioHost | null; first: RadioHost | null }> = [];

    function App() {
      const group = React.useRef<RadioHost>(null);
      React.useLayoutEffect(() => {
        observed.push({ group: group.current, first: first.current });
      }, [group]);
      return (
        <RadioGroup defaultValue="a" inputRef={group}>
          <Radio.Root value="a" inputRef={first} />
          <Radio.Root value="b" />
        </RadioGroup>
      );
    }

    await render(<App />);
    expect(observed[0]?.first).not.toBeNull();
    expect(observed[0]?.group === first.current).toBe(true);
  });

  it("keeps inputRef pointing to the first radio when the value is cleared", async () => {
    const group = React.createRef<RadioHost>();
    const first = React.createRef<RadioHost>();

    function App() {
      const [value, setValue] = React.useState<string | null>("a");
      return (
        <>
          <RadioGroup value={value} inputRef={group}>
            <Radio.Root value="a" inputRef={first}>
              Option A
            </Radio.Root>
            <Radio.Root value="b">Option B</Radio.Root>
          </RadioGroup>
          <Button onClick={() => setValue(null)}>Clear</Button>
        </>
      );
    }

    await render(<App />);
    expect(first.current).not.toBeNull();
    expect(group.current === first.current).toBe(true);
    await userEvent.setup().press(screen.getByRole("button", { name: "Clear" }));
    expect(group.current === first.current).toBe(true);
    expect(screen.getByRole("radio", { name: "Option A" })).not.toBeChecked();
  });

  it("detaches inputRef when its current radio unmounts", async () => {
    const group = React.createRef<RadioHost>();
    const first = React.createRef<RadioHost>();

    function App() {
      const [showFirst, setShowFirst] = React.useState(true);
      return (
        <>
          <RadioGroup inputRef={group}>
            {showFirst && (
              <Radio.Root value="a" inputRef={first}>
                Option A
              </Radio.Root>
            )}
            <Radio.Root value="b">Option B</Radio.Root>
          </RadioGroup>
          <Button onClick={() => setShowFirst(false)}>Remove first</Button>
        </>
      );
    }

    await render(<App />);
    expect(first.current).not.toBeNull();
    expect(group.current === first.current).toBe(true);
    await userEvent.setup().press(screen.getByRole("button", { name: "Remove first" }));
    expect(screen.queryByRole("radio", { name: "Option A" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Option B" })).toBeOnTheScreen();
    expect(group.current).toBeNull();
  });

  it("detaches inputRef when a radio selected after mount unmounts", async () => {
    const group = React.createRef<RadioHost>();
    const first = React.createRef<RadioHost>();
    const second = React.createRef<RadioHost>();

    function App() {
      const [showSecond, setShowSecond] = React.useState(true);
      return (
        <>
          <RadioGroup inputRef={group}>
            <Radio.Root value="a" inputRef={first}>
              Option A
            </Radio.Root>
            {showSecond && (
              <Radio.Root value="b" inputRef={second}>
                Option B
              </Radio.Root>
            )}
          </RadioGroup>
          <Button onClick={() => setShowSecond(false)}>Remove second</Button>
        </>
      );
    }

    const user = userEvent.setup();
    await render(<App />);
    expect(first.current).not.toBeNull();
    expect(group.current === first.current).toBe(true);
    await user.press(screen.getByRole("radio", { name: "Option B" }));
    expect(second.current).not.toBeNull();
    expect(group.current === second.current).toBe(true);
    await user.press(screen.getByRole("button", { name: "Remove second" }));
    expect(screen.queryByRole("radio", { name: "Option B" })).toBeNull();
    expect(screen.getByRole("radio", { name: "Option A" })).not.toBeChecked();
    expect(group.current).toBeNull();
  });

  it("focuses the remaining radio for required validation after the public ref detaches", async () => {
    const group = React.createRef<RadioHost>();
    const first = React.createRef<RadioHost>();
    const submit = jest.fn();

    function App() {
      const [showSecond, setShowSecond] = React.useState(true);
      return (
        <Form onFormSubmit={submit}>
          <Field.Root name="response">
            <RadioGroup defaultValue="b" required inputRef={group}>
              <Radio.Root value="a" inputRef={first}>
                Option A
              </Radio.Root>
              {showSecond && <Radio.Root value="b">Option B</Radio.Root>}
            </RadioGroup>
          </Field.Root>
          <Button onClick={() => setShowSecond(false)}>Remove second</Button>
          <Button type="submit">Submit</Button>
        </Form>
      );
    }

    const user = userEvent.setup();
    await render(<App />);
    expect(group.current).not.toBeNull();
    expect(group.current === first.current).toBe(false);
    await user.press(screen.getByRole("button", { name: "Submit" }));
    expect(submit).toHaveBeenCalledWith({ response: "b" }, expect.anything());

    await user.press(screen.getByRole("button", { name: "Remove second" }));
    expect(group.current).toBeNull();
    const remaining = first.current!;
    let focused: RadioHost | null = null;
    jest.spyOn(remaining, "focus").mockImplementation(() => {
      focused = remaining;
    });
    submit.mockClear();
    await user.press(screen.getByRole("button", { name: "Submit" }));
    expect(focused === remaining).toBe(true);
    expect(submit).not.toHaveBeenCalled();
    expect(group.current).toBeNull();
  });

  describe("prop: onValueChange", () => {
    it("does not change state when canceled via a root click", async () => {
      const onFormSubmit = jest.fn();
      await render(
        <Form onFormSubmit={onFormSubmit}>
          <Field.Root name="response">
            <RadioGroup testID="group" onValueChange={(_, details) => details.cancel()}>
              <Radio.Root value="a" testID="item">
                Option A
              </Radio.Root>
            </RadioGroup>
          </Field.Root>
          <Button type="submit">Submit</Button>
        </Form>,
      );

      const group = screen.getByTestId("group");
      expect(group).toHaveProp("role", "radiogroup");
      const item = screen.getByRole("radio", { name: "Option A" });
      const user = userEvent.setup();
      await user.press(item);
      expect(item).not.toBeChecked();
      expect(group).not.toHaveProp("data-touched");
      expect(group).not.toHaveProp("data-dirty");
      expect(group).not.toHaveProp("data-filled");

      // Native forms submit the registered selection without a hidden HTML input.
      await user.press(screen.getByRole("button", { name: "Submit" }));
      expect(onFormSubmit).toHaveBeenCalledTimes(1);
      expect(onFormSubmit.mock.lastCall?.[0]).toHaveProperty("response", null);
    });
  });
});
