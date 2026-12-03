import * as React from "react";
import { Pressable } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Button } from "@rnbase-ui/react/button";
import { DirectionProvider } from "@rnbase-ui/react/direction-provider";
import { Radio } from "@rnbase-ui/react/radio";
import { RadioGroup } from "@rnbase-ui/react/radio-group";

type RadioHost = React.ComponentRef<typeof Radio.Root>;
type Observed = ReturnType<typeof observeFocus>;

function observeFocus(testID: string) {
  return { testID, ref: React.createRef<RadioHost>(), onFocus: jest.fn(), onBlur: jest.fn() };
}

function host(target: Observed) {
  const element = target.ref.current;
  if (!element) throw new Error(`Missing native radio host ${target.testID}`);
  return element;
}

function focusEvent(target: Observed) {
  const element = host(target);
  return { nativeEvent: {}, target: element, currentTarget: element };
}

async function deliverFocus(target: Observed, phase: "focus" | "blur") {
  await fireEvent(screen.getByTestId(target.testID), phase, focusEvent(target));
}

async function key(target: Observed, phase: "keyDown" | "keyUp", value: string, shiftKey = false) {
  const element = host(target);
  const nativeEvent = { key: value, shiftKey, repeat: false };
  const event = {
    key: value,
    nativeEvent,
    target: element,
    currentTarget: element,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    isDefaultPrevented() {
      return this.defaultPrevented;
    },
    stopPropagation: jest.fn(),
  };
  await fireEvent(screen.getByTestId(target.testID), phase, event);
  return event;
}

function expectHighlighted(id: string) {
  expect(screen.getByTestId(id)).toHaveProp("data-composite-highlighted", "");
  for (const other of screen.getAllByRole("radio")) {
    if (other.props.testID !== id) expect(other).not.toHaveProp("data-composite-highlighted");
  }
}

async function prepareNavigation(direction: "ltr" | "rtl" = "ltr") {
  const entries = {
    a: observeFocus("a"),
    b: observeFocus("b"),
    c: observeFocus("c"),
    before: observeFocus("before"),
    after: observeFocus("after"),
  };
  const onValueChange = jest.fn();
  await render(
    <DirectionProvider direction={direction}>
      <Button {...entries.before}>Before</Button>
      <RadioGroup onValueChange={onValueChange}>
        <Radio.Root value="a" {...entries.a} />
        <Radio.Root value="b" {...entries.b} />
        <Radio.Root value="c" {...entries.c} />
      </RadioGroup>
      <Button {...entries.after}>After</Button>
    </DirectionProvider>,
  );
  const commands = { a: jest.fn(), b: jest.fn(), c: jest.fn() };
  for (const id of ["a", "b", "c"] as const) {
    Object.defineProperty(host(entries[id]), "focus", { configurable: true, value: commands[id] });
  }
  type Id = keyof typeof commands;
  async function move(from: Id, next: Id, arrow: string, shiftKey = false) {
    const calls = commands[next].mock.calls.length;
    const event = await key(entries[from], "keyDown", arrow, shiftKey);
    expect(event.isDefaultPrevented()).toBe(true);
    expect(onValueChange).toHaveBeenLastCalledWith(
      next,
      expect.objectContaining({ event: event.nativeEvent }),
    );
    expect(commands[next]).toHaveBeenCalledTimes(calls + 1);
    expectHighlighted(next);
    expect(screen.getByTestId(next)).toBeChecked();
    await deliverFocus(entries[from], "blur");
    await deliverFocus(entries[next], "focus");
  }
  return { entries, onValueChange, move };
}

