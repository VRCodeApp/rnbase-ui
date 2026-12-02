import * as React from "react";
import { Text, View } from "react-native";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Checkbox, CheckboxGroup, Field, Radio, RadioGroup, Switch } from "@rnbase-ui/react";
import { cancellablePressEvent, nativeKeyEvent } from "#events";

describe("Checkbox and Switch on React Native", () => {
  // CheckboxRoot.test.tsx and SwitchRoot.test.tsx — checked state, change events, readOnly and disabled.
  it.each([
    ["checkbox", Checkbox.Root],
    ["switch", Switch.Root],
  ] as const)(
    "%s toggles on press and reports the original native event",
    async (role, Control) => {
      const onCheckedChange = jest.fn();
      await render(<Control aria-label="Alerts" onCheckedChange={onCheckedChange} />);
      const control = screen.getByRole(role, { name: "Alerts" });
      expect(control).not.toBeChecked();
      const user = userEvent.setup();

      await user.press(control);
      expect(control).toBeChecked();
      expect(onCheckedChange).toHaveBeenCalledTimes(1);
      expect(onCheckedChange).toHaveBeenLastCalledWith(
        true,
        expect.objectContaining({
          reason: "none",
          event: expect.objectContaining({ pageX: expect.any(Number) }),
        }),
      );

      await user.press(control);
      expect(control).not.toBeChecked();
      expect(onCheckedChange).toHaveBeenCalledTimes(2);
      expect(onCheckedChange).toHaveBeenLastCalledWith(
        false,
        expect.objectContaining({ reason: "none" }),
      );
    },
  );

  it("leaves a controlled checkbox at the supplied value until rerendered", async () => {
    const onCheckedChange = jest.fn();
    const { rerender } = await render(
      <Checkbox.Root checked={false} onCheckedChange={onCheckedChange} />,
    );
    const checkbox = screen.getByRole("checkbox");

    await userEvent.setup().press(checkbox);
    expect(onCheckedChange).toHaveBeenCalledWith(true, expect.anything());
    expect(checkbox).not.toBeChecked();

    await rerender(<Checkbox.Root checked onCheckedChange={onCheckedChange} />);
    expect(checkbox).toBeChecked();
    expect(onCheckedChange).toHaveBeenCalledTimes(1);
  });

  it("lets onCheckedChange cancel a checkbox and a root click cancel a switch", async () => {
    const cancel = jest.fn((_, details) => details.cancel());
    const switchChange = jest.fn();
    await render(
      <View>
        <Checkbox.Root onCheckedChange={cancel} />
        <Switch.Root onClick={(event) => event.preventDefault()} onCheckedChange={switchChange} />
      </View>,
    );
    await userEvent.setup().press(screen.getByRole("checkbox"));
    await fireEvent.press(screen.getByRole("switch"), cancellablePressEvent());

    expect(cancel).toHaveBeenCalledTimes(1);
    expect(switchChange).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("switch")).not.toBeChecked();
  });

  it("never changes disabled and read-only controls", async () => {
    const changed = jest.fn();
    await render(
      <View>
        <Checkbox.Root disabled onCheckedChange={changed} />
        <Switch.Root readOnly onCheckedChange={changed} />
      </View>,
    );
    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).toBeDisabled();
    await fireEvent.press(checkbox);
    await userEvent.setup().press(screen.getByRole("switch"));

    expect(changed).not.toHaveBeenCalled();
    expect(checkbox).not.toBeChecked();
    expect(screen.getByRole("switch")).not.toBeChecked();
  });

  it("links a Field.Label to a switch and lets the label activate it", async () => {
    await render(
      <Field.Root>
        <Field.Label>Alerts</Field.Label>
        <Switch.Root />
      </Field.Root>,
    );
    await userEvent.setup().press(screen.getByText("Alerts"));
    expect(screen.getByRole("switch", { name: "Alerts" })).toBeChecked();
  });

  it.each([
    ["checkbox", Checkbox.Root],
    ["switch", Switch.Root],
  ] as const)(
    "%s shares the native host ref and handles Space and accessibility activation",
    async (role, Control) => {
      const ref = React.createRef<React.ComponentRef<typeof View>>();
      const inputRef = React.createRef<React.ComponentRef<typeof View>>();
      const onCheckedChange = jest.fn();
      const example = (readOnly = false) => (
        <Control
          ref={ref}
          inputRef={inputRef}
          readOnly={readOnly}
          onCheckedChange={onCheckedChange}
        />
      );
      const { rerender, unmount } = await render(example());
      const control = screen.getByRole(role);
      expect(ref.current).not.toBeNull();
      expect(inputRef.current).toBe(ref.current);
      await fireEvent(control, "keyDown", nativeKeyEvent(" "));
      await fireEvent(control, "keyUp", nativeKeyEvent(" "));
      expect(control).toBeChecked();
      expect(onCheckedChange).toHaveBeenLastCalledWith(
        true,
        expect.objectContaining({ event: expect.objectContaining({ key: " " }) }),
      );
      await fireEvent(control, "accessibilityTap");
      expect(control).not.toBeChecked();
      await rerender(example(true));
      await fireEvent(control, "accessibilityTap");
      await fireEvent(control, "keyDown", nativeKeyEvent(" "));
      await fireEvent(control, "keyUp", nativeKeyEvent(" "));
      expect(onCheckedChange).toHaveBeenCalledTimes(2);
      expect(control).not.toBeChecked();
      await unmount();
      expect(inputRef.current).toBeNull();
      expect(ref.current).toBeNull();
    },
  );
});

