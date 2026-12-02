import * as React from "react";
import { Pressable, Text } from "react-native";
import { fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { Checkbox } from "@rnbase-ui/react/checkbox";
import { Button } from "@rnbase-ui/react/button";
import { Field } from "@rnbase-ui/react/field";
import { Switch } from "@rnbase-ui/react/switch";

function nativeEvent(details: Record<string, unknown>) {
  return {
    nativeEvent: details,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
    stopPropagation: jest.fn(),
  };
}

async function pressKey(role: "checkbox" | "switch", name: string, shiftKey = false) {
  const key = name === "Space" ? " " : name;
  const control = screen.getByRole(role);
  await fireEvent(control, "keyDown", nativeEvent({ key, shiftKey }));
  await fireEvent(control, "keyUp", nativeEvent({ key, shiftKey }));
}

function choiceCases(
  Control: typeof Checkbox.Root | typeof Switch.Root,
  role: "checkbox" | "switch",
) {
  const control = () => screen.getByRole(role);

  return {
    onePress: async (nativeButton: boolean) => {
      const click = jest.fn();
      const change = jest.fn();
      await render(
        <Control
          nativeButton={nativeButton}
          render={nativeButton ? <Pressable /> : undefined}
          onClick={click}
          onCheckedChange={change}
        />,
      );
      await userEvent.setup().press(control());
      expect(click).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenCalledTimes(1);
      expect(control()).toBeChecked();
    },
    stopPressPropagation: async (nativeButton: boolean) => {
      const click = jest.fn((event: { stopPropagation(): void }) => event.stopPropagation());
      const event = nativeEvent({});
      await render(
        <Control
          nativeButton={nativeButton}
          render={nativeButton ? <Pressable /> : undefined}
          onClick={click}
        />,
      );
      await fireEvent.press(control(), event);
      expect(click).toHaveBeenCalledTimes(1);
      expect(event.stopPropagation).toHaveBeenCalledTimes(1);
      expect(control()).toBeChecked();
    },
    attachedRefs: async () => {
      const inputRef = React.createRef<React.ComponentRef<typeof Control>>();
      const focus = jest.fn();
      const seen = jest.fn();
      await render(
        <Control
          inputRef={inputRef}
          ref={(host) => {
            if (host) {
              seen(host);
              host.focus();
              host.blur();
              focus();
            }
          }}
        />,
      );
      expect(focus).toHaveBeenCalledTimes(1);
      expect(seen).toHaveBeenCalledWith(inputRef.current);
      expect(control()).not.toBeChecked();
      await userEvent.setup().press(control());
      expect(control()).toBeChecked();
    },
    disabledState: async () => {
      await render(<Control disabled />);
      expect(control()).toBeDisabled();
      expect(control()).toHaveProp(
        "accessibilityState",
        expect.objectContaining({ disabled: true }),
      );
    },
    reportedReadOnly: async () => {
      const report = jest.fn();
      await render(
        <Control
          readOnly
          render={(
            props: React.ComponentProps<typeof Pressable>,
            state: {
              readOnly: boolean;
            },
          ) => {
            report(state.readOnly);
            return <Pressable {...props} />;
          }}
        />,
      );
      expect(report).toHaveBeenLastCalledWith(true);
      expect(control()).toBeEnabled();
    },
    defaultWritable: async () => {
      await render(<Control />);
      expect(control()).not.toHaveProp("data-readonly");
      await userEvent.setup().press(control());
      expect(control()).toBeChecked();
    },
    readOnlyLabel: async () => {
      const change = jest.fn();
      const tree = (readOnly: boolean) => (
        <Field.Root>
          <Field.Label testID="choice-label">Choice</Field.Label>
          <Control readOnly={readOnly} onCheckedChange={change} />
        </Field.Root>
      );
      const view = await render(tree(true));
      const user = userEvent.setup();
      expect(control()).not.toBeChecked();
      await user.press(screen.getByTestId("choice-label"));
      expect(control()).not.toBeChecked();
      expect(change).not.toHaveBeenCalled();
      await view.rerender(tree(false));
      await user.press(screen.getByTestId("choice-label"));
      expect(control()).toBeChecked();
    },
    customPressable: async () => {
      const renderPress = jest.fn();
      await render(<Control nativeButton render={<Pressable onPress={renderPress} />} />);
      expect(control()).not.toBeChecked();
      await userEvent.setup().press(control());
      expect(renderPress).toHaveBeenCalledTimes(1);
      expect(control()).toBeChecked();
    },
  };
}

describe("<Checkbox.Root />", () => {
  const Control = Checkbox.Root;
  const role = "checkbox" as const;
  const cases = choiceCases(Control, role);
  const control = () => screen.getByRole(role);
  describe("prop: onClick", () => {
    it.each([false, true])(
      "propagates a single click event to ancestors per user click (nativeButton=%s)",
      cases.onePress,
    );
    it.each([false, true])(
      "does not propagate to ancestors when stopPropagation() is called (nativeButton=%s)",
      cases.stopPressPropagation,
    );
  });
  describe("interactions", () => {
    it(
      "tolerates imperative interaction in its ref callback before the hidden input mounts",
      cases.attachedRefs,
    );

    it("should change its state when clicked", async () => {
      await render(<Checkbox.Root />);
      const user = userEvent.setup();
      expect(control()).not.toBeChecked();
      await user.press(control());
      expect(control()).toBeChecked();
      await user.press(control());
      expect(control()).not.toBeChecked();
    });
    it("should update its state when changed from outside", async () => {
      function Example() {
        const [checked, setChecked] = React.useState(false);
        return (
          <>
            <Pressable role="button" onPress={() => setChecked(!checked)}>
              <Text>Toggle</Text>
            </Pressable>
            <Checkbox.Root checked={checked} />
          </>
        );
      }
      await render(<Example />);
      const user = userEvent.setup();
      const button = screen.getByRole("button", { name: "Toggle" });
      expect(control()).not.toBeChecked();
      await user.press(button);
      expect(control()).toBeChecked();
      await user.press(button);
      expect(control()).not.toBeChecked();
    });
    it("should call onCheckedChange when clicked", async () => {
      const change = jest.fn();
      await render(<Checkbox.Root onCheckedChange={change} />);
      await userEvent.setup().press(control());
      expect(change).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenCalledWith(true, expect.objectContaining({ reason: "none" }));
    });
    it("should report keyboard modifier event properties when calling onCheckedChange", async () => {
      const change = jest.fn();
      await render(<Checkbox.Root onCheckedChange={change} />);
      await pressKey(role, "Space", true);
      expect(change).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenCalledWith(
        true,
        expect.objectContaining({ event: expect.objectContaining({ shiftKey: true }) }),
      );
    });
    it("can be activated with Space key", async () => {
      await render(<Checkbox.Root />);
      expect(control()).not.toBeChecked();
      await fireEvent(control(), "focus", nativeEvent({}));
      await pressKey(role, "Space");
      expect(control()).toBeChecked();
    });
    it("does not activate with Enter key", async () => {
      await render(<Checkbox.Root />);
      expect(control()).not.toBeChecked();
      await fireEvent(control(), "focus", nativeEvent({}));
      await pressKey(role, "Enter");
      expect(control()).not.toBeChecked();
    });
    it("should update its state if the underlying input is toggled", async () => {
      await render(<Checkbox.Root />);
      await fireEvent(control(), "accessibilityTap");
      expect(control()).toBeChecked();
    });
  });
  describe("prop: disabled", () => {
    it("uses aria-disabled instead of HTML disabled", cases.disabledState);

    it("should not change its state when clicked", async () => {
      const change = jest.fn();
      await render(<Checkbox.Root disabled onCheckedChange={change} />);
      expect(control()).not.toBeChecked();
      await userEvent.setup().press(control());
      expect(control()).not.toBeChecked();
      expect(change).not.toHaveBeenCalled();
    });
  });
  describe("prop: readOnly", () => {
    it("should have the `aria-readonly` attribute", cases.reportedReadOnly);
    it("should not have the aria attribute when `readOnly` is not set", cases.defaultWritable);

    it("should not change its state when clicked", async () => {
      const change = jest.fn();
      await render(<Checkbox.Root readOnly onCheckedChange={change} />);
      expect(control()).not.toBeChecked();
      await userEvent.setup().press(control());
      expect(control()).not.toBeChecked();
      expect(change).not.toHaveBeenCalled();
    });

    it("should not change its state when its label is clicked", cases.readOnlyLabel);
  });
  it("can render a native button", cases.customPressable);
});

describe("<Switch.Root />", () => {
  const Control = Switch.Root;
  const role = "switch" as const;
  const cases = choiceCases(Control, role);
  const control = () => screen.getByRole(role);
  describe("prop: onClick", () => {
    it.each([false, true])(
      "propagates a single click event to ancestors per user click (nativeButton=%s)",
      cases.onePress,
    );
    it.each([false, true])(
      "does not propagate to ancestors when stopPropagation() is called (nativeButton=%s)",
      cases.stopPressPropagation,
    );
  });
  describe("interactions", () => {
    it(
      "tolerates imperative interaction in its ref callback before the hidden input mounts",
      cases.attachedRefs,
    );

    it.each([{ key: "Enter" }, { key: "Space" }])(
      "can be activated with $key key",
      async ({ key }) => {
        await render(<Switch.Root />);
        expect(control()).not.toBeChecked();
        await fireEvent(control(), "focus", nativeEvent({}));
        await pressKey(role, key);
        expect(control()).toBeChecked();
      },
    );
    it("ignores a hidden input click canceled before React handles it", async () => {
      const change = jest.fn();
      await render(<Switch.Root onCheckedChange={change} />);
      const event = nativeEvent({});
      event.preventDefault();
      await fireEvent.press(control(), event);
      expect(change).not.toHaveBeenCalled();
      expect(control()).not.toBeChecked();
    });
  });

  describe("prop: onCheckedChange", () => {
    it("should report keyboard modifier event properties when calling onCheckedChange", async () => {
      const change = jest.fn();
      await render(<Switch.Root onCheckedChange={change} />);
      await pressKey(role, "Space", true);
      expect(change).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenCalledWith(
        true,
        expect.objectContaining({ event: expect.objectContaining({ shiftKey: true }) }),
      );
    });
  });

  describe("prop: disabled", () => {
    it("uses aria-disabled instead of HTML disabled", cases.disabledState);
  });
  describe("prop: readOnly", () => {
    it("should have the `aria-readonly` attribute", cases.reportedReadOnly);
    it("should not have the aria attribute when `readOnly` is not set", cases.defaultWritable);
    it("should not change its state when its label is clicked", cases.readOnlyLabel);
  });
  it("can render a native button", cases.customPressable);
});

describe("<Checkbox.Root />", () => {
  describe("ARIA attributes", () => {
    it("sets the correct aria attributes", async () => {
      const { rerender } = await render(<Checkbox.Root testID="test" required={false} />);
      expect(screen.getByRole("checkbox")).toBe(screen.getByTestId("test"));
      expect(screen.getByRole("checkbox")).not.toBeChecked();
      await rerender(<Checkbox.Root testID="test" required />);
      expect(screen.getByRole("checkbox")).toHaveProp("data-required", "");
    });
  });

  describe("prop: indeterminate", () => {
    it("should not change its state when clicked", async () => {
      await render(<Checkbox.Root indeterminate />);
      const checkbox = screen.getByRole("checkbox");
      expect(checkbox).toBePartiallyChecked();
      await userEvent.setup().press(checkbox);
      expect(checkbox).toBePartiallyChecked();
    });
  });

  it("should place the style hooks on the root and the indicator", async () => {
    const example = (locked: boolean) => (
      <Checkbox.Root testID="root" defaultChecked disabled={locked} readOnly={locked} required>
        <Checkbox.Indicator testID="indicator" />
      </Checkbox.Root>
    );
    const { rerender } = await render(example(true));
    const root = screen.getByTestId("root");
    const indicator = screen.getByTestId("indicator", { includeHiddenElements: true });
    for (const part of [root, indicator]) {
      expect(part).toHaveProp("data-checked", "");
      expect(part).not.toHaveProp("data-unchecked");
      expect(part).toHaveProp("data-disabled", "");
      expect(part).toHaveProp("data-readonly", "");
      expect(part).toHaveProp("data-required", "");
    }
    await rerender(example(false));
    await userEvent.setup().press(root);
    expect(root).toHaveProp("data-unchecked", "");
    expect(root).not.toHaveProp("data-checked");
  });

  it("should update its state if the underlying input is toggled", async () => {
    await render(<Checkbox.Root />);
    const checkbox = screen.getByRole("checkbox");
    await fireEvent(checkbox, "accessibilityTap");
    expect(checkbox).toBeChecked();
  });
});

describe("<Checkbox.Indicator />", () => {
  it("should remove the indicator when there is no exit animation defined", async () => {
    function Example() {
      const [checked, setChecked] = React.useState(true);
      return (
        <>
          <Button onClick={() => setChecked(false)}>Close</Button>
          <Checkbox.Root checked={checked}>
            <Checkbox.Indicator testID="indicator" />
          </Checkbox.Root>
        </>
      );
    }
    await render(<Example />);
    expect(screen.getByTestId("indicator")).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByTestId("indicator", { includeHiddenElements: true })).toBeNull();
  });
});