describe("<RadioGroup />", () => {
  describe("prop: onValueChange", () => {
    it("should report keyboard modifier event properties when calling onCheckedChange", async () => {
      const onValueChange = jest.fn();
      const item = observeFocus("item");
      await render(
        <RadioGroup onValueChange={onValueChange}>
          <Radio.Root value="a" {...item} />
        </RadioGroup>,
      );
      await deliverFocus(item, "focus");
      await key(item, "keyDown", "Shift", true);
      const event = await key(item, "keyDown", " ", true);
      const release = await key(item, "keyUp", " ", true);
      await key(item, "keyUp", "Shift");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        "a",
        expect.objectContaining({
          event: expect.objectContaining({ shiftKey: true, key: " " }),
        }),
      );
      expect(event.isDefaultPrevented() || release.isDefaultPrevented()).toBe(true);
    });

    it("should select an item with Space on keyup", async () => {
      const onValueChange = jest.fn();
      const item = observeFocus("item");
      await render(
        <RadioGroup onValueChange={onValueChange}>
          <Radio.Root value="a" {...item} />
        </RadioGroup>,
      );
      await deliverFocus(item, "focus");
      const down = await key(item, "keyDown", " ");
      expect(down.isDefaultPrevented()).toBe(true);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("item")).not.toBeChecked();

      const release = await key(item, "keyUp", " ");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenLastCalledWith(
        "a",
        expect.objectContaining({ event: release.nativeEvent }),
      );
      expect(screen.getByTestId("item")).toBeChecked();
    });

    it("should not select an item with Enter", async () => {
      const onValueChange = jest.fn();
      const item = observeFocus("item");
      await render(
        <RadioGroup onValueChange={onValueChange}>
          <Radio.Root value="a" {...item} />
        </RadioGroup>,
      );
      await deliverFocus(item, "focus");
      await key(item, "keyDown", "Enter");
      await key(item, "keyUp", "Enter");
      expect(onValueChange).not.toHaveBeenCalled();
      expect(screen.getByTestId("item")).not.toBeChecked();
    });
  });

  describe("should manage arrow key navigation", () => {
    describe.each([
      { direction: "ltr", next: "ArrowRight", previous: "ArrowLeft" },
      { direction: "rtl", next: "ArrowLeft", previous: "ArrowRight" },
    ] as const)("direction: $direction", ({ direction, next, previous }) => {
      it("moves focus with arrow keys and Tab", async () => {
        const { entries, move, onValueChange } = await prepareNavigation(direction);
        expectHighlighted("a");
        await deliverFocus(entries.before, "focus");
        await deliverFocus(entries.before, "blur");
        await deliverFocus(entries.a, "focus");
        await move("a", "b", "ArrowDown");
        await move("b", "c", "ArrowDown");
        await move("c", "a", "ArrowDown");
        await move("a", "c", "ArrowUp");
        await move("c", "b", "ArrowUp");
        await move("b", "a", "ArrowUp");
        await move("a", "c", previous);
        await move("c", "a", next);

        await deliverFocus(entries.a, "blur");
        await deliverFocus(entries.after, "focus");
        expectHighlighted("a");
        await deliverFocus(entries.after, "blur");
        await deliverFocus(entries.a, "focus");
        await move("a", "c", previous);
        await deliverFocus(entries.c, "blur");
        await deliverFocus(entries.before, "focus");
        expectHighlighted("c");
        await deliverFocus(entries.before, "blur");
        await deliverFocus(entries.c, "focus");
        expectHighlighted("c");
        expect(entries.c.onFocus).toHaveBeenLastCalledWith(
          expect.objectContaining(focusEvent(entries.c)),
        );
        expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([
          "b",
          "c",
          "a",
          "c",
          "b",
          "a",
          "c",
          "a",
          "c",
        ]);
      });

      describe("modifier keys", () => {
        it("when Shift is pressed arrow keys move focus normally", async () => {
          const { entries, move } = await prepareNavigation(direction);
          expectHighlighted("a");
          await deliverFocus(entries.a, "focus");
          await move("a", "b", next, true);
          await move("b", "c", "ArrowDown", true);
        });
      });
    });
  });

  describe("item removal", () => {
    it("moves the tab stop to the checked radio when the highlighted radio is removed", async () => {
      const a = observeFocus("a");
      const b = observeFocus("b");
      const c = observeFocus("c");
      const onValueChange = jest.fn();
      function Choices({ showLast = true }: { showLast?: boolean }) {
        return (
          <RadioGroup value="b" onValueChange={onValueChange}>
            <Radio.Root value="a" {...a} />
            <Radio.Root value="b" {...b} />
            {showLast && <Radio.Root value="c" {...c} />}
          </RadioGroup>
        );
      }
      const { rerender } = await render(<Choices />);
      expectHighlighted("b");
      await deliverFocus(b, "focus");
      const command = jest.spyOn(host(c), "focus").mockImplementation(() => {});
      await key(b, "keyDown", "ArrowDown");
      expect(command).toHaveBeenCalledTimes(1);
      expectHighlighted("c");
      expect(screen.getByTestId("b")).toBeChecked();
      expect(onValueChange).toHaveBeenCalledTimes(1);

      await rerender(<Choices showLast={false} />);
      expect(c.ref.current).toBeNull();
      expectHighlighted("b");
      expect(screen.getByTestId("b")).toBeChecked();
    });
  });

  it("sets tabIndex=0 to the correct element initially", async () => {
    await render(
      <RadioGroup defaultValue="b">
        <Radio.Root value="a" testID="a" />
        <Radio.Root value="b" testID="b" />
      </RadioGroup>,
    );
    expectHighlighted("b");
    expect(screen.getByTestId("a")).not.toBeChecked();
    expect(screen.getByTestId("b")).toBeChecked();
  });
});

describe("<Radio.Root />", () => {
  describe("prop: onClick", () => {
    it("does not propagate a click to ancestors when selecting with arrow keys", async () => {
      const parent = jest.fn();
      const onClick = jest.fn();
      const a = observeFocus("a");
      const b = observeFocus("b");
      await render(
        <Pressable onPress={parent}>
          <RadioGroup defaultValue="a">
            <Radio.Root value="a" {...a} onClick={onClick} />
            <Radio.Root value="b" {...b} onClick={onClick} />
          </RadioGroup>
        </Pressable>,
      );
      await fireEvent.press(screen.getByTestId("a"));
      expect(onClick).toHaveBeenCalledTimes(1);
      onClick.mockClear();
      parent.mockClear();
      await deliverFocus(a, "focus");
      await key(a, "keyDown", "ArrowDown");
      expect(screen.getByTestId("b")).toBeChecked();
      expect(onClick).not.toHaveBeenCalled();
      expect(parent).not.toHaveBeenCalled();
    });
  });

  describe("prop: disabled", () => {
    it("keeps the tab stop on a checked radio that is disabled", async () => {
      await render(
        <RadioGroup defaultValue="a">
          <Radio.Root value="a" testID="a" disabled />
          <Radio.Root value="b" testID="b" />
        </RadioGroup>,
      );
      expect(screen.getByTestId("a")).toBeChecked();
      expect(screen.getByTestId("a")).toBeDisabled();
      expect(screen.getByTestId("a")).toHaveProp("focusable", true);
      expectHighlighted("a");
    });
  });
});