describe("CheckboxGroup on React Native", () => {
  // CheckboxGroup.test.tsx — parent mixed state, disabled children, controlled values, cancellation.
  it("preserves disabled children when toggling a mixed parent", async () => {
    const onValueChange = jest.fn();
    await render(
      <CheckboxGroup allValues={["a", "b", "c"]} defaultValue={["a"]} onValueChange={onValueChange}>
        <Checkbox.Root parent aria-label="All" />
        <Checkbox.Root value="a" aria-label="A" disabled />
        <Checkbox.Root value="b" aria-label="B" />
        <Checkbox.Root value="c" aria-label="C" />
      </CheckboxGroup>,
    );
    const user = userEvent.setup();
    const parent = screen.getByRole("checkbox", { name: "All", checked: "mixed" });

    await user.press(parent);
    expect(onValueChange).toHaveBeenLastCalledWith(["a", "b", "c"], expect.anything());
    expect(parent).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "B" })).toBeChecked();

    await user.press(parent);
    expect(onValueChange).toHaveBeenLastCalledWith(["a"], expect.anything());
    expect(screen.getByRole("checkbox", { name: "A" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "B" })).not.toBeChecked();
  });

  it("does not update a group value when a change is canceled", async () => {
    const onValueChange = jest.fn((_, details) => details.cancel());
    await render(
      <CheckboxGroup onValueChange={onValueChange}>
        <Checkbox.Root value="a" aria-label="A" />
        <Checkbox.Root value="b" aria-label="B" />
      </CheckboxGroup>,
    );
    const first = screen.getByRole("checkbox", { name: "A" });
    await userEvent.setup().press(first);
    expect(onValueChange).toHaveBeenCalledWith(["a"], expect.anything());
    expect(first).not.toBeChecked();
  });
});

