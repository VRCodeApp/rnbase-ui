import { createModule } from "#patch";

export default createModule(
  "Connect TextInput edits, focus and selection to the NumberField input contract.",
  `import * as React from "react";
import type { AccessibilityActionEvent, TextInputProps } from "react-native";
import { createChangeEventDetails } from "../../internals/createBaseUIEventDetails";
import { isNativeEventPrevented } from "../../internals/nativeEventPrevented.native";
import {
  NativeLabelContext,
  useNativeLabelAction,
} from "../../internals/labelable-provider/NativeLabelContext.native";
import { REASONS } from "../../internals/reasons";
import { REQUIRED_CONSTRAINT } from "../../field/root/useFieldValidation.native";
import { useNativeForm } from "../../internals/form-context/NativeFormContext.native";
import { useNumberFieldRootContext } from "../root/NumberFieldRootContext";
import { useNativeValueForm } from "../../slider/root/useNativeValueForm.native";
import {
  commitNativeNumberFieldStep,
  useNativeNumberFieldStep,
} from "../root/useNativeNumberFieldStep.native";

export function useNativeNumberFieldInput(inputForm?: string) {
  const root = useNumberFieldRootContext();
  const { min, max, state, validationStep } = root;
  const { disabled, readOnly, required, value } = state;
  const step = useNativeNumberFieldStep();
  const label = useNativeLabelAction(root.id, !disabled, root.focusInput);
  const hint = React.useContext(NativeLabelContext)?.hint;

  function stepAndCommit(direction: 1 | -1, event: Event) {
    if (step(event, REASONS.keyboard, direction)) {
      commitNativeNumberFieldStep(root, REASONS.keyboard, event);
    }
  }

  const onKeyPress: TextInputProps["onKeyPress"] = (event) => {
    if (disabled || readOnly || isNativeEventPrevented(event)) return;
    const nativeEvent = event.nativeEvent as unknown as KeyboardEvent;
    if (nativeEvent.key === "ArrowUp" || nativeEvent.key === "ArrowDown") {
      stepAndCommit(nativeEvent.key === "ArrowUp" ? 1 : -1, nativeEvent);
    } else {
      const boundary =
        nativeEvent.key === "Home" ? min : nativeEvent.key === "End" ? max : undefined;
      if (boundary !== undefined) {
        const dirty = !root.allowInputSyncRef.current;
        root.allowInputSyncRef.current = true;
        const details = createChangeEventDetails(REASONS.keyboard, nativeEvent);
        if (root.setValue(boundary, details)) {
          commitNativeNumberFieldStep(root, REASONS.keyboard, nativeEvent);
        } else if (details.isCanceled && dirty) {
          root.allowInputSyncRef.current = false;
        }
      }
    }
  };

  function onAccessibilityAction(event: AccessibilityActionEvent) {
    if (disabled || readOnly || isNativeEventPrevented(event)) return;
    const { actionName } = event.nativeEvent;
    if (actionName === "increment" || actionName === "decrement") {
      stepAndCommit(actionName === "increment" ? 1 : -1, event.nativeEvent as unknown as Event);
    }
  }

  const props: TextInputProps = {
    accessibilityLabel: label,
    accessibilityHint: hint,
    accessibilityRole: "adjustable",
    accessibilityActions:
      disabled || readOnly ? [] : [{ name: "increment" }, { name: "decrement" }],
    accessibilityValue: { min, max, now: value ?? undefined, text: state.inputValue },
    onSubmitEditing(event) {
      if (!disabled && !isNativeEventPrevented(event)) {
        const owner = inputForm === undefined ? formOwner : inputFormOwner;
        owner?.submit(event);
      }
    },
  };

  function getError(currentValue: unknown) {
    if (readOnly) return undefined;
    if (required && currentValue == null) return REQUIRED_CONSTRAINT;
    if (typeof currentValue !== "number") return undefined;
    if (min != null && currentValue < min) {
      return {
        flag: "rangeUnderflow",
        message: \`Enter a number greater than or equal to \${min}.\`,
      } as const;
    }
    if (max != null && currentValue > max) {
      return {
        flag: "rangeOverflow",
        message: \`Enter a number less than or equal to \${max}.\`,
      } as const;
    }
    if (min != null && validationStep !== "any" && validationStep > 0) {
      const stepIndex = (currentValue - min) / validationStep;
      if (
        Math.abs(stepIndex - Math.round(stepIndex)) >
        4 * Number.EPSILON * Math.max(1, Math.abs(stepIndex))
      ) {
        return {
          flag: "stepMismatch",
          message: \`Enter a value in increments of \${validationStep} from \${min}.\`,
        } as const;
      }
    }
    return undefined;
  }

  const formOwner = useNativeValueForm({
    controlRef: root.inputRef,
    id: root.id,
    form: root.form,
    name: root.name,
    value,
    disabled,
    getError,
  });
  const inputFormOwner = useNativeForm(inputForm, root.inputRef);
  return { attachInput: root.attachInput, props, onKeyPress, onAccessibilityAction, getError };
}
`,
);
