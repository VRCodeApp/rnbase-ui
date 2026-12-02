import * as React from "react";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Form } from "@rnbase-ui/react/form";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";

type RadioHost =
  NonNullable<React.ComponentProps<typeof Radio.Root>["inputRef"]> extends React.Ref<infer Host>
    ? Host
    : never;

describe("<RadioGroup />", () => {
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
