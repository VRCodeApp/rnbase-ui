import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { NumberField } from "@rnbase-ui/react/number-field";
import { findNodeHandle } from "react-native";
import wheelEvents from "#number-field-wheel-events";

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const name = "RnbaseNumberFieldWheel";
  const tags = new WeakMap<object, number>();
  let nextTag = 20;
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "android" };
      if (property === "UIManager") {
        return {
          ...native.UIManager,
          hasViewManagerConfig: (viewName: string) =>
            viewName === name || native.UIManager.hasViewManagerConfig(viewName),
        };
      }
      if (property === "requireNativeComponent") {
        return (viewName: string) =>
          viewName === name
            ? (props: Record<string, unknown>) =>
                react.createElement(native.View, { ...props, testID: "wheel-registration" })
            : native.requireNativeComponent(viewName);
      }
      if (property === "findNodeHandle") {
        return (host: object | null) => {
          if (!host) return null;
          const tag = tags.get(host) ?? ++nextTag;
          tags.set(host, tag);
          return tag;
        };
      }
      return Reflect.get(target, property, receiver);
    },
  });
});

function registration() {
  return screen.getByTestId("wheel-registration", { includeHiddenElements: true });
}

async function dispatchWheel(index = 0, inputTag = registration().props.inputTag) {
  // These are the direct-event payloads captured by the mounted Android test.
  // The renderer assigns its own actual TextInput tag.
  const nativeEvent = { ...wheelEvents[index]!, inputTag };
  await fireEvent(registration(), "numberFieldWheel", { nativeEvent });
  return nativeEvent;
}

async function renderFocusedField(props: NumberField.Root.Props) {
  const onValueChange = jest.fn();
  const onValueCommitted = jest.fn();
  await render(
    <NumberField.Root
      allowWheelScrub
      {...props}
      onValueChange={onValueChange}
      onValueCommitted={onValueCommitted}
    >
      <NumberField.Input testID="input" />
    </NumberField.Root>,
  );
  const input = screen.getByTestId("input");
  await fireEvent(input, "focus", { nativeEvent: {} });
  return { input, onValueChange, onValueCommitted };
}

async function wheel(deltaY: number, deltaX = 0, shiftKey = false) {
  const index = wheelEvents.findIndex(
    (event) =>
      event.deltaY === deltaY &&
      event.deltaX === deltaX &&
      event.shiftKey === shiftKey &&
      !event.altKey,
  );
  if (index < 0)
    throw new Error(`Missing Android wheel capture for (${deltaX}, ${deltaY}, shift=${shiftKey})`);
  expect(await dispatchWheel(index)).toMatchObject({ defaultPrevented: true });
}

