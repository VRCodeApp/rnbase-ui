import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Field } from "@rnbase-ui/react/field";
import { NumberField } from "@rnbase-ui/react/number-field";
import { findNodeHandle } from "react-native";
import autofillAttempt from "#number-field-autofill-events";

jest.mock("react-native", () => {
  const native = jest.requireActual<typeof import("react-native")>("react-native");
  const react = jest.requireActual<typeof React>("react");
  const name = "RnbaseNumberFieldAutofill";
  const tags = new WeakMap<object, number>();
  let nextTag = 20;
  return new Proxy(native, {
    get(target, property, receiver) {
      if (property === "Platform") return { ...native.Platform, OS: "android", Version: 35 };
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
                react.createElement(native.View, { ...props, testID: "autofill-registration" })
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
  return screen.getByTestId("autofill-registration", { includeHiddenElements: true });
}

async function deliverAutofill(inputTag = registration().props.inputTag) {
  // The mounted JVM editor emitted this payload from View.autofill without a text change.
  const nativeEvent = { ...autofillAttempt, inputTag };
  await fireEvent(registration(), "numberFieldAutofill", { nativeEvent });
  return nativeEvent;
}

describe("<NumberField />", () => {
  describe("hidden input", () => {
    it("validates the autofilled value even when the change is canceled", async () => {
      const validate = jest.fn((_value: unknown) => null);
      const onValueChange = jest.fn((_value, details: NumberField.Root.ChangeEventDetails) => {
        details.cancel();
      });
      const onChange = jest.fn();
      const ref = React.createRef<React.ComponentRef<typeof NumberField.Input>>();
      await render(
        <Field.Root validate={validate} validationMode="onChange">
          <NumberField.Root onValueChange={onValueChange}>
            <NumberField.Input
              ref={ref}
              testID="input"
              autoComplete="postal-code"
              onChange={onChange}
              validateNativeAutofill
            />
          </NumberField.Root>
        </Field.Root>,
      );
      const input = screen.getByTestId("input");
      expect(input).toHaveDisplayValue("");
      expect(input).toHaveProp("autoComplete", "postal-code");
      expect(registration()).toHaveProp("inputTag", findNodeHandle(ref.current));
      expect(registration()).toHaveProp("importantForAccessibility", "no-hide-descendants");
      expect(input).not.toHaveProp("validateNativeAutofill");
      const event = await deliverAutofill();

      expect(input).toHaveDisplayValue("");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ reason: "none", event, isCanceled: true }),
      );
      expect(validate).toHaveBeenCalledTimes(1);
      expect(validate).toHaveBeenLastCalledWith(7, expect.anything());
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  it("applies and validates a single accepted autofill after ignoring a stale host", async () => {
    const validate = jest.fn((_value: unknown) => null);
    const onValueChange = jest.fn();
    await render(
      <Field.Root validate={validate} validationMode="onChange">
        <NumberField.Root onValueChange={onValueChange}>
          <NumberField.Input testID="input" validateNativeAutofill autoComplete="postal-code" />
        </NumberField.Root>
      </Field.Root>,
    );
    await deliverAutofill(-1);
    expect(onValueChange).not.toHaveBeenCalled();
    expect(validate).not.toHaveBeenCalled();
    await deliverAutofill();
    expect(screen.getByTestId("input")).toHaveDisplayValue("7");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith(7, expect.objectContaining({ reason: "none" }));
    expect(validate).toHaveBeenCalledTimes(1);
    expect(validate).toHaveBeenLastCalledWith(7, expect.anything());
  });

  it.each(["typing", "paste"] as const)(
    "preserves the canceled %s draft without validating it when autofill is opted in",
    async (method) => {
      const validate = jest.fn((_value: unknown) => null);
      const onValueChange = jest.fn((_value, details: NumberField.Root.ChangeEventDetails) => {
        details.cancel();
      });
      await render(
        <Field.Root validate={validate} validationMode="onChange">
          <NumberField.Root onValueChange={onValueChange}>
            <NumberField.Input testID="input" validateNativeAutofill autoComplete="postal-code" />
          </NumberField.Root>
        </Field.Root>,
      );
      const input = screen.getByTestId("input");
      expect(registration()).toBeOnTheScreen();
      await fireEvent(input, "focus", { nativeEvent: {} });
      if (method === "typing") {
        await fireEvent(input, "keyPress", { nativeEvent: { key: "7" } });
      } else {
        await fireEvent(input, "selectionChange", {
          nativeEvent: { selection: { start: 0, end: 0 } },
        });
      }
      // Both stock editor operations report text changes without an autofill origin.
      await fireEvent(input, "change", {
        nativeEvent: { text: "7", eventCount: 1, selection: { start: 1, end: 1 } },
      });
      expect(input).toHaveDisplayValue("7");
      expect(onValueChange).toHaveBeenCalledTimes(1);
      expect(onValueChange).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ reason: "input-change", isCanceled: true }),
      );
      expect(validate).not.toHaveBeenCalled();
    },
  );

  it.each([
    { label: "opt out", enabled: false, readOnly: false },
    { label: "read-only mode", enabled: true, readOnly: true },
  ])("unregisters autofill on $label", async ({ enabled, readOnly }) => {
    const fixture = (validateNativeAutofill: boolean, locked = false) => (
      <NumberField.Root readOnly={locked}>
        <NumberField.Input
          testID="input"
          autoComplete="postal-code"
          validateNativeAutofill={validateNativeAutofill}
        />
      </NumberField.Root>
    );
    const { rerender } = await render(fixture(true));
    expect(registration()).toBeOnTheScreen();
    await rerender(fixture(enabled, readOnly));
    expect(
      screen.queryByTestId("autofill-registration", { includeHiddenElements: true }),
    ).toBeNull();
    expect(screen.getByTestId("input")).toHaveProp("autoComplete", "postal-code");
  });
});