describe("RadioGroup on React Native", () => {
  // RadioGroup.test.tsx — root click cancellation, change delivery, selected and fallback inputRef.
  it("selects one radio and sends its value once", async () => {
    const onValueChange = jest.fn();
    const ref = React.createRef<React.ComponentRef<typeof View>>();
    const selected = React.createRef<React.ComponentRef<typeof View>>();
    await render(
      <RadioGroup defaultValue="a" inputRef={ref} onValueChange={onValueChange}>
        <Radio.Root value="a">
          <Text>Apple</Text>
        </Radio.Root>
        <Radio.Root ref={selected} value="b">
          <Text>Banana</Text>
        </Radio.Root>
      </RadioGroup>,
    );
    const apple = screen.getByRole("radio", { name: "Apple" });
    const banana = screen.getByRole("radio", { name: "Banana" });
    const user = userEvent.setup();
    expect(apple).toBeChecked();

    await user.press(banana);
    expect(banana).toBeChecked();
    expect(apple).not.toBeChecked();
    expect(ref.current).toBe(selected.current);
    expect(ref.current).not.toBeNull();
    await user.press(banana);

    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith("b", expect.objectContaining({ reason: "none" }));
  });

  it("preserves the previous selection when a root press is canceled", async () => {
    const onValueChange = jest.fn();
    await render(
      <RadioGroup defaultValue="a" onValueChange={onValueChange}>
        <Radio.Root value="a" aria-label="Apple" />
        <Radio.Root value="b" aria-label="Banana" onClick={(event) => event.preventDefault()} />
      </RadioGroup>,
    );
    const banana = screen.getByRole("radio", { name: "Banana" });
    await fireEvent.press(banana, cancellablePressEvent());
    expect(screen.getByRole("radio", { name: "Apple" })).toBeChecked();
    expect(banana).not.toBeChecked();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("keeps controlled radio selection until the group receives the requested value", async () => {
    const onValueChange = jest.fn();
    function Example({ value }: { value: string }) {
      return (
        <RadioGroup value={value} onValueChange={onValueChange}>
          <Radio.Root value="a" aria-label="Apple" />
          <Radio.Root value="b" aria-label="Banana" />
        </RadioGroup>
      );
    }
    const { rerender } = await render(<Example value="a" />);
    const banana = screen.getByRole("radio", { name: "Banana" });
    await userEvent.setup().press(banana);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith("b", expect.anything());
    expect(banana).not.toBeChecked();

    await rerender(<Example value="b" />);
    expect(banana).toBeChecked();
    expect(screen.getByRole("radio", { name: "Apple" })).not.toBeChecked();
  });

  it("selects and focuses the next eligible radio after a keyed reorder", async () => {
    const refs = {
      a: React.createRef<React.ComponentRef<typeof View>>(),
      b: React.createRef<React.ComponentRef<typeof View>>(),
      c: React.createRef<React.ComponentRef<typeof View>>(),
      d: React.createRef<React.ComponentRef<typeof View>>(),
    };
    const onValueChange = jest.fn();
    const inputRef = React.createRef<React.ComponentRef<typeof View>>();
    type Value = keyof typeof refs;
    let order: Value[] = ["a", "b", "c", "d"];
    const example = () => (
      <RadioGroup defaultValue="a" onValueChange={onValueChange} inputRef={inputRef}>
        {order.map((value) => (
          <Radio.Root
            key={value}
            value={value}
            ref={refs[value]}
            aria-label={value}
            disabled={value === "d"}
          />
        ))}
      </RadioGroup>
    );
    const { rerender } = await render(example());
    const hosts = new Map(order.map((key) => [refs[key].current!, key]));
    for (const [host, key] of hosts) {
      Object.defineProperty(host, "compareDocumentPosition", {
        configurable: true,
        value: (other: typeof host) => {
          if (other === host) {
            return 0;
          }
          return order.indexOf(key) < order.indexOf(hosts.get(other)!) ? 4 : 2;
        },
      });
    }
    const c = refs.c.current!;
    const focus = jest.spyOn(c, "focus");
    try {
      expect(inputRef.current).toBe(refs.a.current);
      order = ["a", "d", "c", "b"];
      await rerender(example());
      expect(refs.c.current).toBe(c);
      const a = screen.getByRole("radio", { name: "a" });
      const key = { ...nativeKeyEvent("ArrowRight"), target: refs.a.current };
      await fireEvent(a, "keyDown", key);
      expect(key.isDefaultPrevented()).toBe(true);
      expect(focus.mock.contexts).toEqual([c]);
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        "c",
        expect.objectContaining({ event: key.nativeEvent }),
      );
      expect(inputRef.current).toBe(c);
      expect(screen.getByRole("radio", { name: "c" })).toBeChecked();

      await fireEvent(screen.getByRole("radio", { name: "b" }), "accessibilityTap");
      expect(inputRef.current).toBe(refs.b.current);
      expect(screen.getByRole("radio", { name: "b" })).toBeChecked();
    } finally {
      focus.mockRestore();
    }
  });
});