describe("<NumberField />", () => {
  describe("prop: onValueChange", () => {
    it("includes the reason for wheel scrubbing", async () => {
      const onValueChange = jest.fn();
      const onValueCommitted = jest.fn();
      const ref = React.createRef<React.ComponentRef<typeof NumberField.Input>>();
      await render(
        <NumberField.Root
          allowWheelScrub
          defaultValue={4}
          onValueChange={onValueChange}
          onValueCommitted={onValueCommitted}
        >
          <NumberField.Input ref={ref} testID="input" />
        </NumberField.Root>,
      );
      const input = screen.getByTestId("input");
      await fireEvent(input, "focus", { nativeEvent: {} });
      expect(registration()).toHaveProp("inputTag", findNodeHandle(ref.current));
      expect(registration()).toHaveProp("pointerEvents", "none");
      expect(registration()).toHaveProp("importantForAccessibility", "no-hide-descendants");
      const event = await dispatchWheel();

      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange.mock.calls[0]?.[1].reason).toBe("wheel");
      expect(onValueChange).toHaveBeenCalledWith(5, expect.objectContaining({ event }));
      expect(input).toHaveDisplayValue("5");
      expect(onValueCommitted).toHaveBeenCalledTimes(1);
      expect(onValueCommitted).toHaveBeenCalledWith(
        5,
        expect.objectContaining({ reason: "wheel", event }),
      );
    });
  });

  describe("prop: allowWheelScrub", () => {
    it("should allow the user to scrub the input value with the mouse wheel", async () => {
      const { input } = await renderFocusedField({ defaultValue: 5 });
      await wheel(1);
      expect(input).toHaveDisplayValue("4");
      await wheel(-1);
      expect(input).toHaveDisplayValue("5");
    });

    it("scrubs on a vertical wheel event that carries horizontal noise", async () => {
      const { input } = await renderFocusedField({ defaultValue: 5 });
      await wheel(1, -0.5);
      expect(input).toHaveDisplayValue("4");
      await wheel(-1, 0.5);
      expect(input).toHaveDisplayValue("5");
      await wheel(1);
      expect(input).toHaveDisplayValue("4");
    });

    it("uses largeStep when shift is held and the browser swaps the wheel axis", async () => {
      const { input } = await renderFocusedField({ defaultValue: 0, largeStep: 10 });
      await wheel(0, -100, true);
      expect(input).toHaveDisplayValue("10");
      await wheel(0, 100, true);
      expect(input).toHaveDisplayValue("0");
      await wheel(0.5, -100, true);
      expect(input).toHaveDisplayValue("10");
      await wheel(-0.5, 100, true);
      expect(input).toHaveDisplayValue("0");
    });

    it("uses largeStep when shift is held during wheel", async () => {
      const { onValueChange } = await renderFocusedField({ defaultValue: 0, largeStep: 10 });
      await wheel(-1, 0, true);
      expect(onValueChange.mock.lastCall?.[0]).toBe(10);
    });

    it("calls onValueChange and onValueCommitted on wheel", async () => {
      const { input, onValueChange, onValueCommitted } = await renderFocusedField({
        defaultValue: 5,
      });
      await wheel(1);
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([4]);
      expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([4]);
      expect(onValueCommitted.mock.lastCall?.[1].reason).toBe("wheel");
      await wheel(-1);
      expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([4, 5]);
      expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([4, 5]);
      await fireEvent(input, "blur", { nativeEvent: {} });
      expect(onValueCommitted).toHaveBeenCalledTimes(2);
    });

    it("does not commit when a wheel step is a no-op at the boundary", async () => {
      const { input, onValueChange, onValueCommitted } = await renderFocusedField({
        defaultValue: 5,
        max: 5,
      });
      await wheel(-1);
      expect(onValueChange).not.toHaveBeenCalled();
      expect(onValueCommitted).not.toHaveBeenCalled();
      expect(input).toHaveDisplayValue("5");
    });

    it("syncs the visible input value when using the mouse wheel after pasting", async () => {
      const { input, onValueChange } = await renderFocusedField({ defaultValue: 10 });
      await fireEvent(input, "selectionChange", {
        nativeEvent: { selection: { start: 0, end: 2 } },
      });
      await fireEvent(input, "change", {
        nativeEvent: { text: "20", eventCount: 1, target: registration().props.inputTag },
      });
      expect(input).toHaveDisplayValue("20");
      expect(onValueChange.mock.lastCall?.[0]).toBe(20);
      await wheel(-1);
      expect(onValueChange.mock.lastCall?.[0]).toBe(21);
      expect(input).toHaveDisplayValue("21");
    });
  });

  it("uses the delivered direction, large step and small step, and skips a boundary commit", async () => {
    const onValueChange = jest.fn();
    const onValueCommitted = jest.fn();
    await render(
      <NumberField.Root
        allowWheelScrub
        defaultValue={4}
        max={10}
        largeStep={6}
        smallStep={0.5}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input testID="input" />
      </NumberField.Root>,
    );
    await fireEvent(screen.getByTestId("input"), "focus", { nativeEvent: {} });
    await dispatchWheel(0);
    await dispatchWheel(1);
    await dispatchWheel(2);
    await dispatchWheel(0);
    await dispatchWheel(3);
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([5, 4, 10, 9.5]);
    expect(onValueCommitted.mock.calls.map(([value]) => value)).toEqual([5, 4, 10, 9.5]);
    expect(screen.getByTestId("input")).toHaveDisplayValue("9.5");
  });

  it("keeps a canceled value and ignores a payload from a different editor", async () => {
    const onValueChange = jest.fn((_value, details: NumberField.Root.ChangeEventDetails) => {
      details.cancel();
    });
    const onValueCommitted = jest.fn();
    await render(
      <NumberField.Root
        allowWheelScrub
        defaultValue={4}
        onValueChange={onValueChange}
        onValueCommitted={onValueCommitted}
      >
        <NumberField.Input testID="input" />
      </NumberField.Root>,
    );
    const input = screen.getByTestId("input");
    await fireEvent(input, "focus", { nativeEvent: {} });
    await dispatchWheel(0, -1);
    expect(onValueChange).not.toHaveBeenCalled();
    await dispatchWheel();
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ reason: "wheel", isCanceled: true }),
    );
    expect(input).toHaveDisplayValue("4");
    expect(onValueCommitted).not.toHaveBeenCalled();
  });

  it.each([
    { label: "disabled", root: { disabled: true } },
    { label: "readOnly", root: { readOnly: true } },
    { label: "allowWheelScrub false", root: { allowWheelScrub: false } },
    { label: "editor editable false", input: { editable: false } },
  ])("removes the wheel registration for $label", async ({ root, input }) => {
    const fixture = (locked: boolean) => (
      <NumberField.Root allowWheelScrub {...(locked ? root : {})}>
        <NumberField.Input testID="input" {...(locked ? input : {})} />
      </NumberField.Root>
    );
    const { rerender } = await render(fixture(false));
    expect(registration()).toBeOnTheScreen();
    await rerender(fixture(true));
    expect(screen.queryByTestId("wheel-registration", { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId("input")).toBeOnTheScreen();
  });
});
